(function (global) {
  "use strict";

  const alertsLog = [];

  function formatUtcTime(date) {
    const d = date || new Date();
    return d.toISOString().slice(11, 19) + " UTC";
  }

  const AlertsModule = {
    addAlert: function (severity, title, message) {
      alertsLog.unshift({
        id: "alt-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
        severity: severity || "info",
        title: title,
        message: message,
        timestamp: formatUtcTime()
      });

      if (alertsLog.length > 30) {
        alertsLog.pop();
      }
    },

    getAlerts: function (severityFilter) {
      if (!severityFilter || severityFilter === "all") {
        return alertsLog.slice();
      }
      return alertsLog.filter(function (item) {
        return item.severity === severityFilter;
      });
    },

    seedFromAircraft: function (aircraftList) {
      alertsLog.length = 0;

      aircraftList.forEach(function (ac) {
        if (ac.operation === "Landing" && typeof ac.fuelMinutes === "number") {
          if (ac.fuelMinutes <= 20) {
            AlertsModule.addAlert(
              "critical",
              "Critical Fuel Endurance: " + ac.id,
              ac.airline + " " + ac.model + " airborne with " + ac.fuelMinutes + " min remaining."
            );
          } else if (ac.fuelMinutes <= 40) {
            AlertsModule.addAlert(
              "warning",
              "Elevated Fuel Watch: " + ac.id,
              ac.airline + " " + ac.model + " inbound with " + ac.fuelMinutes + " min remaining."
            );
          }
        }
      });

      AlertsModule.addAlert(
        "info",
        "Runway Console Initialized",
        "RWY 27L baseline monitoring active across all authority roles."
      );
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
