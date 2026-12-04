(function (global) {
  "use strict";

  const AppState = {
    activeView: null,
    queueSearch: "",
    queueOpFilter: "all",
    queueUrgencyFilter: "all",
    queueSortBy: "rank",
    alertFilter: "all",
    activityLog: [],
    previousRanks: {}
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
    if (AppState.activityLog.length > 20) {
      AppState.activityLog.pop();
    }
  }

  function createUrgencyBadge(urgency) {
    const span = document.createElement("span");
    span.className = "urgency-badge urgency-" + urgency.level;
    span.textContent = urgency.label;
    return span;
  }

  function formatEndurance(ac) {
    if (ac.operation === "Landing" && typeof ac.remainingEnduranceMinutes === "number") {
      return ac.remainingEnduranceMinutes + " min";
    }
    return "N/A";
  }

  function formatMargin(margin) {
    if (typeof margin !== "number") return "N/A";
    return (margin > 0 ? "+" : "") + margin + " min";
  }

  function marginClass(margin) {
    if (typeof margin !== "number") return "";
    if (margin <= 0) return "endurance-margin-crit";
    if (margin <= 15) return "endurance-margin-warn";
    return "endurance-margin-pos";
  }

  /* ========================================================================
     Navigation & Role Guards
     ======================================================================== */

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
      btn.classList.toggle("hidden", !Auth.canAccessView(session.roleId, viewName));
    });
  }

  /* ========================================================================
     Shared Queue Row Builder (11 Columns for ATC & Runway Queue)
     ======================================================================== */

  function buildFullQueueRow(ac, isReordered) {
    const tr = document.createElement("tr");
    tr.className = "queue-row" +
      (ac.urgency.level === "critical" ? " row-critical" : "") +
      (isReordered ? " row-reordered" : "");

    const tdRank = document.createElement("td");
    tdRank.className = "flight-id";
    tdRank.textContent = "#" + ac.recommendedRank;

    const tdId = document.createElement("td");
    const idSpan = document.createElement("span");
    idSpan.className = "flight-id";
    idSpan.textContent = ac.id;
    tdId.appendChild(idSpan);

    const tdAirline = document.createElement("td");
    tdAirline.textContent = ac.airline;

    const tdSize = document.createElement("td");
    tdSize.textContent = ac.size + " (" + ac.occupancyMinutes + "m)";

    const tdOp = document.createElement("td");
    tdOp.textContent = ac.operation;

    const tdEnd = document.createElement("td");
    tdEnd.className = "fuel-value";
    tdEnd.textContent = formatEndurance(ac);

    const tdCurr = document.createElement("td");
    tdCurr.textContent = ac.currentWaitingMinutes + " min";

    const tdAdd = document.createElement("td");
    tdAdd.textContent = "+" + ac.estimatedAdditionalWaitMinutes + " min";

    const tdProj = document.createElement("td");
    tdProj.className = "fuel-value";
    tdProj.textContent = ac.projectedTotalWaitMinutes + " min";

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
    tr.appendChild(tdEnd);
    tr.appendChild(tdCurr);
    tr.appendChild(tdAdd);
    tr.appendChild(tdProj);
    tr.appendChild(tdUrg);
    tr.appendChild(tdReason);
    return tr;
  }

  function buildCompactAlertItem(item) {
    const li = document.createElement("li");
    li.className = "alert-item";

    const mainDiv = document.createElement("div");
    mainDiv.className = "alert-item-main";
    const titleEl = document.createElement("span");
    titleEl.className = "alert-title";
    titleEl.textContent = item.title;
    const msgEl = document.createElement("span");
    msgEl.className = "alert-message";
    msgEl.textContent = item.reason;
    mainDiv.appendChild(titleEl);
    mainDiv.appendChild(msgEl);

    const rightDiv = document.createElement("div");
    rightDiv.style.display = "flex";
    rightDiv.style.alignItems = "center";
    rightDiv.style.gap = "8px";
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

  function renderTimelineInto(elementId, limit) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.innerHTML = "";

    if (!AppState.activityLog.length) {
      const li = document.createElement("li");
      li.className = "timeline-item";
      li.textContent = "Awaiting operational or simulation events.";
      el.appendChild(li);
      return;
    }

    AppState.activityLog.slice(0, limit || 6).forEach(function (ev) {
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
      el.appendChild(li);
    });
  }

  /* ========================================================================
     Page 2: ATC Operations Dashboard
     ======================================================================== */

  function renderAtcDashboard(scheduleResult, alerts, reorderedMap) {
    const queue = scheduleResult.queue;
    const runwayStatus = scheduleResult.runwayState.status;
    const airborne = queue.filter(function (ac) { return ac.operation === "Landing"; });
    const ground = queue.filter(function (ac) { return ac.operation === "Takeoff"; });
    const critical = queue.filter(function (ac) { return ac.urgency.level === "critical"; });

    const lowestAc = airborne
      .slice()
      .sort(function (a, b) { return a.remainingEnduranceMinutes - b.remainingEnduranceMinutes; })[0] || null;

    document.getElementById("atc-kpi-total").textContent = String(queue.length);
    document.getElementById("atc-kpi-landing").textContent = String(airborne.length);
    document.getElementById("atc-kpi-takeoff").textContent = String(ground.length);
    document.getElementById("atc-kpi-critical").textContent = String(critical.length);
    document.getElementById("atc-kpi-fuel-id").textContent = lowestAc
      ? "Lowest: " + lowestAc.id + " (" + lowestAc.remainingEnduranceMinutes + " min)"
      : "No airborne flights";

    const runwayPill = document.getElementById("atc-runway-pill");
    if (runwayPill) {
      runwayPill.textContent = "RUNWAY: " + runwayStatus;
      runwayPill.className = "status-pill " + (runwayStatus === "OCCUPIED" ? "status-pill-amber" : "status-pill-green");
    }

    const sepNote = document.getElementById("atc-separation-note");
    if (sepNote) {
      sepNote.textContent = "SEP: " + scheduleResult.config.separationMinutes + " MIN · RESERVE: " +
        scheduleResult.config.reserveMinutes + " MIN";
    }

    // Recommended Next Operation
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
          "<span>Size / Occupancy: <strong></strong></span>" +
          "<span>Current Wait: <strong></strong></span>" +
          "<span>Est. Add. Wait: <strong></strong></span>" +
          "<span>Projected Total: <strong></strong></span>";
        const strongs = metaDiv.querySelectorAll("strong");
        strongs[0].textContent = nextAc.airline;
        strongs[1].textContent = nextAc.size + " (" + nextAc.occupancyMinutes + " min)";
        strongs[2].textContent = nextAc.currentWaitingMinutes + " min";
        strongs[3].textContent = "+" + nextAc.estimatedAdditionalWaitMinutes + " min";
        strongs[4].textContent = nextAc.projectedTotalWaitMinutes + " min";

        const reasonDiv = document.createElement("div");
        reasonDiv.className = "next-op-reason";
        reasonDiv.textContent = nextAc.recommendationReason;

        nextCard.appendChild(topDiv);
        nextCard.appendChild(metaDiv);
        nextCard.appendChild(reasonDiv);
      }
    }

    // Complete Priority Queue
    const seqBody = document.getElementById("atc-sequence-body");
    if (seqBody) {
      seqBody.innerHTML = "";
      queue.forEach(function (ac) {
        seqBody.appendChild(buildFullQueueRow(ac, Boolean(reorderedMap[ac.id])));
      });
    }

    // Compact Active Alerts (Critical & Warning preview only)
    const atcAlerts = document.getElementById("atc-active-alerts");
    if (atcAlerts) {
      atcAlerts.innerHTML = "";
      const urgentAlerts = alerts.filter(function (a) { return a.severity !== "info"; }).slice(0, 3);
      if (!urgentAlerts.length) {
        const li = document.createElement("li");
        li.className = "alert-item";
        li.textContent = "No active critical or warning alerts.";
        atcAlerts.appendChild(li);
      } else {
        urgentAlerts.forEach(function (item) {
          atcAlerts.appendChild(buildCompactAlertItem(item));
        });
      }
    }

    renderTimelineInto("atc-activity-timeline", 5);
  }

  /* ========================================================================
     Page 3: Operations Analytics (Manager — Aggregate Metrics Only)
     ======================================================================== */

  function renderManagerDashboard(scheduleResult, comparison, datasetMeta) {
    const queue = scheduleResult.queue;
    const count = queue.length;
    const airborne = queue.filter(function (ac) { return ac.operation === "Landing"; });
    const ground = queue.filter(function (ac) { return ac.operation === "Takeoff"; });
    const criticalCount = queue.filter(function (ac) { return ac.urgency.level === "critical"; }).length;
    const warningCount = queue.filter(function (ac) { return ac.urgency.level === "warning"; }).length;

    const smart = comparison.smartRunway;
    const fcfs = comparison.fcfs;

    document.getElementById("mgr-kpi-total").textContent = String(count);
    document.getElementById("mgr-kpi-split").textContent =
      airborne.length + " Landing · " + ground.length + " Takeoff";
    document.getElementById("mgr-kpi-avg-current").textContent = smart.avgCurrentWaitMinutes + " min";
    document.getElementById("mgr-kpi-avg-add").textContent =
      "Avg. est. additional: +" + smart.avgEstAddWaitMinutes + " min";
    document.getElementById("mgr-kpi-max-total").textContent = smart.maxProjectedTotalWaitMinutes + " min";
    document.getElementById("mgr-kpi-avg-total").textContent =
      "Avg. projected total: " + smart.avgProjectedTotalWaitMinutes + " min";
    document.getElementById("mgr-kpi-utilization").textContent = smart.simulatedUtilizationPct + "%";
    document.getElementById("mgr-kpi-availability").textContent =
      "Runway Availability: " + scheduleResult.runwayState.status;

    document.getElementById("mgr-dataset-pill").textContent = datasetMeta.id.toUpperCase();

    const landingPct = count ? Math.round((airborne.length / count) * 100) : 0;
    const takeoffPct = count ? 100 - landingPct : 0;

    document.getElementById("mgr-bar-land-val").textContent = landingPct + "% (" + airborne.length + ")";
    document.getElementById("mgr-bar-land-fill").style.width = landingPct + "%";
    document.getElementById("mgr-bar-takeoff-val").textContent = takeoffPct + "% (" + ground.length + ")";
    document.getElementById("mgr-bar-takeoff-fill").style.width = takeoffPct + "%";

    // Size Distribution (showing occupancy impact)
    const sizeChart = document.getElementById("mgr-size-chart");
    if (sizeChart) {
      sizeChart.innerHTML = "";
      [
        { name: "Small", occ: 2, cls: "fill-green" },
        { name: "Medium", occ: 3, cls: "fill-sky" },
        { name: "Large", occ: 4, cls: "fill-amber" }
      ].forEach(function (cfgSize) {
        const sizeCount = queue.filter(function (ac) { return ac.size === cfgSize.name; }).length;
        const pct = count ? Math.round((sizeCount / count) * 100) : 0;

        const grp = document.createElement("div");
        grp.className = "metric-bar-group";
        const lbl = document.createElement("div");
        lbl.className = "metric-bar-label";
        lbl.innerHTML = "<span></span><strong></strong>";
        lbl.querySelector("span").textContent = cfgSize.name + " (" + cfgSize.occ + " min occupancy)";
        lbl.querySelector("strong").textContent = sizeCount + " (" + pct + "%)";

        const track = document.createElement("div");
        track.className = "metric-bar-track";
        const fill = document.createElement("div");
        fill.className = "metric-bar-fill " + cfgSize.cls;
        fill.style.width = pct + "%";
        track.appendChild(fill);

        grp.appendChild(lbl);
        grp.appendChild(track);
        sizeChart.appendChild(grp);
      });
    }

    // Manager Comparison Table (FCFS vs SmartRunway)
    const compBody = document.getElementById("mgr-comp-body");
    if (compBody) {
      compBody.innerHTML = "";
      [
        { label: "Avg. Est. Additional Wait", a: fcfs.avgEstAddWaitMinutes + " min", b: smart.avgEstAddWaitMinutes + " min" },
        { label: "Avg. Projected Total Wait", a: fcfs.avgProjectedTotalWaitMinutes + " min", b: smart.avgProjectedTotalWaitMinutes + " min" },
        { label: "Max Projected Total Wait", a: fcfs.maxProjectedTotalWaitMinutes + " min", b: smart.maxProjectedTotalWaitMinutes + " min" },
        { label: "Sim. Reserve Violations", a: String(fcfs.thresholdViolations), b: String(smart.thresholdViolations) }
      ].forEach(function (r) {
        const tr = document.createElement("tr");
        const tdL = document.createElement("td");
        tdL.textContent = r.label;
        const tdA = document.createElement("td");
        tdA.className = "fuel-value";
        tdA.textContent = r.a;
        const tdB = document.createElement("td");
        tdB.className = "fuel-value";
        tdB.textContent = r.b;
        tr.appendChild(tdL);
        tr.appendChild(tdA);
        tr.appendChild(tdB);
        compBody.appendChild(tr);
      });
    }

    const compExp = document.getElementById("mgr-comp-explanation");
    if (compExp) {
      compExp.textContent = comparison.explanation;
    }

    // Aggregate Urgency Count Pill (no individual aircraft endurance exposed)
    const urgPill = document.getElementById("mgr-urgency-summary");
    if (urgPill) {
      urgPill.textContent = criticalCount + " CRITICAL · " + warningCount + " WARNING";
    }

    // Projected Sequence Wait Chart across ALL aircraft in active dataset (slot-based, no endurance exposed)
    const waitChart = document.getElementById("mgr-wait-chart");
    if (waitChart) {
      waitChart.innerHTML = "";
      const barsWrap = document.createElement("div");
      barsWrap.className = "chart-bars";
      const labelsWrap = document.createElement("div");
      labelsWrap.className = "chart-labels-row";

      const peak = Math.max(1, smart.maxProjectedTotalWaitMinutes);

      queue.forEach(function (ac) {
        const col = document.createElement("div");
        col.className = "chart-bar-col";
        const val = document.createElement("span");
        val.className = "chart-bar-val";
        val.textContent = ac.projectedTotalWaitMinutes + "m";

        const rect = document.createElement("div");
        const barColor = ac.size === "Large" ? " bar-amber" : ac.size === "Small" ? " bar-green" : "";
        rect.className = "chart-bar-rect" + barColor;
        rect.style.height = Math.max(8, Math.round((ac.projectedTotalWaitMinutes / peak) * 100)) + "%";
        rect.title = "Slot #" + ac.recommendedRank + " (" + ac.size + " " + ac.operation + "): " +
          ac.currentWaitingMinutes + "m current + " + ac.estimatedAdditionalWaitMinutes + "m est. add.";

        col.appendChild(val);
        col.appendChild(rect);
        barsWrap.appendChild(col);

        const lbl = document.createElement("div");
        lbl.className = "chart-label-cell";
        lbl.textContent = "#" + ac.recommendedRank;
        labelsWrap.appendChild(lbl);
      });

      waitChart.appendChild(barsWrap);
      waitChart.appendChild(labelsWrap);
    }
  }

  /* ========================================================================
     Page 4: Emergency Operations Watch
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

      const tdFlight = document.createElement("td");
      const meta = document.createElement("div");
      meta.className = "aircraft-meta";
      const idEl = document.createElement("span");
      idEl.className = "flight-id";
      idEl.textContent = ac.id;
      const subEl = document.createElement("span");
      subEl.className = "aircraft-type";
      subEl.textContent = ac.airline + " · " + ac.model;
      meta.appendChild(idEl);
      meta.appendChild(subEl);
      tdFlight.appendChild(meta);

      const tdRem = document.createElement("td");
      tdRem.className = "fuel-value";
      tdRem.textContent = formatEndurance(ac);

      const tdWait = document.createElement("td");
      tdWait.textContent = "+" + ac.estimatedAdditionalWaitMinutes + " min";

      const tdMargin = document.createElement("td");
      tdMargin.className = marginClass(ac.enduranceMarginMinutes);
      tdMargin.textContent = formatMargin(ac.enduranceMarginMinutes);

      const tdUrg = document.createElement("td");
      tdUrg.appendChild(createUrgencyBadge(ac.urgency));

      tr.appendChild(tdFlight);
      tr.appendChild(tdRem);
      tr.appendChild(tdWait);
      tr.appendChild(tdMargin);
      tr.appendChild(tdUrg);
      tbody.appendChild(tr);
    });
  }

  function renderEmergencyDashboard(scheduleResult, alerts) {
    const queue = scheduleResult.queue;
    const criticalList = queue.filter(function (ac) { return ac.urgency.level === "critical"; });
    const warningList = queue.filter(function (ac) { return ac.urgency.level === "warning"; });
    const airborne = queue
      .filter(function (ac) { return ac.operation === "Landing" && typeof ac.remainingEnduranceMinutes === "number"; })
      .sort(function (a, b) { return a.enduranceMarginMinutes - b.enduranceMarginMinutes; });

    const mostUrgent = airborne[0] || null;
    const urgentAlerts = alerts.filter(function (a) { return a.severity !== "info"; });

    document.getElementById("emo-kpi-critical").textContent = String(criticalList.length);
    document.getElementById("emo-kpi-warning").textContent = String(warningList.length);
    document.getElementById("emo-kpi-alerts").textContent = String(urgentAlerts.length);

    if (mostUrgent) {
      document.getElementById("emo-kpi-lowest").textContent = formatMargin(mostUrgent.enduranceMarginMinutes);
      document.getElementById("emo-kpi-lowest-id").textContent =
        mostUrgent.id + " (" + mostUrgent.remainingEnduranceMinutes + "m rem)";
    } else {
      document.getElementById("emo-kpi-lowest").textContent = "-- min";
      document.getElementById("emo-kpi-lowest-id").textContent = "No airborne arrivals";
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

    // Endurance vs. Projected Wait Visualization
    const endList = document.getElementById("emo-endurance-list");
    if (endList) {
      endList.innerHTML = "";
      airborne.forEach(function (ac) {
        const pct = Math.min(100, Math.round((ac.remainingEnduranceMinutes / 65) * 100));
        const grp = document.createElement("div");
        grp.className = "endurance-item";

        const head = document.createElement("div");
        head.className = "endurance-item-head";
        head.innerHTML = "<span class='flight-id'></span><strong class='" + marginClass(ac.enduranceMarginMinutes) + "'></strong>";
        head.querySelector("span").textContent = ac.id + " · " + ac.airline;
        head.querySelector("strong").textContent = "Margin: " + formatMargin(ac.enduranceMarginMinutes);

        const sub = document.createElement("div");
        sub.className = "endurance-meta-row";
        sub.innerHTML = "<span></span><span></span>";
        sub.children[0].textContent = "Remaining: " + ac.remainingEnduranceMinutes + " min";
        sub.children[1].textContent = "Est. Add. Wait: +" + ac.estimatedAdditionalWaitMinutes + " min";

        const track = document.createElement("div");
        track.className = "metric-bar-track";
        const fill = document.createElement("div");
        fill.className = "metric-bar-fill " +
          (ac.urgency.level === "critical" ? "bar-red" : ac.urgency.level === "warning" ? "fill-amber" : "fill-green");
        fill.style.width = pct + "%";
        track.appendChild(fill);

        grp.appendChild(head);
        grp.appendChild(sub);
        grp.appendChild(track);
        endList.appendChild(grp);
      });
    }

    const recentList = document.getElementById("emo-recent-alerts");
    if (recentList) {
      recentList.innerHTML = "";
      if (!urgentAlerts.length) {
        const li = document.createElement("li");
        li.className = "alert-item";
        li.textContent = "No critical or warning alerts in current scenario.";
        recentList.appendChild(li);
      } else {
        urgentAlerts.slice(0, 5).forEach(function (item) {
          recentList.appendChild(buildCompactAlertItem(item));
        });
      }
    }
  }

  /* ========================================================================
     Page 5: Runway Queue (Search, Filters, Sorting)
     ======================================================================== */

  function renderQueueTable(queue, reorderedMap) {
    const tbody = document.getElementById("queue-table-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    const term = AppState.queueSearch.trim().toLowerCase();
    let list = queue.filter(function (ac) {
      if (AppState.queueOpFilter !== "all" && ac.operation !== AppState.queueOpFilter) {
        return false;
      }
      if (AppState.queueUrgencyFilter !== "all" && ac.urgency.level !== AppState.queueUrgencyFilter) {
        return false;
      }
      if (term) {
        const matchId = ac.id.toLowerCase().indexOf(term) !== -1;
        const matchAirline = ac.airline.toLowerCase().indexOf(term) !== -1;
        if (!matchId && !matchAirline) return false;
      }
      return true;
    });

    if (AppState.queueSortBy === "currentWait") {
      list = list.slice().sort(function (a, b) {
        return b.currentWaitingMinutes - a.currentWaitingMinutes;
      });
    } else if (AppState.queueSortBy === "projectedWait") {
      list = list.slice().sort(function (a, b) {
        return b.projectedTotalWaitMinutes - a.projectedTotalWaitMinutes;
      });
    } else if (AppState.queueSortBy === "endurance") {
      list = list.slice().sort(function (a, b) {
        const ea = typeof a.remainingEnduranceMinutes === "number" ? a.remainingEnduranceMinutes : 9999;
        const eb = typeof b.remainingEnduranceMinutes === "number" ? b.remainingEnduranceMinutes : 9999;
        return ea - eb;
      });
    }

    if (!list.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 11;
      td.textContent = "No aircraft match the selected search or filter criteria.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    list.forEach(function (ac) {
      tbody.appendChild(buildFullQueueRow(ac, Boolean(reorderedMap[ac.id])));
    });
  }

  /* ========================================================================
     Page 6: Alerts & Advisories (Full History & Acknowledgement)
     ======================================================================== */

  function renderAlertsTable() {
    const { Alerts } = getModules();
    const tbody = document.getElementById("alerts-table-body");
    const countEl = document.getElementById("nav-alert-count");

    const allAlerts = Alerts.getAlerts("all");
    const filtered = Alerts.getAlerts(AppState.alertFilter);

    if (countEl) {
      const activeCritical = allAlerts.filter(function (a) {
        return a.severity === "critical" && !a.acknowledged;
      }).length;
      countEl.textContent = String(activeCritical);
    }

    if (!tbody) return;
    tbody.innerHTML = "";

    if (!filtered.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.textContent = "No alerts matching the selected severity filter.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    filtered.forEach(function (item) {
      const tr = document.createElement("tr");
      if (item.severity === "critical" && !item.acknowledged) {
        tr.className = "row-critical";
      }

      const tdSev = document.createElement("td");
      const badge = document.createElement("span");
      const sevClass = item.severity === "critical"
        ? "urgency-critical"
        : item.severity === "warning"
          ? "urgency-warning"
          : "badge-sky";
      badge.className = "urgency-badge " + sevClass;
      badge.textContent = item.severity;
      tdSev.appendChild(badge);

      const tdFlight = document.createElement("td");
      tdFlight.className = "flight-id";
      tdFlight.textContent = item.flightId || "SYSTEM";

      const tdTime = document.createElement("td");
      tdTime.className = "alert-time";
      tdTime.textContent = item.timestamp;

      const tdTitle = document.createElement("td");
      tdTitle.style.fontWeight = "600";
      tdTitle.textContent = item.title;

      const tdReason = document.createElement("td");
      tdReason.className = "aircraft-type";
      tdReason.textContent = item.reason;

      const tdAck = document.createElement("td");
      const ackBtn = document.createElement("button");
      ackBtn.type = "button";
      ackBtn.className = "ack-btn" + (item.acknowledged ? " acknowledged" : "");
      ackBtn.textContent = item.acknowledged ? "Acknowledged" : "Acknowledge";
      ackBtn.addEventListener("click", function () {
        Alerts.toggleAcknowledge(item.id);
        renderAlertsTable();
      });
      tdAck.appendChild(ackBtn);

      tr.appendChild(tdSev);
      tr.appendChild(tdFlight);
      tr.appendChild(tdTime);
      tr.appendChild(tdTitle);
      tr.appendChild(tdReason);
      tr.appendChild(tdAck);
      tbody.appendChild(tr);
    });
  }

  /* ========================================================================
     Page 7: What-If Simulator & FCFS Comparison
     ======================================================================== */

  function renderDatasetSelector() {
    const { Aircraft, Scheduler, Alerts, Simulator } = getModules();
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
        if (Aircraft.setDataset(ds.id)) {
          Simulator.reset();
          Alerts.resetAll();
          AppState.previousRanks = {};
          const freshRes = Scheduler.generateRecommendedQueue(Aircraft.getAircraftList(), {
            status: Aircraft.getRunwayStatus(),
            isOccupied: false
          });
          Alerts.seedFromSchedule(freshRes.alerts);
          recordActivity("safe", "Loaded scenario: " + ds.name + " (" + ds.count + " aircraft).");
          Alerts.showToast("Scenario Loaded", ds.name + " (" + ds.count + " aircraft).", "safe");
          refreshDashboard(true);
        }
      });

      container.appendChild(btn);
    });
  }

  function renderSimulatorSection(scheduleResult, comparison) {
    const { Simulator, Aircraft } = getModules();
    const simStatus = Simulator.getStatus();
    const speed = Simulator.getSpeed();
    const runwayOccupied = Aircraft.getRunwayStatus() === "OCCUPIED";
    const formattedClock = Simulator.getFormattedClock();

    const clockEl = document.getElementById("sim-clock-display");
    const topClockEl = document.getElementById("topbar-sim-clock");
    if (clockEl) clockEl.textContent = formattedClock;
    if (topClockEl) topClockEl.textContent = formattedClock;

    const sidebarSim = document.getElementById("sidebar-sim-state");
    if (sidebarSim) {
      sidebarSim.textContent = "Simulator: " + simStatus.charAt(0).toUpperCase() + simStatus.slice(1) + " (" + speed + "x)";
    }

    const badge = document.getElementById("sim-status-badge");
    const startBtn = document.getElementById("sim-start-btn");
    const pauseBtn = document.getElementById("sim-pause-btn");
    const resumeBtn = document.getElementById("sim-resume-btn");
    const runwayBtn = document.getElementById("sim-runway-toggle-btn");

    if (badge) {
      badge.textContent = simStatus.toUpperCase();
      badge.className = "status-pill " + (
        simStatus === "running"
          ? "status-pill-green"
          : simStatus === "paused"
            ? "status-pill-amber"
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

    // Current Scenario Mini Stats
    const statsEl = document.getElementById("sim-scenario-stats");
    if (statsEl) {
      const q = scheduleResult.queue;
      const crit = q.filter(function (ac) { return ac.urgency.level === "critical"; }).length;
      const warn = q.filter(function (ac) { return ac.urgency.level === "warning"; }).length;
      statsEl.innerHTML = "";
      [
        { label: "Aircraft Count", value: String(q.length) },
        { label: "Critical / Warning", value: crit + " / " + warn },
        { label: "Sim. Horizon", value: scheduleResult.feasibility.totalHorizonMinutes + " min" }
      ].forEach(function (item) {
        const wrap = document.createElement("div");
        wrap.className = "sim-stat-chip";
        const dt = document.createElement("dt");
        dt.textContent = item.label;
        const dd = document.createElement("dd");
        dd.textContent = item.value;
        wrap.appendChild(dt);
        wrap.appendChild(dd);
        statsEl.appendChild(wrap);
      });
    }

    // FCFS vs SmartRunway Comparison Table & Chart
    const tbody = document.getElementById("sim-comparison-body");
    if (tbody) {
      tbody.innerHTML = "";
      [
        {
          label: "Average Est. Additional Wait",
          fcfs: comparison.fcfs.avgEstAddWaitMinutes + " min",
          smart: comparison.smartRunway.avgEstAddWaitMinutes + " min"
        },
        {
          label: "Average Projected Total Wait",
          fcfs: comparison.fcfs.avgProjectedTotalWaitMinutes + " min",
          smart: comparison.smartRunway.avgProjectedTotalWaitMinutes + " min"
        },
        {
          label: "Maximum Projected Total Wait",
          fcfs: comparison.fcfs.maxProjectedTotalWaitMinutes + " min",
          smart: comparison.smartRunway.maxProjectedTotalWaitMinutes + " min"
        },
        {
          label: "Cumulative Projected Delay",
          fcfs: comparison.fcfs.cumulativeProjectedDelayMinutes + " min",
          smart: comparison.smartRunway.cumulativeProjectedDelayMinutes + " min"
        },
        {
          label: "Sim. Reserve Violations (Margin ≤ 0)",
          fcfs: String(comparison.fcfs.thresholdViolations),
          smart: String(comparison.smartRunway.thresholdViolations)
        }
      ].forEach(function (r) {
        const tr = document.createElement("tr");
        const tdL = document.createElement("td");
        tdL.textContent = r.label;
        const tdA = document.createElement("td");
        tdA.className = "fuel-value";
        tdA.textContent = r.fcfs;
        const tdB = document.createElement("td");
        tdB.className = "fuel-value";
        tdB.textContent = r.smart;
        tr.appendChild(tdL);
        tr.appendChild(tdA);
        tr.appendChild(tdB);
        tbody.appendChild(tr);
      });
    }

    const compExp = document.getElementById("sim-comparison-explanation");
    if (compExp) {
      compExp.textContent = comparison.explanation;
    }

    const chartEl = document.getElementById("sim-comparison-chart");
    if (chartEl) {
      chartEl.innerHTML = "";
      [
        {
          label: "Avg. Projected Total Wait",
          a: comparison.fcfs.avgProjectedTotalWaitMinutes,
          b: comparison.smartRunway.avgProjectedTotalWaitMinutes,
          unit: " min"
        },
        {
          label: "Max Projected Total Wait",
          a: comparison.fcfs.maxProjectedTotalWaitMinutes,
          b: comparison.smartRunway.maxProjectedTotalWaitMinutes,
          unit: " min"
        },
        {
          label: "Simulated Reserve Violations",
          a: comparison.fcfs.thresholdViolations,
          b: comparison.smartRunway.thresholdViolations,
          unit: " flights"
        }
      ].forEach(function (m) {
        const maxVal = Math.max(1, m.a, m.b);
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
        fillA.style.width = Math.round((m.a / maxVal) * 100) + "%";
        trackA.appendChild(fillA);

        const trackB = document.createElement("div");
        trackB.className = "metric-bar-track";
        const fillB = document.createElement("div");
        fillB.className = "metric-bar-fill fill-green";
        fillB.style.width = Math.round((m.b / maxVal) * 100) + "%";
        trackB.appendChild(fillB);

        grp.appendChild(lbl);
        grp.appendChild(trackA);
        grp.appendChild(trackB);
        chartEl.appendChild(grp);
      });
    }

    renderTimelineInto("sim-event-log", 12);
  }

  /* ========================================================================
     Central Refresh Pipeline (Single Source of Truth)
     ======================================================================== */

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
    const runwayState = {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED"
    };

    const scheduleResult = Scheduler.generateRecommendedQueue(rawList, runwayState);
    const comparison = Scheduler.compareSchedules(rawList, runwayState);
    const datasetMeta = Aircraft.getActiveDatasetMeta();
    const allAlerts = Alerts.getAlerts("all");

    // Detect queue rank changes for reorder flash
    const reorderedMap = {};
    const nextRanks = {};
    scheduleResult.queue.forEach(function (ac) {
      nextRanks[ac.id] = ac.recommendedRank;
      if (AppState.previousRanks[ac.id] && AppState.previousRanks[ac.id] !== ac.recommendedRank) {
        reorderedMap[ac.id] = true;
      }
    });
    AppState.previousRanks = nextRanks;

    document.getElementById("nav-queue-count").textContent = String(scheduleResult.queue.length);
    document.getElementById("topbar-runway-status").textContent = runwayStatus;

    const topDot = document.getElementById("topbar-runway-dot");
    if (topDot) {
      topDot.className = "status-dot " + (runwayStatus === "OCCUPIED" ? "status-dot-amber" : "status-dot-green");
    }

    renderAtcDashboard(scheduleResult, allAlerts, reorderedMap);
    renderManagerDashboard(scheduleResult, comparison, datasetMeta);
    renderEmergencyDashboard(scheduleResult, allAlerts);
    renderQueueTable(scheduleResult.queue, reorderedMap);
    renderAlertsTable();
    renderDatasetSelector();
    renderSimulatorSection(scheduleResult, comparison);

    if (animateStats) {
      triggerKpiFlash();
    }
  }

  function handleSimulationTick(elapsedMinutes) {
    const { Aircraft, Scheduler, Alerts } = getModules();
    const updatedList = Aircraft.advanceMinute();
    const runwayStatus = Aircraft.getRunwayStatus();
    const scheduleResult = Scheduler.generateRecommendedQueue(updatedList, {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED"
    });

    const newlyTriggered = Alerts.syncFromTick(scheduleResult.alerts, elapsedMinutes);
    newlyTriggered.forEach(function (alertItem) {
      Alerts.showToast(alertItem.title, alertItem.reason, alertItem.severity);
      recordActivity(alertItem.severity, alertItem.title);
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
    const { Aircraft, Scheduler, Alerts } = getModules();
    const loginView = document.getElementById("login-view");
    const appShell = document.getElementById("app-shell");

    showLoginError("");
    applySessionToUi(session);
    updateAuthorizedNav(session);

    const runwayStatus = Aircraft.getRunwayStatus();
    const initSchedule = Scheduler.generateRecommendedQueue(Aircraft.getAircraftList(), {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED"
    });
    Alerts.seedFromSchedule(initSchedule.alerts);
    recordActivity("safe", "Signed in as " + session.roleName + ".");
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

    document.querySelectorAll(".demo-role-btn").forEach(function (b) {
      b.classList.remove("selected");
    });

    appShell.classList.add("hidden");
    appShell.classList.remove("entering");
    appShell.setAttribute("aria-hidden", "true");

    loginView.classList.remove("hidden");
    loginView.removeAttribute("aria-hidden");
  }

  function bindEvents() {
    const { Auth, Aircraft, Scheduler, Alerts, Simulator } = getModules();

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

    document.querySelectorAll(".demo-role-btn[data-demo-role]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const roleId = btn.getAttribute("data-demo-role");
        const creds = Auth.getDemoCredentials(roleId);
        if (!creds) return;
        if (userInput) userInput.value = creds.username;
        if (passInput) passInput.value = creds.password;
        showLoginError("");

        document.querySelectorAll(".demo-role-btn").forEach(function (b) {
          b.classList.toggle("selected", b === btn);
        });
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

    // Queue Search, Filters & Sort
    const queueSearch = document.getElementById("queue-search-input");
    if (queueSearch) {
      queueSearch.addEventListener("input", function () {
        AppState.queueSearch = queueSearch.value;
        refreshDashboard();
      });
    }

    const queueFilterOp = document.getElementById("queue-filter-op");
    if (queueFilterOp) {
      queueFilterOp.addEventListener("change", function () {
        AppState.queueOpFilter = queueFilterOp.value;
        refreshDashboard();
      });
    }

    const queueFilterUrg = document.getElementById("queue-filter-urgency");
    if (queueFilterUrg) {
      queueFilterUrg.addEventListener("change", function () {
        AppState.queueUrgencyFilter = queueFilterUrg.value;
        refreshDashboard();
      });
    }

    const queueSort = document.getElementById("queue-sort-by");
    if (queueSort) {
      queueSort.addEventListener("change", function () {
        AppState.queueSortBy = queueSort.value;
        refreshDashboard();
      });
    }

    const alertFilter = document.getElementById("alert-severity-filter");
    if (alertFilter) {
      alertFilter.addEventListener("change", function () {
        AppState.alertFilter = alertFilter.value;
        renderAlertsTable();
      });
    }

    // Simulator Controls
    const simStartBtn = document.getElementById("sim-start-btn");
    if (simStartBtn) {
      simStartBtn.addEventListener("click", function () {
        Simulator.start(handleSimulationTick);
        recordActivity("safe", "Simulation started (" + Simulator.getSpeed() + "x speed).");
        refreshDashboard();
        Alerts.showToast("Simulation Started", "Simulated clock advancing at " + Simulator.getSpeed() + "x speed.", "safe");
      });
    }

    const simPauseBtn = document.getElementById("sim-pause-btn");
    if (simPauseBtn) {
      simPauseBtn.addEventListener("click", function () {
        Simulator.pause();
        recordActivity("info", "Simulation paused at " + Simulator.getFormattedClock() + ".");
        refreshDashboard();
        Alerts.showToast("Simulation Paused", "Simulated clock paused at " + Simulator.getFormattedClock() + ".", "warning");
      });
    }

    const simResumeBtn = document.getElementById("sim-resume-btn");
    if (simResumeBtn) {
      simResumeBtn.addEventListener("click", function () {
        Simulator.resume(handleSimulationTick);
        recordActivity("safe", "Simulation resumed at " + Simulator.getSpeed() + "x speed.");
        refreshDashboard();
        Alerts.showToast("Simulation Resumed", "Simulated clock resumed.", "safe");
      });
    }

    document.querySelectorAll(".sim-speed-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const nextSpeed = Simulator.setSpeed(btn.getAttribute("data-speed"));
        recordActivity("info", "Simulation speed changed to " + nextSpeed + "x.");
        refreshDashboard();
        Alerts.showToast("Simulation Speed", "Speed set to " + nextSpeed + "x.", "safe");
      });
    });

    const simRunwayBtn = document.getElementById("sim-runway-toggle-btn");
    if (simRunwayBtn) {
      simRunwayBtn.addEventListener("click", function () {
        const nextStatus = Aircraft.getRunwayStatus() === "OCCUPIED" ? "AVAILABLE" : "OCCUPIED";
        Aircraft.setRunwayStatus(nextStatus);
        recordActivity(nextStatus === "OCCUPIED" ? "warning" : "safe", "RWY 27L availability set to " + nextStatus + ".");
        refreshDashboard(true);
        Alerts.showToast(
          "Runway Availability Updated",
          "RWY 27L is now " + nextStatus + ". Sequence wait times recalculated.",
          nextStatus === "OCCUPIED" ? "warning" : "safe"
        );
      });
    }

    const simResetBtn = document.getElementById("sim-reset-btn");
    if (simResetBtn) {
      simResetBtn.addEventListener("click", function () {
        Simulator.reset();
        Aircraft.resetActiveDataset();
        Alerts.resetAll();
        AppState.previousRanks = {};
        const resetRes = Scheduler.generateRecommendedQueue(Aircraft.getAircraftList(), {
          status: Aircraft.getRunwayStatus(),
          isOccupied: false
        });
        Alerts.seedFromSchedule(resetRes.alerts);
        recordActivity("warning", "Simulation clock zeroed and active scenario restored.");
        refreshDashboard(true);
        Alerts.showToast("Simulation Reset", "Clock zeroed and baseline scenario restored.", "warning");
      });
    }
  }

  function init() {
    const { Auth } = getModules();
    bindEvents();

    const existingSession = Auth.getSession();
    if (existingSession) {
      showAppShell(existingSession);
    } else {
      showLoginView();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
