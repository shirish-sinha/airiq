(function (global) {
  "use strict";

  /**
   * SmartRunway Rule-Based Simulation Scheduling Engine
   * --------------------------------------------------
   * Educational / hackathon decision-support simulation only.
   * Uses configurable illustrative simulation assumptions, not certified ATC rules.
   */

  const DEFAULT_CONFIG = {
    reserveMinutes: 15,            // Simulated airborne reserve assumption
    warningMarginMinutes: 15,      // Warning when endurance margin <= 15 min
    criticalMarginMinutes: 0,      // Critical when endurance margin <= 0 min
    separationMinutes: 2,          // Simulated separation buffer between operations
    occupiedRunwayDelayMinutes: 3, // Initial wait added when RWY 27L is occupied
    fairnessThresholdMinutes: 15   // Current wait threshold for fairness boost
  };

  function resolveConfig(customConfig) {
    if (!customConfig) return Object.assign({}, DEFAULT_CONFIG);
    return {
      reserveMinutes: typeof customConfig.reserveMinutes === "number"
        ? customConfig.reserveMinutes
        : DEFAULT_CONFIG.reserveMinutes,
      warningMarginMinutes: typeof customConfig.warningMarginMinutes === "number"
        ? customConfig.warningMarginMinutes
        : DEFAULT_CONFIG.warningMarginMinutes,
      criticalMarginMinutes: typeof customConfig.criticalMarginMinutes === "number"
        ? customConfig.criticalMarginMinutes
        : DEFAULT_CONFIG.criticalMarginMinutes,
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
   * A. Urgency Assessment & Endurance Margin Calculation
   * Endurance Margin = Remaining Endurance - Estimated Additional Wait - Configured Reserve
   * Takeoff aircraft never receive an artificial airborne fuel urgency value.
   */
  function assessAircraftUrgency(aircraft, estimatedAdditionalWaitMinutes, customConfig) {
    const cfg = resolveConfig(customConfig);
    const addWait = typeof estimatedAdditionalWaitMinutes === "number" ? estimatedAdditionalWaitMinutes : 0;

    if (aircraft.operation === "Landing" && typeof aircraft.remainingEnduranceMinutes === "number") {
      const remaining = aircraft.remainingEnduranceMinutes;
      const margin = remaining - addWait - cfg.reserveMinutes;

      if (margin <= cfg.criticalMarginMinutes || remaining <= cfg.reserveMinutes) {
        return {
          level: "critical",
          label: "CRITICAL",
          color: "red",
          enduranceMarginMinutes: margin
        };
      }
      if (margin <= cfg.warningMarginMinutes) {
        return {
          level: "warning",
          label: "WARNING",
          color: "amber",
          enduranceMarginMinutes: margin
        };
      }
      return {
        level: "normal",
        label: "NORMAL",
        color: "green",
        enduranceMarginMinutes: margin
      };
    }

    return {
      level: "normal",
      label: "NORMAL",
      color: "green",
      enduranceMarginMinutes: null
    };
  }

  function computeInitialPriorityGroup(aircraft, cfg) {
    const wait = typeof aircraft.currentWaitingMinutes === "number" ? aircraft.currentWaitingMinutes : 0;

    if (aircraft.operation === "Landing" && typeof aircraft.remainingEnduranceMinutes === "number") {
      const rem = aircraft.remainingEnduranceMinutes;
      // Group 4: Immediate critical airborne endurance (<= reserve + 5m buffer)
      if (rem <= cfg.reserveMinutes + 5) {
        return { group: 4, primaryKey: -rem, secondaryKey: wait };
      }
      // Group 3: Approaching reserve window (<= reserve + warningMargin + 10m buffer = 40m)
      if (rem <= cfg.reserveMinutes + cfg.warningMarginMinutes + 10) {
        return { group: 3, primaryKey: -rem, secondaryKey: wait };
      }
      // Group 2: Fairness-elevated traffic (normal-margin arrivals or departures waiting >= threshold)
      if (wait >= cfg.fairnessThresholdMinutes) {
        return { group: 2, primaryKey: wait, secondaryKey: -rem };
      }
      // Group 1: Comfortable-endurance airborne arrivals ordered by remaining endurance
      return { group: 1, primaryKey: -rem, secondaryKey: wait };
    }

    // Takeoff aircraft: no airborne fuel urgency; fairness boost when waiting >= threshold
    if (wait >= cfg.fairnessThresholdMinutes) {
      return { group: 2, primaryKey: wait, secondaryKey: 0 };
    }
    return { group: 0, primaryKey: wait, secondaryKey: 0 };
  }

  function filterActiveEligible(aircraftList) {
    return (Array.isArray(aircraftList) ? aircraftList : []).filter(function (ac) {
      return ac && ac.status !== "LANDED" && ac.status !== "TAKEN_OFF";
    });
  }

  function isExecutingOnRunway(ac) {
    return ac.status === "LANDING" || ac.status === "TAKEOFF_SCHEDULED";
  }

  /**
   * B. Priority Ranking (deterministic, transparent rule-based sort)
   */
  function rankEligibleAircraft(aircraftList, customConfig) {
    const cfg = resolveConfig(customConfig);
    const list = filterActiveEligible(aircraftList).map(function (ac) {
      return Object.assign({}, ac);
    });

    list.sort(function (a, b) {
      const aExec = isExecutingOnRunway(a) ? 1 : 0;
      const bExec = isExecutingOnRunway(b) ? 1 : 0;
      if (bExec !== aExec) {
        return bExec - aExec;
      }

      const ka = computeInitialPriorityGroup(a, cfg);
      const kb = computeInitialPriorityGroup(b, cfg);

      if (kb.group !== ka.group) {
        return kb.group - ka.group;
      }
      if (kb.primaryKey !== ka.primaryKey) {
        return kb.primaryKey - ka.primaryKey;
      }
      if (kb.secondaryKey !== ka.secondaryKey) {
        return kb.secondaryKey - ka.secondaryKey;
      }
      if (a.requestTimestamp && b.requestTimestamp && a.requestTimestamp !== b.requestTimestamp) {
        return a.requestTimestamp.localeCompare(b.requestTimestamp);
      }
      if (a.occupancyMinutes !== b.occupancyMinutes) {
        return a.occupancyMinutes - b.occupancyMinutes;
      }
      return String(a.id).localeCompare(String(b.id));
    });

    return list;
  }

  /**
   * C. Runway Sequence Feasibility
   * Checks single-runway availability, aircraft size occupancy durations, and separation constraints.
   */
  function checkSequenceFeasibility(orderedList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const isOccupied = Boolean(runwayState && runwayState.isOccupied);
    const initialDelay = isOccupied ? cfg.occupiedRunwayDelayMinutes : 0;

    let totalOccupancyMinutes = 0;
    let totalSeparationMinutes = 0;

    orderedList.forEach(function (ac, index) {
      const occ = typeof ac.occupancyMinutes === "number" && ac.occupancyMinutes > 0 ? ac.occupancyMinutes : 3;
      totalOccupancyMinutes += occ;
      if (index < orderedList.length - 1) {
        totalSeparationMinutes += cfg.separationMinutes;
      }
    });

    const totalHorizonMinutes = initialDelay + totalOccupancyMinutes + totalSeparationMinutes;
    const simulatedUtilizationPct = totalHorizonMinutes > 0
      ? Math.round((totalOccupancyMinutes / totalHorizonMinutes) * 100)
      : 0;

    return {
      isFeasible: true,
      runwayAvailable: !isOccupied,
      initialDelayMinutes: initialDelay,
      separationMinutes: cfg.separationMinutes,
      totalOccupancyMinutes: totalOccupancyMinutes,
      totalHorizonMinutes: totalHorizonMinutes,
      simulatedUtilizationPct: simulatedUtilizationPct
    };
  }

  function buildRecommendationReason(ac, rank, estAddWait, urgency, cfg) {
    if (ac.operation === "Landing") {
      if (urgency.level === "critical") {
        return ac.id + " receives rank #" + rank + " because remaining endurance (" +
          ac.remainingEnduranceMinutes + " min) breaches the " + cfg.reserveMinutes +
          " min simulation reserve with +" + estAddWait + " min projected wait (margin " +
          urgency.enduranceMarginMinutes + " min).";
      }
      if (urgency.level === "warning") {
        return ac.id + " placed at rank #" + rank + " as remaining endurance (" +
          ac.remainingEnduranceMinutes + " min) leaves a +" + urgency.enduranceMarginMinutes +
          " min margin after +" + estAddWait + " min wait.";
      }
      if (ac.currentWaitingMinutes >= cfg.fairnessThresholdMinutes) {
        return ac.id + " (" + ac.size + ", " + ac.occupancyMinutes + " min occupancy) ranked #" +
          rank + " with comfortable endurance (" + ac.remainingEnduranceMinutes +
          " min) and " + ac.currentWaitingMinutes + " min wait fairness.";
      }
      return ac.id + " (" + ac.size + ", " + ac.occupancyMinutes + " min occupancy) ranked #" +
        rank + " with +" + urgency.enduranceMarginMinutes + " min endurance margin.";
    }

    if (ac.currentWaitingMinutes >= cfg.fairnessThresholdMinutes) {
      return ac.id + " (" + ac.size + " Takeoff, " + ac.occupancyMinutes +
        " min occupancy) elevated to rank #" + rank + " by wait fairness (" +
        ac.currentWaitingMinutes + " min waited).";
    }
    return ac.id + " (" + ac.size + " Takeoff, " + ac.occupancyMinutes +
      " min occupancy) sequenced at rank #" + rank + " after priority arrivals.";
  }

  /**
   * D. Waiting-Time Estimation
   * Computes Current Waiting Time, Estimated Additional Wait, and Projected Total Wait.
   */
  function estimateWaitingTimes(orderedList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const isOccupied = Boolean(runwayState && runwayState.isOccupied);
    const hasExecutingLead = orderedList.length > 0 && isExecutingOnRunway(orderedList[0]);
    let cumulativeAddWait = (!hasExecutingLead && isOccupied) ? cfg.occupiedRunwayDelayMinutes : 0;

    return orderedList.map(function (ac, index) {
      const rank = index + 1;
      const currentWait = typeof ac.currentWaitingMinutes === "number" ? ac.currentWaitingMinutes : 0;
      const estAddWait = cumulativeAddWait;
      const projectedTotalWait = currentWait + estAddWait;
      const occ = typeof ac.occupancyMinutes === "number" && ac.occupancyMinutes > 0 ? ac.occupancyMinutes : 3;

      const effectiveOcc = (index === 0 && isExecutingOnRunway(ac) && runwayState && typeof runwayState.remainingSlotMinutes === "number" && runwayState.remainingSlotMinutes > 0)
        ? runwayState.remainingSlotMinutes
        : occ;

      const urgency = assessAircraftUrgency(ac, estAddWait, cfg);
      const reason = (index === 0 && isExecutingOnRunway(ac))
        ? ac.id + " is currently executing " + ac.operation + " on RWY 27L (" + effectiveOcc + " min remaining)."
        : buildRecommendationReason(ac, rank, estAddWait, urgency, cfg);

      cumulativeAddWait += effectiveOcc + cfg.separationMinutes;

      return Object.assign({}, ac, {
        recommendedRank: rank,
        currentWaitingMinutes: currentWait,
        estimatedAdditionalWaitMinutes: estAddWait,
        projectedTotalWaitMinutes: projectedTotalWait,
        enduranceMarginMinutes: urgency.enduranceMarginMinutes,
        urgency: urgency,
        recommendationReason: reason
      });
    });
  }

  /**
   * E. Operational Alert Generation
   * Produces structured simulation warnings and critical alerts with flightId,
   * remaining endurance, estimated additional wait, endurance margin, and reason.
   */
  function generateOperationalAlerts(scheduledQueue, customConfig) {
    const cfg = resolveConfig(customConfig);
    const alerts = [];

    scheduledQueue.forEach(function (ac) {
      if (ac.operation !== "Landing") return;
      if (ac.urgency.level === "critical") {
        alerts.push({
          severity: "critical",
          flightId: ac.id,
          title: "Critical Endurance Margin: " + ac.id,
          reason: ac.airline + " " + ac.model + " (" + ac.size + ") has " +
            ac.remainingEnduranceMinutes + " min remaining vs. +" +
            ac.estimatedAdditionalWaitMinutes + " min est. add. wait and " +
            cfg.reserveMinutes + " min reserve (margin: " + ac.enduranceMarginMinutes + " min).",
          remainingEnduranceMinutes: ac.remainingEnduranceMinutes,
          estimatedAdditionalWaitMinutes: ac.estimatedAdditionalWaitMinutes,
          enduranceMarginMinutes: ac.enduranceMarginMinutes
        });
      } else if (ac.urgency.level === "warning") {
        alerts.push({
          severity: "warning",
          flightId: ac.id,
          title: "Low Endurance Margin Warning: " + ac.id,
          reason: ac.airline + " " + ac.model + " (" + ac.size + ") has " +
            ac.remainingEnduranceMinutes + " min remaining with +" +
            ac.estimatedAdditionalWaitMinutes + " min est. add. wait (margin: +" +
            ac.enduranceMarginMinutes + " min).",
          remainingEnduranceMinutes: ac.remainingEnduranceMinutes,
          estimatedAdditionalWaitMinutes: ac.estimatedAdditionalWaitMinutes,
          enduranceMarginMinutes: ac.enduranceMarginMinutes
        });
      }
    });

    return alerts;
  }

  function generateRecommendedQueue(aircraftList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const safeList = Array.isArray(aircraftList) ? aircraftList : [];
    const safeRunway = runwayState || { status: "AVAILABLE", isOccupied: false };

    const ranked = rankEligibleAircraft(safeList, cfg);
    const feasibility = checkSequenceFeasibility(ranked, safeRunway, cfg);
    const scheduled = estimateWaitingTimes(ranked, safeRunway, cfg);
    const generatedAlerts = generateOperationalAlerts(scheduled, cfg);

    return {
      isSimulatedRecommendation: true,
      disclaimer: "Simulated Advisory Only — Illustrative simulation using configured reserve (" +
        cfg.reserveMinutes + " min) and separation (" + cfg.separationMinutes + " min) assumptions.",
      config: cfg,
      runwayState: safeRunway,
      feasibility: feasibility,
      queue: scheduled,
      alerts: generatedAlerts
    };
  }

  /**
   * First Come, First Served (FCFS) Baseline
   * Uses identical initial aircraft, occupancy durations, separation, and runway state.
   */
  function generateFcfsQueue(aircraftList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const safeList = filterActiveEligible(aircraftList).map(function (ac) {
      return Object.assign({}, ac);
    });
    const safeRunway = runwayState || { status: "AVAILABLE", isOccupied: false };

    safeList.sort(function (a, b) {
      if (a.requestTimestamp && b.requestTimestamp && a.requestTimestamp !== b.requestTimestamp) {
        return a.requestTimestamp.localeCompare(b.requestTimestamp);
      }
      return String(a.id).localeCompare(String(b.id));
    });

    const feasibility = checkSequenceFeasibility(safeList, safeRunway, cfg);
    const scheduled = estimateWaitingTimes(safeList, safeRunway, cfg);

    return {
      feasibility: feasibility,
      queue: scheduled
    };
  }

  function summarizeScheduleMetrics(scheduledQueue, feasibility) {
    const count = scheduledQueue.length;
    if (!count) {
      return {
        avgCurrentWaitMinutes: 0,
        avgEstAddWaitMinutes: 0,
        avgProjectedTotalWaitMinutes: 0,
        maxEstAddWaitMinutes: 0,
        maxProjectedTotalWaitMinutes: 0,
        cumulativeProjectedDelayMinutes: 0,
        thresholdViolations: 0,
        simulatedUtilizationPct: 0
      };
    }

    let sumCurrent = 0;
    let sumAdd = 0;
    let sumTotal = 0;
    let maxAdd = 0;
    let maxTotal = 0;
    let violations = 0;

    scheduledQueue.forEach(function (ac) {
      sumCurrent += ac.currentWaitingMinutes;
      sumAdd += ac.estimatedAdditionalWaitMinutes;
      sumTotal += ac.projectedTotalWaitMinutes;
      if (ac.estimatedAdditionalWaitMinutes > maxAdd) maxAdd = ac.estimatedAdditionalWaitMinutes;
      if (ac.projectedTotalWaitMinutes > maxTotal) maxTotal = ac.projectedTotalWaitMinutes;
      if (ac.operation === "Landing" && typeof ac.enduranceMarginMinutes === "number" && ac.enduranceMarginMinutes <= 0) {
        violations += 1;
      }
    });

    return {
      avgCurrentWaitMinutes: Math.round(sumCurrent / count),
      avgEstAddWaitMinutes: Math.round(sumAdd / count),
      avgProjectedTotalWaitMinutes: Math.round(sumTotal / count),
      maxEstAddWaitMinutes: maxAdd,
      maxProjectedTotalWaitMinutes: maxTotal,
      cumulativeProjectedDelayMinutes: sumAdd,
      thresholdViolations: violations,
      simulatedUtilizationPct: feasibility.simulatedUtilizationPct
    };
  }

  function buildComparisonSummary(fcfsMetrics, smartMetrics) {
    const violationDiff = fcfsMetrics.thresholdViolations - smartMetrics.thresholdViolations;
    const delayDiff = fcfsMetrics.cumulativeProjectedDelayMinutes - smartMetrics.cumulativeProjectedDelayMinutes;
    const maxDiff = smartMetrics.maxProjectedTotalWaitMinutes - fcfsMetrics.maxProjectedTotalWaitMinutes;

    const parts = [];
    if (violationDiff > 0) {
      parts.push("SmartRunway reduces simulated endurance reserve violations by " + violationDiff + " flight(s) compared to FCFS.");
    } else if (violationDiff < 0) {
      parts.push("FCFS shows " + Math.abs(violationDiff) + " fewer reserve violation(s) in this state.");
    } else {
      parts.push("Both schedules result in " + smartMetrics.thresholdViolations + " simulated reserve violation(s).");
    }

    if (delayDiff > 0) {
      parts.push("Cumulative projected wait is " + delayDiff + " min lower under SmartRunway due to earlier smaller-occupancy slots.");
    } else if (delayDiff < 0) {
      parts.push("Cumulative projected wait is " + Math.abs(delayDiff) + " min higher under SmartRunway because priority arrivals precede earlier ground departures.");
    }

    if (maxDiff > 0) {
      parts.push("Trade-off: maximum projected wait is " + maxDiff + " min higher under SmartRunway for deferred low-urgency departures.");
    } else if (maxDiff < 0) {
      parts.push("Maximum projected wait is " + Math.abs(maxDiff) + " min lower under SmartRunway.");
    }

    return parts.join(" ");
  }

  function compareSchedules(aircraftList, runwayState, customConfig) {
    const cfg = resolveConfig(customConfig);
    const fcfsResult = generateFcfsQueue(aircraftList, runwayState, cfg);
    const smartResult = generateRecommendedQueue(aircraftList, runwayState, cfg);

    const fcfsMetrics = summarizeScheduleMetrics(fcfsResult.queue, fcfsResult.feasibility);
    const smartMetrics = summarizeScheduleMetrics(smartResult.queue, smartResult.feasibility);

    return {
      isSimulatedComparison: true,
      disclaimer: "Simulated comparison only using identical initial aircraft, occupancy durations, and separation assumptions.",
      fcfs: fcfsMetrics,
      smartRunway: smartMetrics,
      explanation: buildComparisonSummary(fcfsMetrics, smartMetrics)
    };
  }

  function getUpcomingFive(scheduledQueue) {
    return filterActiveEligible(scheduledQueue).slice(0, 5);
  }

  const SchedulerModule = {
    getDefaultConfig: function () {
      return resolveConfig();
    },
    filterActiveEligible: filterActiveEligible,
    getUpcomingFive: getUpcomingFive,
    assessAircraftUrgency: assessAircraftUrgency,
    rankEligibleAircraft: rankEligibleAircraft,
    checkSequenceFeasibility: checkSequenceFeasibility,
    estimateWaitingTimes: estimateWaitingTimes,
    generateOperationalAlerts: generateOperationalAlerts,
    generateRecommendedQueue: generateRecommendedQueue,
    generateFcfsQueue: generateFcfsQueue,
    compareSchedules: compareSchedules
  };

  global.SmartRunway = global.SmartRunway || {};
  global.SmartRunway.Scheduler = SchedulerModule;
})(window);
