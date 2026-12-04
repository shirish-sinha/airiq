(function (global) {
  "use strict";

  let status = "standby"; // "standby" | "running" | "paused"
  let speed = 1; // 1 | 2 | 5
  let elapsedMinutes = 0;
  let timerId = null;
  let tickCallback = null;

  function clearTimer() {
    if (timerId !== null) {
      global.clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    clearTimer();
    const intervalMs = Math.max(250, Math.round(2000 / speed));
    timerId = global.setInterval(function () {
      elapsedMinutes += 1;
      if (typeof tickCallback === "function") {
        tickCallback(elapsedMinutes);
      }
    }, intervalMs);
  }

  const SimulatorModule = {
    getStatus: function () {
      return status;
    },

    isRunning: function () {
      return status === "running";
    },

    getSpeed: function () {
      return speed;
    },

    getElapsedMinutes: function () {
      return elapsedMinutes;
    },

    getFormattedClock: function () {
      const hrs = String(Math.floor(elapsedMinutes / 60)).padStart(2, "0");
      const mins = String(elapsedMinutes % 60).padStart(2, "0");
      return "+" + hrs + ":" + mins;
    },

    start: function (onTick) {
      if (onTick) tickCallback = onTick;
      status = "running";
      startTimer();
      return status;
    },

    pause: function () {
      clearTimer();
      if (status === "running") {
        status = "paused";
      }
      return status;
    },

    resume: function (onTick) {
      if (onTick) tickCallback = onTick;
      status = "running";
      startTimer();
      return status;
    },

    setSpeed: function (newSpeed) {
      const parsed = Number(newSpeed);
      if (parsed === 1 || parsed === 2 || parsed === 5) {
        speed = parsed;
        if (status === "running") {
          startTimer();
        }
      }
      return speed;
    },

    reset: function () {
      clearTimer();
      status = "standby";
      elapsedMinutes = 0;
      return status;
    },

    stop: function () {
      clearTimer();
      status = "standby";
      return status;
    }
  };

  global.SmartRunway = global.SmartRunway || {};
  global.SmartRunway.Simulator = SimulatorModule;
})(window);
