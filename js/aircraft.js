(function (global) {
  "use strict";

  const STORAGE_KEY = "smartrunway_shared_state_v1";

  /**
   * Central Predefined Demo Datasets
   * Modify or extend scenarios in this single location.
   * Rules:
   * - Landing aircraft include simulated remaining fuelMinutes.
   * - Takeoff aircraft have fuelMinutes: null and no airborne fuel urgency.
   */
  const DATASETS = {
    standard: {
      id: "standard",
      name: "Standard Traffic",
      description: "Balanced mix of 12 fictional arrivals and departures on RWY 27L.",
      aircraft: [
        {
          id: "SL-412",
          airline: "SkyLine Regional",
          model: "A320neo",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 16,
          waitingMinutes: 4,
          requestTimestamp: "12:41:10 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Critical",
          schedulingRank: 1,
          status: "HOLDING"
        },
        {
          id: "AQ-809",
          airline: "AeroQuest",
          model: "B737-800",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 28,
          waitingMinutes: 8,
          requestTimestamp: "12:37:45 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Warning",
          schedulingRank: 2,
          status: "APPROACH"
        },
        {
          id: "CR-330",
          airline: "CloudReach",
          model: "ATR 72-600",
          size: "Small",
          operation: "Landing",
          fuelMinutes: 22,
          waitingMinutes: 6,
          requestTimestamp: "12:39:20 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Warning",
          schedulingRank: 3,
          status: "HOLDING"
        },
        {
          id: "NV-204",
          airline: "NovaJet",
          model: "E190-E2",
          size: "Small",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 11,
          requestTimestamp: "12:34:05 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Normal",
          schedulingRank: 4,
          status: "TAXIING"
        },
        {
          id: "SK-518",
          airline: "Stratos Airways",
          model: "A350-900",
          size: "Large",
          operation: "Landing",
          fuelMinutes: 46,
          waitingMinutes: 14,
          requestTimestamp: "12:31:50 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 5,
          status: "APPROACH"
        },
        {
          id: "HL-107",
          airline: "HorizonAir",
          model: "B787-9",
          size: "Large",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 15,
          requestTimestamp: "12:30:12 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 6,
          status: "HOLD SHORT"
        },
        {
          id: "VG-615",
          airline: "Vanguard Air",
          model: "A321neo",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 35,
          waitingMinutes: 9,
          requestTimestamp: "12:36:30 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Warning",
          schedulingRank: 7,
          status: "APPROACH"
        },
        {
          id: "MR-221",
          airline: "Meridian Express",
          model: "CRJ-900",
          size: "Small",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 7,
          requestTimestamp: "12:38:55 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Normal",
          schedulingRank: 8,
          status: "TAXIING"
        },
        {
          id: "AQ-940",
          airline: "AeroQuest",
          model: "B777-300ER",
          size: "Large",
          operation: "Landing",
          fuelMinutes: 54,
          waitingMinutes: 12,
          requestTimestamp: "12:33:40 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 9,
          status: "APPROACH"
        },
        {
          id: "SL-784",
          airline: "SkyLine Regional",
          model: "Dash 8 Q400",
          size: "Small",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 5,
          requestTimestamp: "12:40:15 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Normal",
          schedulingRank: 10,
          status: "GATE READY"
        },
        {
          id: "NV-509",
          airline: "NovaJet",
          model: "B737 MAX 8",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 19,
          waitingMinutes: 5,
          requestTimestamp: "12:40:42 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Critical",
          schedulingRank: 11,
          status: "HOLDING"
        },
        {
          id: "SK-882",
          airline: "Stratos Airways",
          model: "A330-300",
          size: "Large",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 17,
          requestTimestamp: "12:28:30 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 12,
          status: "HOLD SHORT"
        }
      ]
    },
    peak: {
      id: "peak",
      name: "Peak Arrival Bank",
      description: "High-density wave of 11 flights with compressed arrival intervals.",
      aircraft: [
        {
          id: "AQ-914",
          airline: "AeroQuest",
          model: "B737 MAX 8",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 14,
          waitingMinutes: 3,
          requestTimestamp: "12:42:05 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Critical",
          schedulingRank: 1,
          status: "HOLDING"
        },
        {
          id: "SL-119",
          airline: "SkyLine Regional",
          model: "A321neo",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 18,
          waitingMinutes: 6,
          requestTimestamp: "12:39:10 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Critical",
          schedulingRank: 2,
          status: "HOLDING"
        },
        {
          id: "VG-602",
          airline: "Vanguard Air",
          model: "B777-300ER",
          size: "Large",
          operation: "Landing",
          fuelMinutes: 27,
          waitingMinutes: 10,
          requestTimestamp: "12:35:25 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Warning",
          schedulingRank: 3,
          status: "APPROACH"
        },
        {
          id: "NV-741",
          airline: "NovaJet",
          model: "A220-300",
          size: "Small",
          operation: "Landing",
          fuelMinutes: 36,
          waitingMinutes: 13,
          requestTimestamp: "12:32:18 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Warning",
          schedulingRank: 4,
          status: "APPROACH"
        },
        {
          id: "CR-215",
          airline: "CloudReach",
          model: "CRJ-900",
          size: "Small",
          operation: "Landing",
          fuelMinutes: 52,
          waitingMinutes: 16,
          requestTimestamp: "12:29:40 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Normal",
          schedulingRank: 5,
          status: "APPROACH"
        },
        {
          id: "SK-088",
          airline: "Stratos Airways",
          model: "B787-10",
          size: "Large",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 19,
          requestTimestamp: "12:26:50 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 6,
          status: "HOLD SHORT"
        },
        {
          id: "HL-552",
          airline: "HorizonAir",
          model: "A320",
          size: "Medium",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 21,
          requestTimestamp: "12:24:15 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Normal",
          schedulingRank: 7,
          status: "TAXIING"
        },
        {
          id: "MR-403",
          airline: "Meridian Express",
          model: "E175",
          size: "Small",
          operation: "Landing",
          fuelMinutes: 23,
          waitingMinutes: 7,
          requestTimestamp: "12:38:02 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Warning",
          schedulingRank: 8,
          status: "HOLDING"
        },
        {
          id: "AQ-771",
          airline: "AeroQuest",
          model: "A350-1000",
          size: "Large",
          operation: "Landing",
          fuelMinutes: 44,
          waitingMinutes: 14,
          requestTimestamp: "12:31:12 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 9,
          status: "APPROACH"
        },
        {
          id: "VG-889",
          airline: "Vanguard Air",
          model: "B737-900",
          size: "Medium",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 12,
          requestTimestamp: "12:33:05 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Normal",
          schedulingRank: 10,
          status: "TAXIING"
        },
        {
          id: "SL-645",
          airline: "SkyLine Regional",
          model: "ATR 72-600",
          size: "Small",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 9,
          requestTimestamp: "12:36:18 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Normal",
          schedulingRank: 11,
          status: "GATE READY"
        }
      ]
    },
    emergency: {
      id: "emergency",
      name: "Low-Fuel Priority Watch",
      description: "10 flights with multiple airborne arrivals near minimum reserve thresholds.",
      aircraft: [
        {
          id: "HL-001",
          airline: "HorizonAir",
          model: "B737-800",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 11,
          waitingMinutes: 2,
          requestTimestamp: "12:43:05 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Critical",
          schedulingRank: 1,
          status: "PRIORITY"
        },
        {
          id: "SL-770",
          airline: "SkyLine Regional",
          model: "A320neo",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 15,
          waitingMinutes: 5,
          requestTimestamp: "12:40:12 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Critical",
          schedulingRank: 2,
          status: "HOLDING"
        },
        {
          id: "AQ-310",
          airline: "AeroQuest",
          model: "A330-200",
          size: "Large",
          operation: "Landing",
          fuelMinutes: 19,
          waitingMinutes: 8,
          requestTimestamp: "12:37:30 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Critical",
          schedulingRank: 3,
          status: "HOLDING"
        },
        {
          id: "NV-408",
          airline: "NovaJet",
          model: "B737-900",
          size: "Medium",
          operation: "Landing",
          fuelMinutes: 26,
          waitingMinutes: 11,
          requestTimestamp: "12:34:40 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Warning",
          schedulingRank: 4,
          status: "APPROACH"
        },
        {
          id: "CR-118",
          airline: "CloudReach",
          model: "CRJ-700",
          size: "Small",
          operation: "Landing",
          fuelMinutes: 33,
          waitingMinutes: 12,
          requestTimestamp: "12:33:15 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Warning",
          schedulingRank: 5,
          status: "APPROACH"
        },
        {
          id: "SK-504",
          airline: "Stratos Airways",
          model: "B787-9",
          size: "Large",
          operation: "Landing",
          fuelMinutes: 48,
          waitingMinutes: 15,
          requestTimestamp: "12:30:22 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 6,
          status: "APPROACH"
        },
        {
          id: "MR-902",
          airline: "Meridian Express",
          model: "E195-E2",
          size: "Small",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 17,
          requestTimestamp: "12:28:10 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Normal",
          schedulingRank: 7,
          status: "HOLD SHORT"
        },
        {
          id: "VG-329",
          airline: "Vanguard Air",
          model: "A321neo",
          size: "Medium",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 14,
          requestTimestamp: "12:31:00 UTC",
          occupancyMinutes: 3,
          urgencyStatus: "Normal",
          schedulingRank: 8,
          status: "TAXIING"
        },
        {
          id: "AQ-612",
          airline: "AeroQuest",
          model: "B777-200LR",
          size: "Large",
          operation: "Takeoff",
          fuelMinutes: null,
          waitingMinutes: 20,
          requestTimestamp: "12:25:45 UTC",
          occupancyMinutes: 4,
          urgencyStatus: "Normal",
          schedulingRank: 9,
          status: "HOLD SHORT"
        },
        {
          id: "SL-251",
          airline: "SkyLine Regional",
          model: "Dash 8 Q400",
          size: "Small",
          operation: "Landing",
          fuelMinutes: 29,
          waitingMinutes: 9,
          requestTimestamp: "12:36:05 UTC",
          occupancyMinutes: 2,
          urgencyStatus: "Warning",
          schedulingRank: 10,
          status: "HOLDING"
        }
      ]
    }
  };

  function cloneList(list) {
    return list.map(function (item) {
      return Object.assign({}, item);
    });
  }

  function isValidAircraftRecord(item) {
    return item && typeof item.id === "string" && typeof item.airline === "string" && typeof item.size === "string";
  }

  function loadSharedState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          parsed.datasetId &&
          DATASETS[parsed.datasetId] &&
          Array.isArray(parsed.aircraft) &&
          parsed.aircraft.length >= 10 &&
          isValidAircraftRecord(parsed.aircraft[0])
        ) {
          return parsed;
        }
      }
    } catch (err) {
      // Fallback to default dataset if storage is unavailable or malformed
    }

    const defaultState = {
      datasetId: "standard",
      runwayStatus: "AVAILABLE",
      aircraft: cloneList(DATASETS.standard.aircraft)
    };
    saveSharedState(defaultState);
    return defaultState;
  }

  function saveSharedState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore storage quota errors in restricted environments
    }
  }

  let sharedState = loadSharedState();

  const AircraftModule = {
    getDatasets: function () {
      return Object.keys(DATASETS).map(function (key) {
        return {
          id: DATASETS[key].id,
          name: DATASETS[key].name,
          description: DATASETS[key].description,
          count: DATASETS[key].aircraft.length
        };
      });
    },

    getActiveDatasetMeta: function () {
      const ds = DATASETS[sharedState.datasetId] || DATASETS.standard;
      return {
        id: ds.id,
        name: ds.name,
        description: ds.description
      };
    },

    getAircraftList: function () {
      return cloneList(sharedState.aircraft);
    },

    getRunwayStatus: function () {
      return sharedState.runwayStatus || "AVAILABLE";
    },

    setRunwayStatus: function (status) {
      sharedState.runwayStatus = status === "OCCUPIED" ? "OCCUPIED" : "AVAILABLE";
      saveSharedState(sharedState);
      return sharedState.runwayStatus;
    },

    setDataset: function (datasetId) {
      const target = DATASETS[datasetId];
      if (!target) return false;
      sharedState = {
        datasetId: target.id,
        runwayStatus: "AVAILABLE",
        aircraft: cloneList(target.aircraft)
      };
      saveSharedState(sharedState);
      return true;
    },

    resetActiveDataset: function () {
      return this.setDataset(sharedState.datasetId || "standard");
    },

    advanceMinute: function (assessUrgencyFn) {
      const crossedAlerts = [];

      sharedState.aircraft = sharedState.aircraft.map(function (ac) {
        const prevUrgency = assessUrgencyFn ? assessUrgencyFn(ac).level : "normal";
        const nextWait = (typeof ac.waitingMinutes === "number" ? ac.waitingMinutes : 0) + 1;
        let nextFuel = ac.fuelMinutes;

        if (ac.operation === "Landing" && typeof ac.fuelMinutes === "number") {
          nextFuel = Math.max(0, ac.fuelMinutes - 1);
        }

        const updated = Object.assign({}, ac, {
          waitingMinutes: nextWait,
          fuelMinutes: nextFuel
        });

        if (assessUrgencyFn) {
          const nextUrgency = assessUrgencyFn(updated).level;
          if (nextUrgency !== prevUrgency && (nextUrgency === "warning" || nextUrgency === "critical")) {
            crossedAlerts.push({
              aircraft: updated,
              from: prevUrgency,
              to: nextUrgency
            });
          }
        }

        return updated;
      });

      saveSharedState(sharedState);
      return {
        aircraft: cloneList(sharedState.aircraft),
        crossedAlerts: crossedAlerts
      };
    }
  };

  global.SmartRunway = global.SmartRunway || {};
  global.SmartRunway.Aircraft = AircraftModule;
})(window);
