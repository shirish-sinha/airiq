(function (global) {
  "use strict";

  const alertsLog = [];
  const acknowledgedKeys = {};

  function formatUtcTime(date) {
    const d = date || new Date();
    return d.toISOString().slice(11, 19) + " UTC";
  }

  function alertKey(severity, flightId) {
    return (severity || "info") + "::" + (flightId || "SYSTEM");
  }

  const AlertsModule = {
    resetAll: function () {
      alertsLog.length = 0;
      Object.keys(acknowledgedKeys).forEach(function (k) {
        delete acknowledgedKeys[k];
      });
    },

    addAlert: function (entry) {
      const severity = entry.severity || "info";
      const flightId = entry.flightId || "SYSTEM";
      const key = alertKey(severity, flightId);

      alertsLog.unshift({
        id: "alt-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
        key: key,
        severity: severity,
        flightId: flightId,
        title: entry.title,
        reason: entry.reason || entry.message || "",
        remainingEnduranceMinutes: typeof entry.remainingEnduranceMinutes === "number"
          ? entry.remainingEnduranceMinutes
          : null,
        estimatedAdditionalWaitMinutes: typeof entry.estimatedAdditionalWaitMinutes === "number"
          ? entry.estimatedAdditionalWaitMinutes
          : null,
        enduranceMarginMinutes: typeof entry.enduranceMarginMinutes === "number"
          ? entry.enduranceMarginMinutes
          : null,
        timestamp: formatUtcTime(),
        acknowledged: Boolean(acknowledgedKeys[key])
      });

      if (alertsLog.length > 40) {
        alertsLog.pop();
      }
    },

    /**
     * Seeds baseline alerts from initial scheduled queue output.
     */
    seedFromSchedule: function (generatedAlerts) {
      alertsLog.length = 0;
      (generatedAlerts || []).forEach(function (item) {
        AlertsModule.addAlert(item);
      });

      AlertsModule.addAlert({
        severity: "info",
        flightId: "RWY-27L",
        title: "Simulation Baseline Active",
        reason: "Monitoring configured airborne reserve and separation constraints."
      });
    },

    /**
     * Updates alert log during simulation ticks, adding newly crossed threshold alerts.
     */
    syncFromTick: function (generatedAlerts, elapsedMinutes) {
      const newlyTriggered = [];
      const existingActiveKeys = {};

      alertsLog.forEach(function (a) {
        existingActiveKeys[a.key] = true;
      });

      (generatedAlerts || []).forEach(function (item) {
        const key = alertKey(item.severity, item.flightId);
        if (!existingActiveKeys[key]) {
          AlertsModule.addAlert({
            severity: item.severity,
            flightId: item.flightId,
            title: item.title + " (Sim +" + elapsedMinutes + "m)",
            reason: item.reason,
            remainingEnduranceMinutes: item.remainingEnduranceMinutes,
            estimatedAdditionalWaitMinutes: item.estimatedAdditionalWaitMinutes,
            enduranceMarginMinutes: item.enduranceMarginMinutes
          });
          newlyTriggered.push(alertsLog[0]);
        }
      });

      return newlyTriggered;
    },

    toggleAcknowledge: function (alertId) {
      const match = alertsLog.find(function (a) { return a.id === alertId; });
      if (!match) return null;
      match.acknowledged = !match.acknowledged;
      acknowledgedKeys[match.key] = match.acknowledged;
      return match.acknowledged;
    },

    getAlerts: function (severityFilter) {
      if (!severityFilter || severityFilter === "all") {
        return alertsLog.slice();
      }
      return alertsLog.filter(function (item) {
        return item.severity === severityFilter;
      });
    },

    showToast: function (title, message, tone) {
      const container = document.getElementById("toast-container");
      if (!container) return;

      const toast = document.createElement("div");
      const toneClass = tone ? " toast-" + tone : "";
      toast.className = "toast" + toneClass;
      toast.setAttribute("role", "status");

      const titleEl = document.createElement("div");
      titleEl.className = "toast-title";
      titleEl.textContent = title;

      const bodyEl = document.createElement("div");
      bodyEl.className = "toast-body";
      bodyEl.textContent = message;

      toast.appendChild(titleEl);
      toast.appendChild(bodyEl);
      container.appendChild(toast);

      global.setTimeout(function () {
        toast.remove();
      }, 3600);
    }
  };

  global.SmartRunway = global.SmartRunway || {};
  global.SmartRunway.Alerts = AlertsModule;
})(window);
