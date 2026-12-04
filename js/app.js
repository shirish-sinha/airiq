(function (global) {
  "use strict";

  const AppState = {
    activeView: null,
    queueFilter: "all",
    alertFilter: "all",
    activityLog: []
  };

  function getModules() {
    return global.SmartRunway;
  }

  function formatUtcTime() {
    return new Date().toISOString().slice(11, 19) + " UTC";
  }

  function recordActivity(tone, message) {
    AppState.activityLog.unshift({
      tone: tone || "info",
      message: message,
      timestamp: formatUtcTime()
    });
    if (AppState.activityLog.length > 12) {
      AppState.activityLog.pop();
    }
  }

  function updateUtcClock() {
    const clockEl = document.getElementById("utc-clock-time");
    if (!clockEl) return;
    clockEl.textContent = new Date().toISOString().slice(11, 19);
  }

  function createUrgencyBadge(urgency) {
    const span = document.createElement("span");
    span.className = "urgency-badge urgency-" + urgency.level;
    span.textContent = urgency.label;
    return span;
  }

  function formatFuelDisplay(ac) {
    if (ac.operation === "Landing" && typeof ac.fuelMinutes === "number") {
      return ac.fuelMinutes + " min";
    }
    return "N/A (Ground)";
  }

  function switchView(viewName) {
    const { Auth, Alerts } = getModules();
    const session = Auth.getSession();

    if (!session) {
      showLoginView();
      return;
    }

    let targetView = viewName;
    if (!Auth.canAccessView(session.roleId, targetView)) {
      targetView = session.defaultView;
      Alerts.showToast(
        "Access Restricted",
        "Your role cannot access that section. Redirected to your console.",
        "warning"
      );
    }

    AppState.activeView = targetView;

    document.querySelectorAll(".view-section").forEach(function (sec) {
      const isMatch = sec.id === "view-" + targetView;
      sec.classList.toggle("active", isMatch);
      sec.hidden = !isMatch;
    });

    document.querySelectorAll(".nav-item[data-view]").forEach(function (btn) {
      const isMatch = btn.getAttribute("data-view") === targetView;
      btn.classList.toggle("active", isMatch);
      if (isMatch) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });

    const sidebar = document.getElementById("sidebar-nav");
    const toggleBtn = document.getElementById("nav-toggle-btn");
    if (sidebar && sidebar.classList.contains("open")) {
      sidebar.classList.remove("open");
      if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
    }
  }

  function updateAuthorizedNav(session) {
    const { Auth } = getModules();
    document.querySelectorAll(".nav-item[data-view]").forEach(function (btn) {
      const viewName = btn.getAttribute("data-view");
      const allowed = Auth.canAccessView(session.roleId, viewName);
      btn.classList.toggle("hidden", !allowed);
    });
  }

  /* ========================================================================
     1. Air Traffic Controller Dashboard
     ======================================================================== */

  function renderAtcDashboard(queue, runwayStatus, alerts) {
    const airborne = queue.filter(function (ac) { return ac.operation === "Landing"; });
    const ground = queue.filter(function (ac) { return ac.operation === "Takeoff"; });
    const critical = queue.filter(function (ac) { return ac.urgency.level === "critical"; });

    const totalEstWait = queue.reduce(function (acc, ac) { return acc + ac.estimatedWaitMinutes; }, 0);
    const avgEstWait = queue.length ? Math.round(totalEstWait / queue.length) : 0;

    let lowestAc = null;
    airborne.forEach(function (ac) {
      if (typeof ac.fuelMinutes === "number" && (!lowestAc || ac.fuelMinutes < lowestAc.fuelMinutes)) {
        lowestAc = ac;
      }
    });

    document.getElementById("atc-kpi-total").textContent = String(queue.length);
    document.getElementById("atc-kpi-landing").textContent = String(airborne.length);
    document.getElementById("atc-kpi-takeoff").textContent = String(ground.length);
    document.getElementById("atc-kpi-critical").textContent = String(critical.length);
    document.getElementById("atc-kpi-fuel-id").textContent = lowestAc
      ? "Lowest: " + lowestAc.id + " (" + lowestAc.fuelMinutes + " min)"
      : "No airborne flights";

    document.getElementById("atc-kpi-runway").textContent = runwayStatus;
    document.getElementById("atc-kpi-wait").textContent = "Avg est. wait: " + avgEstWait + " min";

    // Intelligent Priority Queue
    const seqBody = document.getElementById("atc-sequence-body");
    if (seqBody) {
      seqBody.innerHTML = "";
      queue.forEach(function (ac, index) {
        const tr = document.createElement("tr");
        tr.className = "queue-row" + (ac.urgency.level === "critical" ? " row-critical" : "");

        const tdRank = document.createElement("td");
        tdRank.className = "flight-id";
        tdRank.textContent = "#" + (ac.recommendedRank || (index + 1));

        const tdFlight = document.createElement("td");
        const metaDiv = document.createElement("div");
        metaDiv.className = "aircraft-meta";
        const idSpan = document.createElement("span");
        idSpan.className = "flight-id";
        idSpan.textContent = ac.id;
        const airlineSpan = document.createElement("span");
        airlineSpan.className = "aircraft-type";
        airlineSpan.textContent = ac.airline + " · " + ac.size;
        metaDiv.appendChild(idSpan);
        metaDiv.appendChild(airlineSpan);
        tdFlight.appendChild(metaDiv);

        const tdOp = document.createElement("td");
        tdOp.textContent = ac.operation;

        const tdFuel = document.createElement("td");
        tdFuel.className = "fuel-value";
        tdFuel.textContent = formatFuelDisplay(ac);

        const tdWait = document.createElement("td");
        tdWait.textContent = ac.estimatedWaitMinutes + " min";

        const tdUrg = document.createElement("td");
        tdUrg.appendChild(createUrgencyBadge(ac.urgency));

        const tdReason = document.createElement("td");
        tdReason.className = "aircraft-type";
        tdReason.textContent = ac.recommendationReason;

        tr.appendChild(tdRank);
        tr.appendChild(tdFlight);
        tr.appendChild(tdOp);
        tr.appendChild(tdFuel);
        tr.appendChild(tdWait);
        tr.appendChild(tdUrg);
        tr.appendChild(tdReason);
        seqBody.appendChild(tr);
      });
    }

    // Recommended Next Operation Card
    const nextCard = document.getElementById("atc-next-op-card");
    if (nextCard) {
      nextCard.innerHTML = "";
      const nextAc = queue[0];
      if (!nextAc) {
        nextCard.textContent = "No aircraft in active queue.";
      } else {
        const topDiv = document.createElement("div");
        topDiv.className = "next-op-top";
        const flightEl = document.createElement("span");
        flightEl.className = "next-op-flight";
        flightEl.textContent = nextAc.id + " · " + nextAc.operation;
        topDiv.appendChild(flightEl);
        topDiv.appendChild(createUrgencyBadge(nextAc.urgency));

        const metaDiv = document.createElement("div");
        metaDiv.className = "next-op-meta";
        metaDiv.innerHTML =
          "<span>Airline: <strong></strong></span>" +
          "<span>Model: <strong></strong></span>" +
          "<span>Est. Wait: <strong></strong></span>";
        const strongs = metaDiv.querySelectorAll("strong");
        strongs[0].textContent = nextAc.airline;
        strongs[1].textContent = nextAc.model + " (" + nextAc.size + ")";
        strongs[2].textContent = nextAc.estimatedWaitMinutes + " min";

        const reasonDiv = document.createElement("div");
        reasonDiv.className = "next-op-reason";
        reasonDiv.textContent = nextAc.recommendationReason;

        nextCard.appendChild(topDiv);
        nextCard.appendChild(metaDiv);
        nextCard.appendChild(reasonDiv);
      }
    }

    // Active Alerts
    const atcAlerts = document.getElementById("atc-active-alerts");
    if (atcAlerts) {
      atcAlerts.innerHTML = "";
      alerts.slice(0, 3).forEach(function (item) {
        atcAlerts.appendChild(buildAlertListItem(item));
      });
    }

    // Aircraft Waiting-Time Table
    const waitBody = document.getElementById("atc-wait-table-body");
    if (waitBody) {
      waitBody.innerHTML = "";
      queue.slice(0, 8).forEach(function (ac) {
        const tr = document.createElement("tr");
        if (ac.urgency.level === "critical") tr.className = "row-critical";

        const tdFlight = document.createElement("td");
        tdFlight.className = "flight-id";
        tdFlight.textContent = ac.id;

        const tdOp = document.createElement("td");
        tdOp.textContent = ac.operation;

        const tdCurr = document.createElement("td");
        tdCurr.textContent = ac.waitingMinutes + " min";

        const tdAdd = document.createElement("td");
        tdAdd.textContent = "+" + ac.estimatedWaitMinutes + " min";

        const tdTotal = document.createElement("td");
        tdTotal.className = "fuel-value";
        tdTotal.textContent = (ac.waitingMinutes + ac.estimatedWaitMinutes) + " min";

        tr.appendChild(tdFlight);
        tr.appendChild(tdOp);
        tr.appendChild(tdCurr);
        tr.appendChild(tdAdd);
        tr.appendChild(tdTotal);
        waitBody.appendChild(tr);
      });
    }

    // Recent Activity Timeline
    const timelineEl = document.getElementById("atc-activity-timeline");
    if (timelineEl) {
      timelineEl.innerHTML = "";
      if (!AppState.activityLog.length) {
        const li = document.createElement("li");
        li.className = "timeline-item";
        li.textContent = "Awaiting operational events.";
        timelineEl.appendChild(li);
      } else {
        AppState.activityLog.slice(0, 6).forEach(function (ev) {
          const li = document.createElement("li");
          li.className = "timeline-item timeline-" + ev.tone;
          const content = document.createElement("div");
          content.className = "timeline-content";
          const title = document.createElement("span");
          title.className = "timeline-title";
          title.textContent = ev.message;
          const time = document.createElement("span");
          time.className = "timeline-time";
          time.textContent = ev.timestamp;
          content.appendChild(title);
          content.appendChild(time);
          li.appendChild(content);
          timelineEl.appendChild(li);
        });
      }
    }
  }

  /* ========================================================================
     2. Operations Manager Dashboard
     ======================================================================== */

  function renderManagerDashboard(queue, datasetMeta) {
    const airborne = queue.filter(function (ac) { return ac.operation === "Landing"; });
    const ground = queue.filter(function (ac) { return ac.operation === "Takeoff"; });
    const critical = queue.filter(function (ac) { return ac.urgency.level === "critical"; });
    const warning = queue.filter(function (ac) { return ac.urgency.level === "warning"; });
    const urgent = critical.length + warning.length;

    const totalEstWait = queue.reduce(function (acc, ac) { return acc + ac.estimatedWaitMinutes; }, 0);
    const avgWait = queue.length ? Math.round(totalEstWait / queue.length) : 0;
    const maxWait = queue.reduce(function (max, ac) {
      return Math.max(max, ac.estimatedWaitMinutes);
    }, 0);

    const totalOccupancy = queue.reduce(function (acc, ac) { return acc + ac.occupancyMinutes; }, 0);
    const utilizationPct = Math.min(98, Math.round((totalOccupancy / 40) * 100));
    const landingPct = queue.length ? Math.round((airborne.length / queue.length) * 100) : 0;
    const takeoffPct = queue.length ? 100 - landingPct : 0;

    document.getElementById("mgr-kpi-total").textContent = String(queue.length);
    document.getElementById("mgr-kpi-split").textContent =
      airborne.length + " Landing · " + ground.length + " Takeoff";
    document.getElementById("mgr-kpi-avg-wait").textContent = queue.length ? avgWait + " min" : "-- min";
    document.getElementById("mgr-kpi-max-wait").textContent = "Max est. wait: " + maxWait + " min";
    document.getElementById("mgr-kpi-utilization").textContent = utilizationPct + "%";
    document.getElementById("mgr-kpi-urgent").textContent = String(urgent);
    document.getElementById("mgr-dataset-pill").textContent = datasetMeta.id.toUpperCase();

    document.getElementById("mgr-bar-util-val").textContent = utilizationPct + "%";
    document.getElementById("mgr-bar-util-fill").style.width = utilizationPct + "%";

    document.getElementById("mgr-bar-land-val").textContent = landingPct + "% (" + airborne.length + ")";
    document.getElementById("mgr-bar-land-fill").style.width = landingPct + "%";

    document.getElementById("mgr-bar-takeoff-val").textContent = takeoffPct + "% (" + ground.length + ")";
    document.getElementById("mgr-bar-takeoff-fill").style.width = takeoffPct + "%";

    const perfList = document.getElementById("mgr-perf-list");
    if (perfList) {
      perfList.innerHTML = "";
      const rows = [
        { label: "Active Scenario", value: datasetMeta.name },
        { label: "Total Runway Occupancy", value: totalOccupancy + " min" },
        { label: "Average Estimated Wait", value: avgWait + " min" },
        { label: "Maximum Estimated Wait", value: maxWait + " min" },
        { label: "Urgency Breakdown", value: critical.length + " Critical · " + warning.length + " Warning" }
      ];
      rows.forEach(function (r) {
        const div = document.createElement("div");
        div.className = "perf-row";
        const dt = document.createElement("dt");
        dt.textContent = r.label;
        const dd = document.createElement("dd");
        dd.textContent = r.value;
        div.appendChild(dt);
        div.appendChild(dd);
        perfList.appendChild(div);
      });
    }

    // Simulation Performance Chart: Est. Wait by Slot
    const waitChart = document.getElementById("mgr-wait-chart");
    if (waitChart) {
      waitChart.innerHTML = "";
      const barsWrap = document.createElement("div");
      barsWrap.className = "chart-bars";
      const labelsWrap = document.createElement("div");
      labelsWrap.className = "chart-labels-row";

      const slice = queue.slice(0, 10);
      const peak = Math.max(1, maxWait);

      slice.forEach(function (ac) {
        const col = document.createElement("div");
        col.className = "chart-bar-col";
        const val = document.createElement("span");
        val.className = "chart-bar-val";
        val.textContent = ac.estimatedWaitMinutes + "m";
        const rect = document.createElement("div");
        const colorCls = ac.urgency.level === "critical"
          ? " bar-red"
          : ac.urgency.level === "warning"
            ? " bar-amber"
            : "";
        rect.className = "chart-bar-rect" + colorCls;
        const hPct = Math.max(8, Math.round((ac.estimatedWaitMinutes / peak) * 100));
        rect.style.height = hPct + "%";

        col.appendChild(val);
        col.appendChild(rect);
        barsWrap.appendChild(col);

        const lbl = document.createElement("div");
        lbl.className = "chart-label-cell";
        lbl.textContent = ac.id;
        labelsWrap.appendChild(lbl);
      });

      waitChart.appendChild(barsWrap);
      waitChart.appendChild(labelsWrap);
    }

    // Aircraft Size Mix Chart
    const sizeChart = document.getElementById("mgr-size-chart");
    if (sizeChart) {
      sizeChart.innerHTML = "";
      ["Small", "Medium", "Large"].forEach(function (sizeName) {
        const count = queue.filter(function (ac) { return ac.size === sizeName; }).length;
        const pct = queue.length ? Math.round((count / queue.length) * 100) : 0;

        const grp = document.createElement("div");
        grp.className = "metric-bar-group";
        const lbl = document.createElement("div");
        lbl.className = "metric-bar-label";
        lbl.innerHTML = "<span></span><strong></strong>";
        lbl.querySelector("span").textContent = sizeName + " Aircraft";
        lbl.querySelector("strong").textContent = count + " (" + pct + "%)";

        const track = document.createElement("div");
        track.className = "metric-bar-track";
        const fill = document.createElement("div");
        fill.className = "metric-bar-fill " + (sizeName === "Large" ? "fill-amber" : sizeName === "Medium" ? "fill-sky" : "fill-green");
        fill.style.width = pct + "%";
        track.appendChild(fill);

        grp.appendChild(lbl);
        grp.appendChild(track);
        sizeChart.appendChild(grp);
      });
    }
  }

  /* ========================================================================
     3. Emergency Operations Officer Dashboard
     ======================================================================== */

  function populateEmergencyTable(tbody, list, emptyMsg) {
    if (!tbody) return;
    tbody.innerHTML = "";
    if (!list.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.textContent = emptyMsg;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    list.forEach(function (ac) {
      const tr = document.createElement("tr");
      tr.className = "queue-row" + (ac.urgency.level === "critical" ? " row-critical" : "");

      const tdId = document.createElement("td");
      const metaDiv = document.createElement("div");
      metaDiv.className = "aircraft-meta";
      const idSpan = document.createElement("span");
      idSpan.className = "flight-id";
      idSpan.textContent = ac.id;
      const airlineSpan = document.createElement("span");
      airlineSpan.className = "aircraft-type";
      airlineSpan.textContent = ac.airline;
      metaDiv.appendChild(idSpan);
      metaDiv.appendChild(airlineSpan);
      tdId.appendChild(metaDiv);

      const tdModel = document.createElement("td");
      tdModel.textContent = ac.model + " (" + ac.size + ")";

      const tdFuel = document.createElement("td");
      tdFuel.className = "fuel-value";
      tdFuel.textContent = formatFuelDisplay(ac);

      const tdWait = document.createElement("td");
      tdWait.textContent = ac.estimatedWaitMinutes + " min";

      const tdUrg = document.createElement("td");
      tdUrg.appendChild(createUrgencyBadge(ac.urgency));

      tr.appendChild(tdId);
      tr.appendChild(tdModel);
      tr.appendChild(tdFuel);
      tr.appendChild(tdWait);
      tr.appendChild(tdUrg);
      tbody.appendChild(tr);
    });
  }

  function renderEmergencyDashboard(queue, alerts) {
    const criticalList = queue.filter(function (ac) { return ac.urgency.level === "critical"; });
    const warningList = queue.filter(function (ac) { return ac.urgency.level === "warning"; });
    const airborne = queue
      .filter(function (ac) { return ac.operation === "Landing" && typeof ac.fuelMinutes === "number"; })
      .sort(function (a, b) { return a.fuelMinutes - b.fuelMinutes; });

    const lowestAc = airborne[0] || null;

    document.getElementById("emo-kpi-critical").textContent = String(criticalList.length);
    document.getElementById("emo-kpi-warning").textContent = String(warningList.length);
    document.getElementById("emo-kpi-alerts").textContent = String(alerts.length);

    if (lowestAc) {
      document.getElementById("emo-kpi-lowest").textContent = lowestAc.fuelMinutes + " min";
      document.getElementById("emo-kpi-lowest-id").textContent =
        lowestAc.id + " (" + lowestAc.airline + ")";
    } else {
      document.getElementById("emo-kpi-lowest").textContent = "-- min";
      document.getElementById("emo-kpi-lowest-id").textContent = "No critical aircraft";
    }

    populateEmergencyTable(
      document.getElementById("emo-critical-body"),
      criticalList,
      "No critical aircraft in current scenario."
    );
    populateEmergencyTable(
      document.getElementById("emo-warning-body"),
      warningList,
      "No warning aircraft in current scenario."
    );

    // Endurance Monitoring Bars
    const endList = document.getElementById("emo-endurance-list");
    if (endList) {
      endList.innerHTML = "";
      airborne.forEach(function (ac) {
        const pct = Math.min(100, Math.round((ac.fuelMinutes / 60) * 100));
        const grp = document.createElement("div");
        grp.className = "endurance-item";

        const head = document.createElement("div");
        head.className = "endurance-item-head";
        head.innerHTML = "<span class='flight-id'></span><strong class='fuel-value'></strong>";
        head.querySelector("span").textContent = ac.id + " · " + ac.airline;
        head.querySelector("strong").textContent = ac.fuelMinutes + " min";

        const track = document.createElement("div");
        track.className = "metric-bar-track";
        const fill = document.createElement("div");
        fill.className = "metric-bar-fill " + (ac.urgency.level === "critical" ? "bar-red" : ac.urgency.level === "warning" ? "fill-amber" : "fill-green");
        fill.style.width = pct + "%";
        track.appendChild(fill);

        grp.appendChild(head);
        grp.appendChild(track);
        endList.appendChild(grp);
      });
    }

    // Urgency Trend & Endurance Chart
    const trendChart = document.getElementById("emo-urgency-chart");
    if (trendChart) {
      trendChart.innerHTML = "";
      const barsWrap = document.createElement("div");
      barsWrap.className = "chart-bars";
      const labelsWrap = document.createElement("div");
      labelsWrap.className = "chart-labels-row";

      const maxFuel = airborne.reduce(function (m, ac) { return Math.max(m, ac.fuelMinutes); }, 60);

      airborne.forEach(function (ac) {
        const col = document.createElement("div");
        col.className = "chart-bar-col";
        const val = document.createElement("span");
        val.className = "chart-bar-val";
        val.textContent = ac.fuelMinutes + "m";
        const rect = document.createElement("div");
        const colorCls = ac.urgency.level === "critical"
          ? " bar-red"
          : ac.urgency.level === "warning"
            ? " bar-amber"
            : " bar-green";
        rect.className = "chart-bar-rect" + colorCls;
        rect.style.height = Math.max(10, Math.round((ac.fuelMinutes / maxFuel) * 100)) + "%";

        col.appendChild(val);
        col.appendChild(rect);
        barsWrap.appendChild(col);

        const lbl = document.createElement("div");
        lbl.className = "chart-label-cell";
        lbl.textContent = ac.id;
        labelsWrap.appendChild(lbl);
      });

      trendChart.appendChild(barsWrap);
      trendChart.appendChild(labelsWrap);
    }

    // Active Alert History
    const recentList = document.getElementById("emo-recent-alerts");
    if (recentList) {
      recentList.innerHTML = "";
      alerts.slice(0, 5).forEach(function (item) {
        recentList.appendChild(buildAlertListItem(item));
      });
    }
  }

  /* ========================================================================
     Shared Views (Queue, Alerts, Simulator)
     ======================================================================== */

  function renderQueueTable(queue) {
    const tbody = document.getElementById("queue-table-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const filtered = AppState.queueFilter === "all"
      ? queue
      : queue.filter(function (ac) { return ac.operation === AppState.queueFilter; });

    filtered.forEach(function (ac, index) {
      const tr = document.createElement("tr");
      tr.className = "queue-row" + (ac.urgency.level === "critical" ? " row-critical" : "");

      const tdRank = document.createElement("td");
      tdRank.className = "flight-id";
      tdRank.textContent = "#" + (ac.recommendedRank || (index + 1));

      const tdId = document.createElement("td");
      const idSpan = document.createElement("span");
      idSpan.className = "flight-id";
      idSpan.textContent = ac.id;
      tdId.appendChild(idSpan);

      const tdAirline = document.createElement("td");
      tdAirline.textContent = ac.airline;

      const tdSize = document.createElement("td");
      tdSize.textContent = ac.size;

      const tdOp = document.createElement("td");
      tdOp.textContent = ac.operation;

      const tdFuel = document.createElement("td");
      tdFuel.className = "fuel-value";
      tdFuel.textContent = formatFuelDisplay(ac);

      const tdWait = document.createElement("td");
      tdWait.textContent = ac.waitingMinutes + " min";

      const tdAddWait = document.createElement("td");
      tdAddWait.textContent = "+" + ac.estimatedWaitMinutes + " min";

      const tdUrg = document.createElement("td");
      tdUrg.appendChild(createUrgencyBadge(ac.urgency));

      const tdReason = document.createElement("td");
      tdReason.className = "aircraft-type";
      tdReason.textContent = ac.recommendationReason;

      tr.appendChild(tdRank);
      tr.appendChild(tdId);
      tr.appendChild(tdAirline);
      tr.appendChild(tdSize);
      tr.appendChild(tdOp);
      tr.appendChild(tdFuel);
      tr.appendChild(tdWait);
      tr.appendChild(tdAddWait);
      tr.appendChild(tdUrg);
      tr.appendChild(tdReason);
      tbody.appendChild(tr);
    });
  }

  function buildAlertListItem(item) {
    const li = document.createElement("li");
    li.className = "alert-item";

    const mainDiv = document.createElement("div");
    mainDiv.className = "alert-item-main";

    const titleEl = document.createElement("span");
    titleEl.className = "alert-title";
    titleEl.textContent = item.title;

    const msgEl = document.createElement("span");
    msgEl.className = "alert-message";
    msgEl.textContent = item.message;

    mainDiv.appendChild(titleEl);
    mainDiv.appendChild(msgEl);

    const rightDiv = document.createElement("div");
    rightDiv.style.display = "flex";
    rightDiv.style.alignItems = "center";
    rightDiv.style.gap = "10px";

    const badge = document.createElement("span");
    const sevClass = item.severity === "critical"
      ? "urgency-critical"
      : item.severity === "warning"
        ? "urgency-warning"
        : "badge-sky";
    badge.className = "urgency-badge " + sevClass;
    badge.textContent = item.severity;

    const timeEl = document.createElement("span");
    timeEl.className = "alert-time";
    timeEl.textContent = item.timestamp;

    rightDiv.appendChild(badge);
    rightDiv.appendChild(timeEl);

    li.appendChild(mainDiv);
    li.appendChild(rightDiv);
    return li;
  }

  function renderAlertsFeed() {
    const { Alerts } = getModules();
    const listEl = document.getElementById("alerts-feed-list");
    const countEl = document.getElementById("nav-alert-count");

    const allAlerts = Alerts.getAlerts("all");
    const filtered = Alerts.getAlerts(AppState.alertFilter);

    if (countEl) {
      const criticalCount = allAlerts.filter(function (a) { return a.severity === "critical"; }).length;
      countEl.textContent = String(criticalCount);
    }

    if (!listEl) return;
    listEl.innerHTML = "";
    if (!filtered.length) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "alert-item";
      emptyLi.textContent = "No alerts matching the selected severity filter.";
      listEl.appendChild(emptyLi);
      return;
    }

    filtered.forEach(function (item) {
      listEl.appendChild(buildAlertListItem(item));
    });
  }

  function renderDatasetSelector() {
    const { Aircraft, Alerts } = getModules();
    const container = document.getElementById("dataset-selector-list");
    if (!container) return;

    const datasets = Aircraft.getDatasets();
    const activeMeta = Aircraft.getActiveDatasetMeta();

    document.getElementById("sidebar-dataset-name").textContent = activeMeta.name;
    container.innerHTML = "";

    datasets.forEach(function (ds) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dataset-option" + (ds.id === activeMeta.id ? " active" : "");

      const textWrap = document.createElement("div");
      const title = document.createElement("span");
      title.className = "dataset-option-title";
      title.textContent = ds.name;

      const desc = document.createElement("span");
      desc.className = "dataset-option-desc";
      desc.textContent = ds.description;

      textWrap.appendChild(title);
      textWrap.appendChild(desc);

      const countBadge = document.createElement("span");
      countBadge.className = "role-badge badge-sky";
      countBadge.textContent = ds.count + " AC";

      btn.appendChild(textWrap);
      btn.appendChild(countBadge);

      btn.addEventListener("click", function () {
        const { Simulator } = getModules();
        if (Aircraft.setDataset(ds.id)) {
          Simulator.reset();
          Alerts.seedFromAircraft(Aircraft.getAircraftList());
          recordActivity("safe", "Loaded scenario: " + ds.name + " (" + ds.count + " aircraft).");
          Alerts.showToast("Dataset Switched", "Loaded " + ds.name + " (" + ds.count + " aircraft).", "safe");
          refreshDashboard(true);
        }
      });

      container.appendChild(btn);
    });
  }

  function renderScheduleComparison(rawList, runwayStatus) {
    const { Scheduler } = getModules();
    const comparison = Scheduler.compareSchedules(rawList, {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED"
    });

    const tbody = document.getElementById("sim-comparison-body");
    if (tbody) {
      tbody.innerHTML = "";
      const rows = [
        {
          label: "Average Waiting Time",
          fcfs: comparison.fcfs.avgWaitMinutes + " min",
          smart: comparison.smartRunway.avgWaitMinutes + " min"
        },
        {
          label: "Maximum Waiting Time",
          fcfs: comparison.fcfs.maxWaitMinutes + " min",
          smart: comparison.smartRunway.maxWaitMinutes + " min"
        },
        {
          label: "Projected Cumulative Delay",
          fcfs: comparison.fcfs.totalProjectedDelayMinutes + " min",
          smart: comparison.smartRunway.totalProjectedDelayMinutes + " min"
        },
        {
          label: "Simulated Urgency Violations",
          fcfs: String(comparison.fcfs.thresholdViolations),
          smart: String(comparison.smartRunway.thresholdViolations)
        }
      ];

      rows.forEach(function (r) {
        const tr = document.createElement("tr");
        const tdLabel = document.createElement("td");
        tdLabel.textContent = r.label;
        const tdFcfs = document.createElement("td");
        tdFcfs.className = "fuel-value";
        tdFcfs.textContent = r.fcfs;
        const tdSmart = document.createElement("td");
        tdSmart.className = "fuel-value";
        tdSmart.textContent = r.smart;
        tr.appendChild(tdLabel);
        tr.appendChild(tdFcfs);
        tr.appendChild(tdSmart);
        tbody.appendChild(tr);
      });
    }

    const chartEl = document.getElementById("sim-comparison-chart");
    if (chartEl) {
      chartEl.innerHTML = "";
      const metrics = [
        {
          label: "Avg. Est. Wait (FCFS vs SmartRunway)",
          a: comparison.fcfs.avgWaitMinutes,
          b: comparison.smartRunway.avgWaitMinutes,
          unit: " min",
          max: Math.max(1, comparison.fcfs.avgWaitMinutes, comparison.smartRunway.avgWaitMinutes)
        },
        {
          label: "Max Est. Wait (FCFS vs SmartRunway)",
          a: comparison.fcfs.maxWaitMinutes,
          b: comparison.smartRunway.maxWaitMinutes,
          unit: " min",
          max: Math.max(1, comparison.fcfs.maxWaitMinutes, comparison.smartRunway.maxWaitMinutes)
        },
        {
          label: "Urgency Threshold Violations (FCFS vs SmartRunway)",
          a: comparison.fcfs.thresholdViolations,
          b: comparison.smartRunway.thresholdViolations,
          unit: " flights",
          max: Math.max(1, comparison.fcfs.thresholdViolations, comparison.smartRunway.thresholdViolations)
        }
      ];

      metrics.forEach(function (m) {
        const grp = document.createElement("div");
        grp.className = "metric-bar-group";

        const lbl = document.createElement("div");
        lbl.className = "metric-bar-label";
        lbl.innerHTML = "<span></span><strong></strong>";
        lbl.querySelector("span").textContent = m.label;
        lbl.querySelector("strong").textContent = m.a + m.unit + " vs " + m.b + m.unit;

        const trackA = document.createElement("div");
        trackA.className = "metric-bar-track";
        const fillA = document.createElement("div");
        fillA.className = "metric-bar-fill fill-amber";
        fillA.style.width = Math.round((m.a / m.max) * 100) + "%";
        trackA.appendChild(fillA);

        const trackB = document.createElement("div");
        trackB.className = "metric-bar-track";
        const fillB = document.createElement("div");
        fillB.className = "metric-bar-fill fill-green";
        fillB.style.width = Math.round((m.b / m.max) * 100) + "%";
        trackB.appendChild(fillB);

        grp.appendChild(lbl);
        grp.appendChild(trackA);
        grp.appendChild(trackB);
        chartEl.appendChild(grp);
      });
    }
  }

  function renderSimulationControls() {
    const { Simulator, Aircraft } = getModules();
    const simStatus = Simulator.getStatus();
    const speed = Simulator.getSpeed();
    const runwayOccupied = Aircraft.getRunwayStatus() === "OCCUPIED";

    const badge = document.getElementById("sim-status-badge");
    const startBtn = document.getElementById("sim-start-btn");
    const pauseBtn = document.getElementById("sim-pause-btn");
    const resumeBtn = document.getElementById("sim-resume-btn");
    const runwayBtn = document.getElementById("sim-runway-toggle-btn");
    const clockEl = document.getElementById("sim-clock-display");

    if (clockEl) {
      clockEl.textContent = Simulator.getFormattedClock();
    }

    if (badge) {
      badge.textContent = simStatus.toUpperCase();
      badge.className = "status-pill " + (
        simStatus === "running"
          ? "status-pill-green"
          : simStatus === "paused"
            ? "urgency-warning"
            : "status-pill-sky"
      );
    }

    if (startBtn && pauseBtn && resumeBtn) {
      startBtn.classList.toggle("hidden", simStatus !== "standby");
      pauseBtn.disabled = simStatus !== "running";
      pauseBtn.classList.toggle("hidden", simStatus === "paused");
      resumeBtn.classList.toggle("hidden", simStatus !== "paused");
    }

    document.querySelectorAll(".sim-speed-btn").forEach(function (btn) {
      btn.classList.toggle("active", Number(btn.getAttribute("data-speed")) === speed);
    });

    if (runwayBtn) {
      runwayBtn.textContent = runwayOccupied ? "Set Runway Available" : "Set Runway Occupied";
    }
  }

  function triggerKpiFlash() {
    document.querySelectorAll(".kpi-value").forEach(function (el) {
      el.classList.remove("stat-updated");
      void el.offsetWidth;
      el.classList.add("stat-updated");
    });
  }

  function refreshDashboard(animateStats) {
    const { Aircraft, Scheduler, Alerts } = getModules();
    const rawList = Aircraft.getAircraftList();
    const runwayStatus = Aircraft.getRunwayStatus();
    const scheduleResult = Scheduler.generateRecommendedQueue(rawList, {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED"
    });
    const queue = scheduleResult.queue;
    const datasetMeta = Aircraft.getActiveDatasetMeta();
    const allAlerts = Alerts.getAlerts("all");

    document.getElementById("nav-queue-count").textContent = String(queue.length);
    document.getElementById("topbar-runway-status").textContent = runwayStatus;

    const topDot = document.getElementById("topbar-runway-dot");
    if (topDot) {
      topDot.className = "status-dot " + (runwayStatus === "OCCUPIED" ? "status-dot-amber" : "status-dot-green");
    }

    renderAtcDashboard(queue, runwayStatus, allAlerts);
    renderManagerDashboard(queue, datasetMeta);
    renderEmergencyDashboard(queue, allAlerts);
    renderQueueTable(queue);
    renderAlertsFeed();
    renderDatasetSelector();
    renderSimulationControls();
    renderScheduleComparison(rawList, runwayStatus);

    if (animateStats) {
      triggerKpiFlash();
    }
  }

  function handleSimulationTick(elapsedMinutes) {
    const { Aircraft, Scheduler, Alerts } = getModules();
    const result = Aircraft.advanceMinute(Scheduler.assessAircraftUrgency);

    result.crossedAlerts.forEach(function (ev) {
      const ac = ev.aircraft;
      const severity = ev.to === "critical" ? "critical" : "warning";
      const title = (severity === "critical" ? "Critical Fuel Alert: " : "Fuel Warning: ") + ac.id;
      const msg = ac.airline + " " + ac.model + " crossed into " + ev.to.toUpperCase() +
        " (" + ac.fuelMinutes + " min remaining) at sim +" + elapsedMinutes + "m.";
      Alerts.addAlert(severity, title, msg);
      Alerts.showToast(title, msg, severity);
      recordActivity(severity, title + " (" + ac.fuelMinutes + " min)");
    });

    refreshDashboard(true);
  }

  /* ========================================================================
     Session & Auth UI
     ======================================================================== */

  function applySessionToUi(session) {
    const roleCodeEl = document.getElementById("session-role-code");
    const roleNameEl = document.getElementById("session-role-name");
    const opNameEl = document.getElementById("session-operator-name");

    roleCodeEl.textContent = session.roleCode;
    roleCodeEl.className = "role-badge " + session.badgeClass;
    roleNameEl.textContent = session.roleName;
    opNameEl.textContent = session.operatorName;
  }

  function showLoginError(message) {
    const errorEl = document.getElementById("login-error");
    if (!errorEl) return;
    if (!message) {
      errorEl.textContent = "";
      errorEl.classList.add("hidden");
      return;
    }
    errorEl.textContent = message;
    errorEl.classList.remove("hidden");
  }

  function showAppShell(session) {
    const { Aircraft, Alerts } = getModules();
    const loginView = document.getElementById("login-view");
    const appShell = document.getElementById("app-shell");

    showLoginError("");
    applySessionToUi(session);
    updateAuthorizedNav(session);
    Alerts.seedFromAircraft(Aircraft.getAircraftList());
    recordActivity("safe", "Console session active for " + session.roleName + ".");
    refreshDashboard();

    loginView.classList.add("hidden");
    loginView.setAttribute("aria-hidden", "true");

    appShell.classList.remove("hidden");
    appShell.classList.add("entering");
    appShell.removeAttribute("aria-hidden");
    switchView(session.defaultView);
  }

  function showLoginView() {
    const { Simulator } = getModules();
    Simulator.stop();

    const loginView = document.getElementById("login-view");
    const appShell = document.getElementById("app-shell");
    const passInput = document.getElementById("login-password");
    const togglePassBtn = document.getElementById("toggle-password-btn");

    if (passInput) {
      passInput.value = "";
      passInput.type = "password";
    }
    if (togglePassBtn) {
      togglePassBtn.textContent = "Show";
      togglePassBtn.setAttribute("aria-pressed", "false");
      togglePassBtn.setAttribute("aria-label", "Show password");
    }

    appShell.classList.add("hidden");
    appShell.classList.remove("entering");
    appShell.setAttribute("aria-hidden", "true");

    loginView.classList.remove("hidden");
    loginView.removeAttribute("aria-hidden");
  }

  function bindEvents() {
    const { Auth, Aircraft, Alerts, Simulator } = getModules();

    const loginForm = document.getElementById("login-form");
    const userInput = document.getElementById("login-username");
    const passInput = document.getElementById("login-password");

    if (loginForm) {
      loginForm.addEventListener("submit", function (event) {
        event.preventDefault();
        const result = Auth.authenticate(
          userInput ? userInput.value : "",
          passInput ? passInput.value : ""
        );

        if (!result.ok) {
          showLoginError(result.error);
          return;
        }

        showAppShell(result.session);
        Alerts.showToast("Session Active", "Signed in as " + result.session.roleName + ".", "safe");
      });
    }

    [userInput, passInput].forEach(function (input) {
      if (input) {
        input.addEventListener("input", function () {
          showLoginError("");
        });
      }
    });

    const togglePassBtn = document.getElementById("toggle-password-btn");
    if (togglePassBtn && passInput) {
      togglePassBtn.addEventListener("click", function () {
        const showing = passInput.type === "text";
        passInput.type = showing ? "password" : "text";
        togglePassBtn.textContent = showing ? "Show" : "Hide";
        togglePassBtn.setAttribute("aria-pressed", String(!showing));
        togglePassBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      });
    }

    document.querySelectorAll(".demo-fill-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (userInput) userInput.value = btn.getAttribute("data-fill-user") || "";
        if (passInput) passInput.value = btn.getAttribute("data-fill-pass") || "";
        showLoginError("");
        if (userInput) userInput.focus();
      });
    });

    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        Auth.logout();
        showLoginView();
        Alerts.showToast("Signed Out", "Authority session ended.", "safe");
      });
    }

    document.querySelectorAll(".nav-item[data-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchView(btn.getAttribute("data-view"));
      });
    });

    document.querySelectorAll("[data-navigate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchView(btn.getAttribute("data-navigate"));
      });
    });

    const navToggleBtn = document.getElementById("nav-toggle-btn");
    const sidebar = document.getElementById("sidebar-nav");
    if (navToggleBtn && sidebar) {
      navToggleBtn.addEventListener("click", function () {
        const isOpen = sidebar.classList.toggle("open");
        navToggleBtn.setAttribute("aria-expanded", String(isOpen));
      });
    }

    const queueFilter = document.getElementById("queue-filter-op");
    if (queueFilter) {
      queueFilter.addEventListener("change", function () {
        AppState.queueFilter = queueFilter.value;
        refreshDashboard();
      });
    }

    const alertFilter = document.getElementById("alert-severity-filter");
    if (alertFilter) {
      alertFilter.addEventListener("change", function () {
        AppState.alertFilter = alertFilter.value;
        renderAlertsFeed();
      });
    }

    const simStartBtn = document.getElementById("sim-start-btn");
    if (simStartBtn) {
      simStartBtn.addEventListener("click", function () {
        Simulator.start(handleSimulationTick);
        recordActivity("safe", "What-if simulation started (" + Simulator.getSpeed() + "x speed).");
        renderSimulationControls();
        Alerts.showToast("Simulation Started", "Simulated clock advancing at " + Simulator.getSpeed() + "x speed.", "safe");
      });
    }

    const simPauseBtn = document.getElementById("sim-pause-btn");
    if (simPauseBtn) {
      simPauseBtn.addEventListener("click", function () {
        Simulator.pause();
        recordActivity("info", "Simulation paused at " + Simulator.getFormattedClock() + ".");
        renderSimulationControls();
        Alerts.showToast("Simulation Paused", "Simulated clock paused at " + Simulator.getFormattedClock() + ".", "warning");
      });
    }

    const simResumeBtn = document.getElementById("sim-resume-btn");
    if (simResumeBtn) {
      simResumeBtn.addEventListener("click", function () {
        Simulator.resume(handleSimulationTick);
        recordActivity("safe", "Simulation resumed at " + Simulator.getSpeed() + "x speed.");
        renderSimulationControls();
        Alerts.showToast("Simulation Resumed", "Simulated clock resumed.", "safe");
      });
    }

    document.querySelectorAll(".sim-speed-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const nextSpeed = Simulator.setSpeed(btn.getAttribute("data-speed"));
        renderSimulationControls();
        Alerts.showToast("Simulation Speed", "Speed set to " + nextSpeed + "x.", "safe");
      });
    });

    const simRunwayBtn = document.getElementById("sim-runway-toggle-btn");
    if (simRunwayBtn) {
      simRunwayBtn.addEventListener("click", function () {
        const nextStatus = Aircraft.getRunwayStatus() === "OCCUPIED" ? "AVAILABLE" : "OCCUPIED";
        Aircraft.setRunwayStatus(nextStatus);
        recordActivity(nextStatus === "OCCUPIED" ? "warning" : "safe", "RWY 27L status changed to " + nextStatus + ".");
        refreshDashboard();
        Alerts.showToast(
          "Runway State Updated",
          "RWY 27L set to " + nextStatus + ". Estimated waiting times recalculated.",
          nextStatus === "OCCUPIED" ? "warning" : "safe"
        );
      });
    }

    const simResetBtn = document.getElementById("sim-reset-btn");
    if (simResetBtn) {
      simResetBtn.addEventListener("click", function () {
        Simulator.reset();
        Aircraft.resetActiveDataset();
        Alerts.seedFromAircraft(Aircraft.getAircraftList());
        recordActivity("warning", "Simulation clock & active dataset reset to baseline.");
        refreshDashboard(true);
        Alerts.showToast("Simulation Reset", "Clock zeroed and shared dataset restored.", "warning");
      });
    }
  }

  function init() {
    const { Auth } = getModules();
    bindEvents();
    updateUtcClock();
    global.setInterval(updateUtcClock, 1000);

    const existingSession = Auth.getSession();
    if (existingSession) {
      showAppShell(existingSession);
    } else {
      showLoginView();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
