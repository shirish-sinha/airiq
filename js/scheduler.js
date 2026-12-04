(function (global) {
  "use strict";

  /**
   * SmartRunway Rule-Based Simulation Scheduling Engine
   * --------------------------------------------------
   * NOTE: This is an illustrative hackathon simulation, not a certified
   * air traffic control system. Outputs are simulated recommendations only.
   */

  const DEFAULT_CONFIG = {
    fuelThresholds: {
      criticalMaxMinutes: 20,
      warningMaxMinutes: 40
    },
    separationMinutes: 2,
    occupiedRunwayDelayMinutes: 3,
    fairnessThresholdMinutes: 15
  };

  function resolveConfig(customConfig) {
    if (!customConfig) return DEFAULT_CONFIG;
    return {
      fuelThresholds: Object.assign({}, DEFAULT_CONFIG.fuelThresholds, customConfig.fuelThresholds || {}),
      separationMinutes: typeof customConfig.separationMinutes === "number"
        ? customConfig.separationMinutes
        : DEFAULT_CONFIG.separationMinutes,
      occupiedRunwayDelayMinutes: typeof customConfig.occupiedRunwayDelayMinutes === "number"
        ? customConfig.occupiedRunwayDelayMinutes
        : DEFAULT_CONFIG.occupiedRunwayDelayMinutes,
      fairnessThresholdMinutes: typeof customConfig.fairnessThresholdMinutes === "number"
        ? customConfig.fairnessThresholdMinutes
        : DEFAULT_CONFIG.fairnessThresholdMinutes
    };
  }

  /**
   * 1. Assess aircraft urgency using configurable fuel thresholds.
   * Takeoff aircraft are never assigned an artificial airborne fuel urgency score.
   */
  function assessAircraftUrgency(aircraft, customConfig) {
    const cfg = resolveConfig(customConfig);

    if (aircraft.operation === "Landing" && typeof aircraft.fuelMinutes === "number") {
      if (aircraft.fuelMinutes <= cfg.fuelThresholds.criticalMaxMinutes) {
        return {
          level: "critical",
          label: "CRITICAL",
          color: "red",
          tierWeight: 3
        };
      }
      if (aircraft.fuelMinutes <= cfg.fuelThresholds.warningMaxMinutes) {
        return {
          level: "warning",
          label: "WARNING",
          color: "amber",
          tierWeight: 2
        };
      }
      return {
        level: "normal",
        label: "NORMAL",
        color: "green",
        tierWeight: 1
      };
    }

    // Takeoff aircraft: ground operation, no airborne fuel urgency
    return {
      level: "normal",
      label: "NORMAL",
      color: "green",
      tierWeight: 0
    };
  }

  /**
   * 2. Calculate current waiting time (in minutes).
   */
  function calculateWaitingTime(aircraft) {
    if (typeof aircraft.waitingMinutes === "number" && aircraft.waitingMinutes >= 0) {
      return aircraft.waitingMinutes;
    }
    return 0;
  }

  /**
   * 3. Check simulation constraints (runway availability, occupancy, separation).
   */
  function checkSimulationConstraints(aircraft, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const isOccupied = Boolean(runwayState && runwayState.isOccupied);
    const occupancyMinutes = typeof aircraft.occupancyMinutes === "number" && aircraft.occupancyMinutes > 0
      ? aircraft.occupancyMinutes
      : 3;

    return {
      eligible: true,
      runwayAvailable: !isOccupied,
      occupancyMinutes: occupancyMinutes,
      separationMinutes: cfg.separationMinutes,
      constraintNote: isOccupied
        ? "Runway currently occupied (+" + cfg.occupiedRunwayDelayMinutes + " min initial delay)"
        : "Runway available · " + occupancyMinutes + " min occupancy + " + cfg.separationMinutes + " min separation"
    };
  }

  function buildRecommendationReason(aircraft, urgency, waitMinutes, cfg) {
    if (aircraft.operation === "Landing") {
      if (urgency.level === "critical") {
        return "Simulated advisory: Critical fuel endurance (" + aircraft.fuelMinutes + " min remaining) prioritized first.";
      }
      if (urgency.level === "warning") {
        return "Simulated advisory: Warning fuel margin (" + aircraft.fuelMinutes + " min) with " + waitMinutes + " min waited.";
      }
      if (waitMinutes >= cfg.fairnessThresholdMinutes) {
        return "Simulated advisory: Normal fuel (" + aircraft.fuelMinutes + " min), elevated by " + waitMinutes + " min wait fairness.";
      }
      return "Simulated advisory: Normal landing endurance (" + aircraft.fuelMinutes + " min remaining).";
    }

    if (waitMinutes >= cfg.fairnessThresholdMinutes) {
      return "Simulated advisory: Takeoff departure prioritized by wait-time fairness (" + waitMinutes + " min waited).";
    }
    return "Simulated advisory: Ground departure queued with " + waitMinutes + " min waited.";
  }

  function computePriorityKey(item, cfg) {
    const isLanding = item.operation === "Landing";
    const wait = item.waitingMinutes;
    const fairnessBoost = wait >= cfg.fairnessThresholdMinutes ? 1 : 0;

    // Tier 4: Critical Landing
    if (isLanding && item.urgency.level === "critical") {
      return { group: 4, primaryMetric: -item.fuelMinutes, waitMetric: wait };
    }
    // Tier 3: Warning Landing
    if (isLanding && item.urgency.level === "warning") {
      return { group: 3, primaryMetric: -item.fuelMinutes, waitMetric: wait };
    }
    // Tier 2: High-wait fairness (Takeoff or Normal Landing waiting >= threshold)
    if (fairnessBoost === 1) {
      return {
        group: 2,
        primaryMetric: wait,
        waitMetric: isLanding ? -item.fuelMinutes : wait
      };
    }
    // Tier 1: Normal Landing ordered by fuel endurance
    if (isLanding) {
      return { group: 1, primaryMetric: -item.fuelMinutes, waitMetric: wait };
    }
    // Tier 0: Standard Takeoff ordered by waiting time
    return { group: 0, primaryMetric: wait, waitMetric: wait };
  }

  /**
   * 4. Rank eligible aircraft transparently.
   * Handles identical endurance ties deterministically via waiting time,
   * occupancy duration, request timestamp, and flight ID.
   */
  function rankEligibleAircraft(aircraftList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);

    const enriched = aircraftList.map(function (ac) {
      const urgency = assessAircraftUrgency(ac, cfg);
      const waitMinutes = calculateWaitingTime(ac);
      const constraints = checkSimulationConstraints(ac, runwayState, cfg);
      const reason = buildRecommendationReason(ac, urgency, waitMinutes, cfg);

      return Object.assign({}, ac, {
        urgency: urgency,
        waitingMinutes: waitMinutes,
        constraints: constraints,
        recommendationReason: reason
      });
    });

    enriched.sort(function (a, b) {
      const keyA = computePriorityKey(a, cfg);
      const keyB = computePriorityKey(b, cfg);

      if (keyB.group !== keyA.group) {
        return keyB.group - keyA.group;
      }
      if (keyB.primaryMetric !== keyA.primaryMetric) {
        return keyB.primaryMetric - keyA.primaryMetric;
      }
      if (keyB.waitMetric !== keyA.waitMetric) {
        return keyB.waitMetric - keyA.waitMetric;
      }
      if (a.constraints.occupancyMinutes !== b.constraints.occupancyMinutes) {
        return a.constraints.occupancyMinutes - b.constraints.occupancyMinutes;
      }
      if (a.requestTimestamp && b.requestTimestamp && a.requestTimestamp !== b.requestTimestamp) {
        return a.requestTimestamp.localeCompare(b.requestTimestamp);
      }
      return String(a.id).localeCompare(String(b.id));
    });

    return enriched;
  }

  /**
   * 5. Calculate estimated waiting times respecting runway occupancy and separation.
   */
  function calculateEstimatedWaitingTimes(rankedList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const isOccupied = Boolean(runwayState && runwayState.isOccupied);
    let cumulativeDelay = isOccupied ? cfg.occupiedRunwayDelayMinutes : 0;

    return rankedList.map(function (ac, index) {
      const estimatedWaitMinutes = cumulativeDelay;
      cumulativeDelay += ac.constraints.occupancyMinutes + cfg.separationMinutes;

      return Object.assign({}, ac, {
        recommendedRank: index + 1,
        estimatedWaitMinutes: estimatedWaitMinutes
      });
    });
  }

  /**
   * 6. Generate the complete recommended simulation queue.
   */
  function generateRecommendedQueue(aircraftList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const safeList = Array.isArray(aircraftList) ? aircraftList : [];
    const safeRunway = runwayState || { status: "AVAILABLE", isOccupied: false };

    const ranked = rankEligibleAircraft(safeList, safeRunway, cfg);
    const scheduled = calculateEstimatedWaitingTimes(ranked, safeRunway, cfg);

    return {
      isSimulatedRecommendation: true,
      disclaimer: "Simulated Recommendation Only — Not a real-world ATC clearance",
      config: cfg,
      runwayState: safeRunway,
      queue: scheduled
    };
  }

  /**
   * 7. First Come, First Served (FCFS) baseline for simulated comparison.
   */
  function generateFcfsQueue(aircraftList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const safeList = Array.isArray(aircraftList) ? aircraftList : [];
    const safeRunway = runwayState || { status: "AVAILABLE", isOccupied: false };

    const enriched = safeList.map(function (ac) {
      const urgency = assessAircraftUrgency(ac, cfg);
      const waitMinutes = calculateWaitingTime(ac);
      const constraints = checkSimulationConstraints(ac, safeRunway, cfg);
      return Object.assign({}, ac, {
        urgency: urgency,
        waitingMinutes: waitMinutes,
        constraints: constraints
      });
    });

    enriched.sort(function (a, b) {
      if (a.requestTimestamp && b.requestTimestamp && a.requestTimestamp !== b.requestTimestamp) {
        return a.requestTimestamp.localeCompare(b.requestTimestamp);
      }
      return String(a.id).localeCompare(String(b.id));
    });

    return calculateEstimatedWaitingTimes(enriched, safeRunway, cfg);
  }

  function summarizeScheduleMetrics(scheduledQueue, cfg) {
    const count = scheduledQueue.length;
    if (!count) {
      return {
        avgWaitMinutes: 0,
        maxWaitMinutes: 0,
        totalProjectedDelayMinutes: 0,
        thresholdViolations: 0
      };
    }

    let totalEstWait = 0;
    let maxEstWait = 0;
    let violations = 0;

    scheduledQueue.forEach(function (ac) {
      totalEstWait += ac.estimatedWaitMinutes;
      if (ac.estimatedWaitMinutes > maxEstWait) {
        maxEstWait = ac.estimatedWaitMinutes;
      }
      if (ac.operation === "Landing" && typeof ac.fuelMinutes === "number") {
        const projectedRemainingFuel = ac.fuelMinutes - ac.estimatedWaitMinutes;
        const exhaustedFuel = projectedRemainingFuel <= 0;
        const delayedIntoCritical =
          ac.fuelMinutes > cfg.fuelThresholds.criticalMaxMinutes &&
          projectedRemainingFuel <= cfg.fuelThresholds.criticalMaxMinutes;
        if (exhaustedFuel || delayedIntoCritical) {
          violations += 1;
        }
      }
    });

    return {
      avgWaitMinutes: Math.round(totalEstWait / count),
      maxWaitMinutes: maxEstWait,
      totalProjectedDelayMinutes: totalEstWait,
      thresholdViolations: violations
    };
  }

  /**
   * 8. Compare FCFS vs. SmartRunway priority-based scheduling.
   */
  function compareSchedules(aircraftList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const fcfsQueue = generateFcfsQueue(aircraftList, runwayState, cfg);
    const smartResult = generateRecommendedQueue(aircraftList, runwayState, cfg);

    return {
      isSimulatedComparison: true,
      disclaimer: "Simulated comparison only — illustrative outcomes, not real airport performance.",
      fcfs: summarizeScheduleMetrics(fcfsQueue, cfg),
      smartRunway: summarizeScheduleMetrics(smartResult.queue, cfg)
    };
  }

  const SchedulerModule = {
    getDefaultConfig: function () {
      return resolveConfig();
    },
    assessAircraftUrgency: assessAircraftUrgency,
    calculateWaitingTime: calculateWaitingTime,
    checkSimulationConstraints: checkSimulationConstraints,
    rankEligibleAircraft: rankEligibleAircraft,
    calculateEstimatedWaitingTimes: calculateEstimatedWaitingTimes,
    generateRecommendedQueue: generateRecommendedQueue,
    generateFcfsQueue: generateFcfsQueue,
    compareSchedules: compareSchedules,

    // Backward-compatible helper alias
    classifyUrgency: function (aircraft) {
      return assessAircraftUrgency(aircraft);
    },
    getBaselineQueue: function (aircraftList, runwayState) {
      return generateRecommendedQueue(aircraftList, runwayState).queue;
    }
  };

  global.SmartRunway = global.SmartRunway || {};
  global.SmartRunway.Scheduler = SchedulerModule;
})(window);
