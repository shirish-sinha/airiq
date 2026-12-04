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
    if (AppState.activityLog.length > 25) {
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

  function clearContainerIds(ids) {
    ids.forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.innerHTML = "";
    });
  }

  /**
   * Ensures no unauthorized role data ever lingers in hidden DOM elements.
   */
  function clearAllDynamicDomForIsolation(roleId) {
    const { Permissions } = getModules();

    if (!roleId || !Permissions.hasPermission("view:atc_dashboard", roleId)) {
      clearContainerIds([
        "atc-next-op-card",
        "atc-upcoming-body",
        "atc-active-alerts",
        "atc-activity-timeline"
      ]);
    }
    if (!roleId || !Permissions.hasPermission("view:manager_dashboard", roleId)) {
      clearContainerIds([
        "mgr-size-chart",
        "mgr-comp-body",
        "mgr-comp-explanation",
        "mgr-wait-chart"
      ]);
    }
    if (!roleId || !Permissions.hasPermission("view:emergency_dashboard", roleId)) {
      clearContainerIds([
        "emo-critical-body",
        "emo-warning-body",
        "emo-endurance-list",
        "emo-recent-alerts"
      ]);
    }
    if (!roleId || !Permissions.hasPermission("view:full_queue", roleId)) {
      clearContainerIds(["queue-table-body"]);
    }
    if (
      !roleId ||
      (!Permissions.hasPermission("view:operational_alerts", roleId) &&
       !Permissions.hasPermission("view:emergency_alerts", roleId))
    ) {
      clearContainerIds(["alerts-table-body"]);
    }
    if (!roleId || !Permissions.hasPermission("view:fcfs_comparison", roleId)) {
      clearContainerIds(["sim-comparison-body", "sim-comparison-explanation", "sim-comparison-chart"]);
    }
    if (!roleId) {
      clearContainerIds(["completed-table-body", "dataset-selector-list", "sim-scenario-stats", "sim-event-log"]);
    }
  }

  /* ========================================================================
     Navigation & Role Guards
     ======================================================================== */

  function switchView(viewName) {
    const { Auth, Permissions, Alerts } = getModules();
    const session = Auth.getSession();

    if (!session) {
      showLoginView();
      return;
    }

    let targetView = viewName;
    if (!Permissions.validateRoleAccess(targetView, session.roleId)) {
      targetView = session.defaultView;
      Alerts.showToast(
        "Access Restricted",
        "Your authority role does not have permission for that section.",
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
    const { Permissions } = getModules();
    document.querySelectorAll(".nav-item[data-view]").forEach(function (btn) {
      const viewName = btn.getAttribute("data-view");
      const allowed = Permissions.validateRoleAccess(viewName, session.roleId);
      btn.classList.toggle("hidden", !allowed);
    });

    const compSection = document.getElementById("sim-comparison-section");
    if (compSection) {
      const showComp = Permissions.hasPermission("view:fcfs_comparison", session.roleId);
      compSection.classList.toggle("hidden", !showComp);
      compSection.hidden = !showComp;
    }
  }

  /* ========================================================================
     Shared Builders
     ======================================================================== */

  function buildUpcomingFiveRow(ac, isReordered) {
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
    tdOp.textContent = ac.operation + " · " + ac.status;

    const tdEnd = document.createElement("td");
    tdEnd.className = "fuel-value";
    tdEnd.textContent = formatEndurance(ac);

    const tdCurr = document.createElement("td");
    tdCurr.textContent = ac.currentWaitingMinutes + " min";

    const tdAdd = document.createElement("td");
    tdAdd.textContent = "+" + ac.estimatedAdditionalWaitMinutes + " min";

    const tdUrg = document.createElement("td");
    tdUrg.appendChild(createUrgencyBadge(ac.urgency));

    tr.appendChild(tdRank);
    tr.appendChild(tdId);
    tr.appendChild(tdAirline);
    tr.appendChild(tdSize);
    tr.appendChild(tdOp);
    tr.appendChild(tdEnd);
    tr.appendChild(tdCurr);
    tr.appendChild(tdAdd);
    tr.appendChild(tdUrg);
    return tr;
  }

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
    tdOp.textContent = ac.operation + " · " + ac.status;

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
     ATC Operations Dashboard (Receives ATC-Sanitized Data Only)
     ======================================================================== */

  function renderAtcDashboard(atcData, reorderedMap) {
    const kpis = atcData.kpis;

    document.getElementById("atc-kpi-total").textContent = String(kpis.activeCount);
    document.getElementById("atc-kpi-landing").textContent = String(kpis.landingCount);
    document.getElementById("atc-kpi-takeoff").textContent = String(kpis.takeoffCount);
    document.getElementById("atc-kpi-critical").textContent = String(kpis.criticalCount);
    document.getElementById("atc-kpi-completed").textContent = String(kpis.completedCount);
    document.getElementById("atc-kpi-fuel-id").textContent = kpis.lowestEnduranceFlightId
      ? "Lowest: " + kpis.lowestEnduranceFlightId + " (" + kpis.lowestEnduranceMinutes + " min)"
      : "No active airborne arrivals";

    const runwayPill = document.getElementById("atc-runway-pill");
    if (runwayPill) {
      runwayPill.textContent = "RUNWAY: " + atcData.runwayStatus;
      runwayPill.className = "status-pill " + (atcData.runwayStatus === "OCCUPIED" ? "status-pill-amber" : "status-pill-green");
    }

    const sepNote = document.getElementById("atc-separation-note");
    if (sepNote) {
      sepNote.textContent = "SEP: " + atcData.separationMinutes + " MIN · SHOWING " +
        atcData.upcomingFive.length + " OF " + kpis.activeCount;
    }

    // Recommended Next Operation
    const nextCard = document.getElementById("atc-next-op-card");
    if (nextCard) {
      nextCard.innerHTML = "";
      const nextAc = atcData.nextOperation;
      if (!nextAc) {
        nextCard.textContent = "No aircraft currently waiting for runway access.";
      } else {
        const topDiv = document.createElement("div");
        topDiv.className = "next-op-top";
        const flightEl = document.createElement("span");
        flightEl.className = "next-op-flight";
        flightEl.textContent = nextAc.id + " · " + nextAc.operation + " (" + nextAc.status + ")";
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

    // Upcoming 5 Flights Table
    const upcomingBody = document.getElementById("atc-upcoming-body");
    if (upcomingBody) {
      upcomingBody.innerHTML = "";
      if (!atcData.upcomingFive.length) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 9;
        td.textContent = "No aircraft currently waiting for runway access.";
        tr.appendChild(td);
        upcomingBody.appendChild(tr);
      } else {
        atcData.upcomingFive.forEach(function (ac) {
          upcomingBody.appendChild(buildUpcomingFiveRow(ac, Boolean(reorderedMap[ac.id])));
        });
      }
    }

    // Compact Active Alerts
    const atcAlerts = document.getElementById("atc-active-alerts");
    if (atcAlerts) {
      atcAlerts.innerHTML = "";
      const urgentAlerts = atcData.operationalAlerts.filter(function (a) { return a.severity !== "info"; }).slice(0, 3);
      if (!urgentAlerts.length) {
        const li = document.createElement("li");
        li.className = "alert-item";
        li.textContent = "No active critical or warning operational alerts.";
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
     Operations Analytics (Receives Manager-Sanitized Aggregate Data Only)
     ======================================================================== */

  function renderManagerDashboard(mgrData) {
    const kpis = mgrData.kpis;
    const comparison = mgrData.comparison;
    const fcfs = comparison.fcfs;
    const smart = comparison.smartRunway;

    document.getElementById("mgr-kpi-total").textContent = kpis.activeCount + " / " + kpis.completedCount;
    document.getElementById("mgr-kpi-split").textContent =
      kpis.landingCount + " Landing · " + kpis.takeoffCount + " Takeoff (Active)";
    document.getElementById("mgr-kpi-avg-current").textContent = kpis.avgCurrentWaitMinutes + " min";
    document.getElementById("mgr-kpi-avg-add").textContent =
      "Active est. add.: +" + kpis.avgEstAddWaitMinutes + "m · Completed avg.: " + kpis.avgCompletedWaitMinutes + "m";
    document.getElementById("mgr-kpi-max-total").textContent = kpis.maxProjectedTotalWaitMinutes + " min";
    document.getElementById("mgr-kpi-avg-total").textContent =
      "Active avg. projected total: " + kpis.avgProjectedTotalWaitMinutes + " min";
    document.getElementById("mgr-kpi-utilization").textContent = kpis.simulatedUtilizationPct + "%";
    document.getElementById("mgr-kpi-availability").textContent =
      "Runway Availability: " + mgrData.runwayStatus;

    document.getElementById("mgr-dataset-pill").textContent = mgrData.datasetMeta.id.toUpperCase();

    const landingPct = kpis.activeCount ? Math.round((kpis.landingCount / kpis.activeCount) * 100) : 0;
    const takeoffPct = kpis.activeCount ? 100 - landingPct : 0;

    document.getElementById("mgr-bar-land-val").textContent = landingPct + "% (" + kpis.landingCount + ")";
    document.getElementById("mgr-bar-land-fill").style.width = landingPct + "%";
    document.getElementById("mgr-bar-takeoff-val").textContent = takeoffPct + "% (" + kpis.takeoffCount + ")";
    document.getElementById("mgr-bar-takeoff-fill").style.width = takeoffPct + "%";

    const sizeChart = document.getElementById("mgr-size-chart");
    if (sizeChart) {
      sizeChart.innerHTML = "";
      mgrData.sizeDistribution.forEach(function (entry) {
        const pct = kpis.activeCount ? Math.round((entry.count / kpis.activeCount) * 100) : 0;
        const fillCls = entry.size === "Large" ? "fill-amber" : entry.size === "Medium" ? "fill-sky" : "fill-green";

        const grp = document.createElement("div");
        grp.className = "metric-bar-group";
        const lbl = document.createElement("div");
        lbl.className = "metric-bar-label";
        lbl.innerHTML = "<span></span><strong></strong>";
        lbl.querySelector("span").textContent = entry.size + " (" + entry.occupancyMinutes + " min occupancy)";
        lbl.querySelector("strong").textContent = entry.count + " (" + pct + "%)";

        const track = document.createElement("div");
        track.className = "metric-bar-track";
        const fill = document.createElement("div");
        fill.className = "metric-bar-fill " + fillCls;
        fill.style.width = pct + "%";
        track.appendChild(fill);

        grp.appendChild(lbl);
        grp.appendChild(track);
        sizeChart.appendChild(grp);
      });
    }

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

    const urgPill = document.getElementById("mgr-urgency-summary");
    if (urgPill) {
      urgPill.textContent = mgrData.urgencyDistribution.critical + " CRITICAL · " +
        mgrData.urgencyDistribution.warning + " WARNING";
    }

    const waitChart = document.getElementById("mgr-wait-chart");
    if (waitChart) {
      waitChart.innerHTML = "";
      if (!mgrData.slotDelays.length) {
        waitChart.textContent = "All flights in this scenario have completed runway operations.";
        return;
      }

      const barsWrap = document.createElement("div");
      barsWrap.className = "chart-bars";
      const labelsWrap = document.createElement("div");
      labelsWrap.className = "chart-labels-row";
      const peak = Math.max(1, kpis.maxProjectedTotalWaitMinutes);

      mgrData.slotDelays.forEach(function (slot) {
        const col = document.createElement("div");
        col.className = "chart-bar-col";
        const val = document.createElement("span");
        val.className = "chart-bar-val";
        val.textContent = slot.projectedTotalWaitMinutes + "m";

        const rect = document.createElement("div");
        const barColor = slot.size === "Large" ? " bar-amber" : slot.size === "Small" ? " bar-green" : "";
        rect.className = "chart-bar-rect" + barColor;
        rect.style.height = Math.max(8, Math.round((slot.projectedTotalWaitMinutes / peak) * 100)) + "%";
        rect.title = "Slot #" + slot.rank + " (" + slot.size + " " + slot.operation + "): " +
          slot.currentWaitingMinutes + "m current + " + slot.estimatedAdditionalWaitMinutes + "m est. add.";

        col.appendChild(val);
        col.appendChild(rect);
        barsWrap.appendChild(col);

        const lbl = document.createElement("div");
        lbl.className = "chart-label-cell";
        lbl.textContent = "#" + slot.rank;
        labelsWrap.appendChild(lbl);
      });

      waitChart.appendChild(barsWrap);
      waitChart.appendChild(labelsWrap);
    }
  }

  /* ========================================================================
     Emergency Operations Watch (Receives Emergency-Sanitized Data Only)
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
      subEl.textContent = ac.airline + " · " + ac.status;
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

  function renderEmergencyDashboard(emoData) {
    const kpis = emoData.kpis;

    document.getElementById("emo-kpi-critical").textContent = String(kpis.criticalCount);
    document.getElementById("emo-kpi-warning").textContent = String(kpis.warningCount);
    document.getElementById("emo-kpi-alerts").textContent = String(kpis.activeUrgentAlertCount);

    if (kpis.mostUrgent) {
      document.getElementById("emo-kpi-lowest").textContent = formatMargin(kpis.mostUrgent.enduranceMarginMinutes);
      document.getElementById("emo-kpi-lowest-id").textContent =
        kpis.mostUrgent.id + " (" + kpis.mostUrgent.remainingEnduranceMinutes + "m rem)";
    } else {
      document.getElementById("emo-kpi-lowest").textContent = "-- min";
      document.getElementById("emo-kpi-lowest-id").textContent = "No active airborne arrivals";
    }

    populateEmergencyTable(
      document.getElementById("emo-critical-body"),
      emoData.criticalAircraft,
      "No critical landing aircraft currently active."
    );
    populateEmergencyTable(
      document.getElementById("emo-warning-body"),
      emoData.warningAircraft,
      "No warning landing aircraft currently active."
    );

    const endList = document.getElementById("emo-endurance-list");
    if (endList) {
      endList.innerHTML = "";
      if (!emoData.airborneEnduranceList.length) {
        endList.textContent = "No active airborne landing aircraft.";
      } else {
        emoData.airborneEnduranceList.forEach(function (ac) {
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
    }

    const recentList = document.getElementById("emo-recent-alerts");
    if (recentList) {
      recentList.innerHTML = "";
      const urgentOnly = emoData.emergencyAlerts.filter(function (a) { return a.severity !== "info"; });
      if (!urgentOnly.length) {
        const li = document.createElement("li");
        li.className = "alert-item";
        li.textContent = "No active critical or warning alerts.";
        recentList.appendChild(li);
      } else {
        urgentOnly.slice(0, 5).forEach(function (item) {
          recentList.appendChild(buildCompactAlertItem(item));
        });
      }
    }

    const completedSummary = document.getElementById("emo-completed-summary");
    if (completedSummary) {
      completedSummary.textContent = "Completed urgent landings: " + kpis.completedEmergencyCount;
    }
  }

  /* ========================================================================
     Full Runway Queue, Alerts, and Completed Operations Views
     ======================================================================== */

  function renderQueueTable(fullActiveQueue, reorderedMap) {
    const tbody = document.getElementById("queue-table-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (!fullActiveQueue.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 11;
      td.textContent = "No aircraft currently waiting for runway access.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    const term = AppState.queueSearch.trim().toLowerCase();
    let list = fullActiveQueue.filter(function (ac) {
      if (AppState.queueOpFilter !== "all" && ac.operation !== AppState.queueOpFilter) return false;
      if (AppState.queueUrgencyFilter !== "all" && ac.urgency.level !== AppState.queueUrgencyFilter) return false;
      if (term) {
        const matchId = ac.id.toLowerCase().indexOf(term) !== -1;
        const matchAirline = ac.airline.toLowerCase().indexOf(term) !== -1;
        if (!matchId && !matchAirline) return false;
      }
      return true;
    });

    if (AppState.queueSortBy === "currentWait") {
      list = list.slice().sort(function (a, b) { return b.currentWaitingMinutes - a.currentWaitingMinutes; });
    } else if (AppState.queueSortBy === "projectedWait") {
      list = list.slice().sort(function (a, b) { return b.projectedTotalWaitMinutes - a.projectedTotalWaitMinutes; });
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

  function renderAlertsTable(roleAlerts) {
    const { Alerts } = getModules();
    const tbody = document.getElementById("alerts-table-body");
    const countEl = document.getElementById("nav-alert-count");

    const allAlerts = roleAlerts || [];
    const filtered = AppState.alertFilter === "all"
      ? allAlerts
      : allAlerts.filter(function (a) { return a.severity === AppState.alertFilter; });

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
        refreshDashboard();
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

  function renderCompletedTable(completedFlights, roleId) {
    const tbody = document.getElementById("completed-table-body");
    const subtitle = document.getElementById("completed-subtitle");
    if (subtitle) {
      subtitle.textContent = roleId === "manager"
        ? "Aggregate-safe historical records of completed operations (individual endurance excluded)."
        : roleId === "emergency"
          ? "Completed landing operations that carried urgent or warning endurance status."
          : "Completed landings (LANDED) and departures (TAKEN_OFF) removed from active scheduling.";
    }
    if (!tbody) return;
    tbody.innerHTML = "";

    if (!completedFlights || !completedFlights.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 9;
      td.textContent = "No completed runway operations yet in this scenario.";
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    completedFlights.forEach(function (c) {
      const tr = document.createElement("tr");

      const tdId = document.createElement("td");
      tdId.className = "flight-id";
      tdId.textContent = c.id;

      const tdAirline = document.createElement("td");
      tdAirline.textContent = c.airline;

      const tdSize = document.createElement("td");
      tdSize.textContent = c.size;

      const tdOp = document.createElement("td");
      tdOp.textContent = c.operation;

      const tdStatus = document.createElement("td");
      const statusPill = document.createElement("span");
      statusPill.className = "urgency-badge urgency-normal";
      statusPill.textContent = c.status;
      tdStatus.appendChild(statusPill);

      const tdReq = document.createElement("td");
      tdReq.className = "alert-time";
      tdReq.textContent = c.requestTimestamp;

      const tdComp = document.createElement("td");
      tdComp.className = "alert-time";
      tdComp.textContent = c.completionTimestamp;

      const tdWait = document.createElement("td");
      tdWait.textContent = c.totalWaitingMinutes + " min";

      const tdOcc = document.createElement("td");
      tdOcc.textContent = c.occupancyMinutes + " min";

      tr.appendChild(tdId);
      tr.appendChild(tdAirline);
      tr.appendChild(tdSize);
      tr.appendChild(tdOp);
      tr.appendChild(tdStatus);
      tr.appendChild(tdReq);
      tr.appendChild(tdComp);
      tr.appendChild(tdWait);
      tr.appendChild(tdOcc);
      tbody.appendChild(tr);
    });
  }

  /* ========================================================================
     What-If Simulator Section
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
          const freshRes = Scheduler.generateRecommendedQueue(Aircraft.getActiveAircraftList(), {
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

  function renderSimulatorSection(roleData, rawScheduleResult) {
    const { Simulator, Aircraft, Permissions } = getModules();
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
    const completeNextBtn = document.getElementById("sim-complete-next-btn");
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

    if (completeNextBtn) {
      completeNextBtn.disabled = rawScheduleResult.queue.length === 0;
    }

    document.querySelectorAll(".sim-speed-btn").forEach(function (btn) {
      btn.classList.toggle("active", Number(btn.getAttribute("data-speed")) === speed);
    });

    if (runwayBtn) {
      runwayBtn.textContent = runwayOccupied ? "Set Runway Available" : "Set Runway Occupied";
    }

    // Scenario Mini Stats (using role-safe counts)
    const statsEl = document.getElementById("sim-scenario-stats");
    if (statsEl) {
      const activeCount = rawScheduleResult.queue.length;
      const completedCount = Aircraft.getCompletedAircraftList().length;
      statsEl.innerHTML = "";
      [
        { label: "Active Queue", value: String(activeCount) },
        { label: "Completed Ops", value: String(completedCount) },
        { label: "Total Scenario", value: String(activeCount + completedCount) }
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

    // FCFS vs SmartRunway Comparison — ONLY populated if role has view:fcfs_comparison
    if (Permissions.hasPermission("view:fcfs_comparison", roleData.roleId) && roleData.comparison) {
      const comparison = roleData.comparison;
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
    }

    renderTimelineInto("sim-event-log", 12);
  }

  /* ========================================================================
     Central Role-Isolated Render Pipeline
     ======================================================================== */

  function triggerKpiFlash() {
    document.querySelectorAll(".kpi-value").forEach(function (el) {
      el.classList.remove("stat-updated");
      void el.offsetWidth;
      el.classList.add("stat-updated");
    });
  }

  function renderRoleDashboard(roleId, animateStats) {
    const { Aircraft, Scheduler, Alerts, Permissions } = getModules();

    clearAllDynamicDomForIsolation(roleId);
    if (!roleId) return;

    const activeList = Aircraft.getActiveAircraftList();
    const completedList = Aircraft.getCompletedAircraftList();
    const runwayStatus = Aircraft.getRunwayStatus();
    const activeSlot = Aircraft.getActiveRunwaySlot();
    const runwayState = {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED",
      activeSlotFlightId: activeSlot.flightId,
      remainingSlotMinutes: activeSlot.remainingMinutes
    };

    const scheduleResult = Scheduler.generateRecommendedQueue(activeList, runwayState);
    const comparison = Permissions.hasPermission("view:fcfs_comparison", roleId)
      ? Scheduler.compareSchedules(activeList, runwayState)
      : null;

    const rawBundle = {
      scheduleResult: scheduleResult,
      completedAircraft: completedList,
      alerts: Alerts.getAlerts("all"),
      datasetMeta: Aircraft.getActiveDatasetMeta(),
      comparison: comparison
    };

    // Strict role-aware data projection BEFORE rendering
    const roleData = Permissions.filterDataForRole(rawBundle, roleId);
    if (!roleData) return;

    // Detect rank changes for smooth queue reorder animation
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
    document.getElementById("nav-completed-count").textContent = String(completedList.length);
    document.getElementById("topbar-runway-status").textContent = runwayStatus;

    const topDot = document.getElementById("topbar-runway-dot");
    if (topDot) {
      topDot.className = "status-dot " + (runwayStatus === "OCCUPIED" ? "status-dot-amber" : "status-dot-green");
    }

    if (Permissions.hasPermission("view:atc_dashboard", roleId)) {
      renderAtcDashboard(roleData, reorderedMap);
    }
    if (Permissions.hasPermission("view:manager_dashboard", roleId)) {
      renderManagerDashboard(roleData);
    }
    if (Permissions.hasPermission("view:emergency_dashboard", roleId)) {
      renderEmergencyDashboard(roleData);
    }
    if (Permissions.hasPermission("view:full_queue", roleId)) {
      renderQueueTable(roleData.fullActiveQueue, reorderedMap);
    }
    if (Permissions.hasPermission("view:operational_alerts", roleId)) {
      renderAlertsTable(roleData.operationalAlerts);
    } else if (Permissions.hasPermission("view:emergency_alerts", roleId)) {
      renderAlertsTable(roleData.emergencyAlerts);
    }
    if (
      Permissions.hasPermission("view:completed_ops", roleId) ||
      Permissions.hasPermission("view:completed_history", roleId) ||
      Permissions.hasPermission("view:completed_emergency", roleId)
    ) {
      renderCompletedTable(roleData.completedFlights, roleId);
    }
    if (Permissions.hasPermission("view:simulator", roleId)) {
      renderDatasetSelector();
      renderSimulatorSection(roleData, scheduleResult);
    }

    if (animateStats) {
      triggerKpiFlash();
    }
  }

  function refreshDashboard(animateStats) {
    const { Permissions } = getModules();
    renderRoleDashboard(Permissions.getCurrentRole(), animateStats);
  }

  /* ========================================================================
     Simulation Ticks & Manual Step Completion
     ======================================================================== */

  function handleSimulationTick(elapsedMinutes) {
    const { Aircraft, Scheduler, Alerts, Simulator } = getModules();
    const runwayStatus = Aircraft.getRunwayStatus();
    const activeSlot = Aircraft.getActiveRunwaySlot();

    const preSchedule = Scheduler.generateRecommendedQueue(Aircraft.getActiveAircraftList(), {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED",
      activeSlotFlightId: activeSlot.flightId,
      remainingSlotMinutes: activeSlot.remainingMinutes
    });

    const stepResult = Aircraft.advanceMinute(preSchedule.queue, "Sim " + Simulator.getFormattedClock());

    if (stepResult.completedFlight) {
      const cf = stepResult.completedFlight;
      const msg = cf.id + " (" + cf.airline + ") completed " + cf.status + " at " + cf.completionTimestamp + ".";
      recordActivity("safe", msg);
      Alerts.showToast("Operation Completed: " + cf.id, cf.status + " — removed from active queue.", "safe");
    }

    if (stepResult.startedFlight) {
      const sf = stepResult.startedFlight;
      recordActivity("info", sf.id + " entered RWY 27L (" + sf.status + ", " + sf.occupancyMinutes + " min slot).");
    }

    const postSlot = Aircraft.getActiveRunwaySlot();
    const postRunway = Aircraft.getRunwayStatus();
    const postSchedule = Scheduler.generateRecommendedQueue(stepResult.activeAircraft, {
      status: postRunway,
      isOccupied: postRunway === "OCCUPIED",
      activeSlotFlightId: postSlot.flightId,
      remainingSlotMinutes: postSlot.remainingMinutes
    });

    const newlyTriggered = Alerts.syncFromTick(postSchedule.alerts, elapsedMinutes);
    newlyTriggered.forEach(function (alertItem) {
      Alerts.showToast(alertItem.title, alertItem.reason, alertItem.severity);
      recordActivity(alertItem.severity, alertItem.title);
    });

    if (stepResult.activeAircraft.length === 0) {
      Simulator.pause();
      recordActivity("safe", "All flights in scenario have completed runway operations.");
      Alerts.showToast("Scenario Complete", "All aircraft have landed or taken off.", "safe");
    }

    refreshDashboard(true);
  }

  function completeNextActiveFlight() {
    const { Aircraft, Scheduler, Alerts, Simulator } = getModules();
    const runwayStatus = Aircraft.getRunwayStatus();
    const activeSlot = Aircraft.getActiveRunwaySlot();
    const schedule = Scheduler.generateRecommendedQueue(Aircraft.getActiveAircraftList(), {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED",
      activeSlotFlightId: activeSlot.flightId,
      remainingSlotMinutes: activeSlot.remainingMinutes
    });

    const nextAc = schedule.queue[0];
    if (!nextAc) {
      Alerts.showToast("Queue Empty", "No active aircraft waiting for runway access.", "warning");
      return null;
    }

    const completed = Aircraft.completeFlight(
      nextAc.id,
      "Sim " + Simulator.getFormattedClock(),
      nextAc.urgency.level
    );

    if (completed) {
      const msg = completed.id + " (" + completed.airline + ") completed " + completed.status + ".";
      recordActivity("safe", msg);
      Alerts.showToast("Operation Completed: " + completed.id, completed.status + " — moved to completed history.", "safe");

      const updatedSchedule = Scheduler.generateRecommendedQueue(Aircraft.getActiveAircraftList(), {
        status: Aircraft.getRunwayStatus(),
        isOccupied: Aircraft.getRunwayStatus() === "OCCUPIED"
      });
      Alerts.seedFromSchedule(updatedSchedule.alerts);
      refreshDashboard(true);
    }

    return completed;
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
    const activeSlot = Aircraft.getActiveRunwaySlot();
    const initSchedule = Scheduler.generateRecommendedQueue(Aircraft.getActiveAircraftList(), {
      status: runwayStatus,
      isOccupied: runwayStatus === "OCCUPIED",
      activeSlotFlightId: activeSlot.flightId,
      remainingSlotMinutes: activeSlot.remainingMinutes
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
    clearAllDynamicDomForIsolation(null);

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

        AppState.previousRanks = {};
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
        AppState.activityLog = [];
        AppState.previousRanks = {};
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
        refreshDashboard();
      });
    }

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

    const simCompleteNextBtn = document.getElementById("sim-complete-next-btn");
    if (simCompleteNextBtn) {
      simCompleteNextBtn.addEventListener("click", completeNextActiveFlight);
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
        const resetRes = Scheduler.generateRecommendedQueue(Aircraft.getActiveAircraftList(), {
          status: Aircraft.getRunwayStatus(),
          isOccupied: false
        });
        Alerts.seedFromSchedule(resetRes.alerts);
        recordActivity("warning", "Simulation clock zeroed, completed flights cleared, and baseline restored.");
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
