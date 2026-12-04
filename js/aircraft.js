(function (global) {
  "use strict";

  const STORAGE_KEY = "smartrunway_shared_state_v2";

  /**
   * Aircraft size directly governs simulated runway occupancy duration.
   * Size does NOT automatically elevate fuel urgency.
   */
  const SIZE_OCCUPANCY_MINUTES = {
    Small: 2,
    Medium: 3,
    Large: 4
  };

  function buildRecord(raw) {
    const isLanding = raw.operation === "Landing";
    const endurance = isLanding && typeof raw.initialEnduranceMinutes === "number"
      ? raw.initialEnduranceMinutes
      : null;

    return {
      id: raw.id,
      airline: raw.airline,
      model: raw.model,
      size: raw.size,
      operation: raw.operation,
      initialEnduranceMinutes: endurance,
      remainingEnduranceMinutes: endurance,
      currentWaitingMinutes: raw.currentWaitingMinutes,
      requestTimestamp: raw.requestTimestamp,
      occupancyMinutes: SIZE_OCCUPANCY_MINUTES[raw.size] || 3,
      status: raw.status
    };
  }

  /**
   * Central Predefined Demo Scenarios
   * All roles share this single source of truth.
   * Takeoff aircraft have initialEnduranceMinutes: null and remainingEnduranceMinutes: null.
   */
  const DATASETS = {
    standard: {
      id: "standard",
      name: "Standard Traffic",
      description: "Balanced mix of 12 fictional arrivals and departures on RWY 27L.",
      aircraft: [
        buildRecord({
          id: "SL-412",
          airline: "SkyLine Regional",
          model: "A320neo",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 18,
          currentWaitingMinutes: 4,
          requestTimestamp: "12:41:10 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "AQ-809",
          airline: "AeroQuest",
          model: "B737-800",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 30,
          currentWaitingMinutes: 8,
          requestTimestamp: "12:37:45 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "CR-330",
          airline: "CloudReach",
          model: "ATR 72-600",
          size: "Small",
          operation: "Landing",
          initialEnduranceMinutes: 25,
          currentWaitingMinutes: 6,
          requestTimestamp: "12:39:20 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "NV-204",
          airline: "NovaJet",
          model: "E190-E2",
          size: "Small",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 11,
          requestTimestamp: "12:34:05 UTC",
          status: "TAXIING"
        }),
        buildRecord({
          id: "SK-518",
          airline: "Stratos Airways",
          model: "A350-900",
          size: "Large",
          operation: "Landing",
          initialEnduranceMinutes: 52,
          currentWaitingMinutes: 14,
          requestTimestamp: "12:31:50 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "HL-107",
          airline: "HorizonAir",
          model: "B787-9",
          size: "Large",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 15,
          requestTimestamp: "12:30:12 UTC",
          status: "HOLD SHORT"
        }),
        buildRecord({
          id: "VG-615",
          airline: "Vanguard Air",
          model: "A321neo",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 38,
          currentWaitingMinutes: 9,
          requestTimestamp: "12:36:30 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "MR-221",
          airline: "Meridian Express",
          model: "CRJ-900",
          size: "Small",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 7,
          requestTimestamp: "12:38:55 UTC",
          status: "TAXIING"
        }),
        buildRecord({
          id: "AQ-940",
          airline: "AeroQuest",
          model: "B777-300ER",
          size: "Large",
          operation: "Landing",
          initialEnduranceMinutes: 64,
          currentWaitingMinutes: 12,
          requestTimestamp: "12:33:40 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "SL-784",
          airline: "SkyLine Regional",
          model: "Dash 8 Q400",
          size: "Small",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 5,
          requestTimestamp: "12:40:15 UTC",
          status: "GATE READY"
        }),
        buildRecord({
          id: "NV-509",
          airline: "NovaJet",
          model: "B737 MAX 8",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 21,
          currentWaitingMinutes: 5,
          requestTimestamp: "12:40:42 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "SK-882",
          airline: "Stratos Airways",
          model: "A330-300",
          size: "Large",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 17,
          requestTimestamp: "12:28:30 UTC",
          status: "HOLD SHORT"
        })
      ]
    },
    peak: {
      id: "peak",
      name: "Peak Arrival Bank",
      description: "High-density wave of 11 flights with compressed arrival intervals.",
      aircraft: [
        buildRecord({
          id: "AQ-914",
          airline: "AeroQuest",
          model: "B737 MAX 8",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 17,
          currentWaitingMinutes: 3,
          requestTimestamp: "12:42:05 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "SL-119",
          airline: "SkyLine Regional",
          model: "A321neo",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 22,
          currentWaitingMinutes: 6,
          requestTimestamp: "12:39:10 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "VG-602",
          airline: "Vanguard Air",
          model: "B777-300ER",
          size: "Large",
          operation: "Landing",
          initialEnduranceMinutes: 34,
          currentWaitingMinutes: 10,
          requestTimestamp: "12:35:25 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "NV-741",
          airline: "NovaJet",
          model: "A220-300",
          size: "Small",
          operation: "Landing",
          initialEnduranceMinutes: 42,
          currentWaitingMinutes: 13,
          requestTimestamp: "12:32:18 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "CR-215",
          airline: "CloudReach",
          model: "CRJ-900",
          size: "Small",
          operation: "Landing",
          initialEnduranceMinutes: 58,
          currentWaitingMinutes: 16,
          requestTimestamp: "12:29:40 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "SK-088",
          airline: "Stratos Airways",
          model: "B787-10",
          size: "Large",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 19,
          requestTimestamp: "12:26:50 UTC",
          status: "HOLD SHORT"
        }),
        buildRecord({
          id: "HL-552",
          airline: "HorizonAir",
          model: "A320",
          size: "Medium",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 21,
          requestTimestamp: "12:24:15 UTC",
          status: "TAXIING"
        }),
        buildRecord({
          id: "MR-403",
          airline: "Meridian Express",
          model: "E175",
          size: "Small",
          operation: "Landing",
          initialEnduranceMinutes: 27,
          currentWaitingMinutes: 7,
          requestTimestamp: "12:38:02 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "AQ-771",
          airline: "AeroQuest",
          model: "A350-1000",
          size: "Large",
          operation: "Landing",
          initialEnduranceMinutes: 49,
          currentWaitingMinutes: 14,
          requestTimestamp: "12:31:12 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "VG-889",
          airline: "Vanguard Air",
          model: "B737-900",
          size: "Medium",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 12,
          requestTimestamp: "12:33:05 UTC",
          status: "TAXIING"
        }),
        buildRecord({
          id: "SL-645",
          airline: "SkyLine Regional",
          model: "ATR 72-600",
          size: "Small",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 9,
          requestTimestamp: "12:36:18 UTC",
          status: "GATE READY"
        })
      ]
    },
    emergency: {
      id: "emergency",
      name: "Low-Fuel Priority Watch",
      description: "10 flights with multiple airborne arrivals near configured reserve thresholds.",
      aircraft: [
        buildRecord({
          id: "HL-001",
          airline: "HorizonAir",
          model: "B737-800",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 14,
          currentWaitingMinutes: 2,
          requestTimestamp: "12:43:05 UTC",
          status: "PRIORITY"
        }),
        buildRecord({
          id: "SL-770",
          airline: "SkyLine Regional",
          model: "A320neo",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 19,
          currentWaitingMinutes: 5,
          requestTimestamp: "12:40:12 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "AQ-310",
          airline: "AeroQuest",
          model: "A330-200",
          size: "Large",
          operation: "Landing",
          initialEnduranceMinutes: 24,
          currentWaitingMinutes: 8,
          requestTimestamp: "12:37:30 UTC",
          status: "HOLDING"
        }),
        buildRecord({
          id: "NV-408",
          airline: "NovaJet",
          model: "B737-900",
          size: "Medium",
          operation: "Landing",
          initialEnduranceMinutes: 32,
          currentWaitingMinutes: 11,
          requestTimestamp: "12:34:40 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "CR-118",
          airline: "CloudReach",
          model: "CRJ-700",
          size: "Small",
          operation: "Landing",
          initialEnduranceMinutes: 39,
          currentWaitingMinutes: 12,
          requestTimestamp: "12:33:15 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "SK-504",
          airline: "Stratos Airways",
          model: "B787-9",
          size: "Large",
          operation: "Landing",
          initialEnduranceMinutes: 56,
          currentWaitingMinutes: 15,
          requestTimestamp: "12:30:22 UTC",
          status: "APPROACH"
        }),
        buildRecord({
          id: "MR-902",
          airline: "Meridian Express",
          model: "E195-E2",
          size: "Small",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 17,
          requestTimestamp: "12:28:10 UTC",
          status: "HOLD SHORT"
        }),
        buildRecord({
          id: "VG-329",
          airline: "Vanguard Air",
          model: "A321neo",
          size: "Medium",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 14,
          requestTimestamp: "12:31:00 UTC",
          status: "TAXIING"
        }),
        buildRecord({
          id: "AQ-612",
          airline: "AeroQuest",
          model: "B777-200LR",
          size: "Large",
          operation: "Takeoff",
          initialEnduranceMinutes: null,
          currentWaitingMinutes: 20,
          requestTimestamp: "12:25:45 UTC",
          status: "HOLD SHORT"
        }),
        buildRecord({
          id: "SL-251",
          airline: "SkyLine Regional",
          model: "Dash 8 Q400",
          size: "Small",
          operation: "Landing",
          initialEnduranceMinutes: 29,
          currentWaitingMinutes: 9,
          requestTimestamp: "12:36:05 UTC",
          status: "HOLDING"
        })
      ]
    }
  };

  function cloneList(list) {
    return list.map(function (item) {
      return Object.assign({}, item);
    });
  }

  function isValidAircraftRecord(item) {
    return (
      item &&
      typeof item.id === "string" &&
      typeof item.airline === "string" &&
      typeof item.size === "string" &&
      typeof item.currentWaitingMinutes === "number" &&
      "remainingEnduranceMinutes" in item
    );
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
      // Fallback to default dataset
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
      // Ignore storage quota errors
    }
  }

  let sharedState = loadSharedState();

  const AircraftModule = {
    getSizeOccupancyMap: function () {
      return Object.assign({}, SIZE_OCCUPANCY_MINUTES);
    },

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

    advanceMinute: function () {
      sharedState.aircraft = sharedState.aircraft.map(function (ac) {
        const nextWait = (typeof ac.currentWaitingMinutes === "number" ? ac.currentWaitingMinutes : 0) + 1;
        let nextRemaining = ac.remainingEnduranceMinutes;

        if (ac.operation === "Landing" && typeof ac.remainingEnduranceMinutes === "number") {
          nextRemaining = Math.max(0, ac.remainingEnduranceMinutes - 1);
        }

        return Object.assign({}, ac, {
          currentWaitingMinutes: nextWait,
          remainingEnduranceMinutes: nextRemaining
        });
      });

      saveSharedState(sharedState);
      return cloneList(sharedState.aircraft);
    }
  };

  global.SmartRunway = global.SmartRunway || {};
  global.SmartRunway.Aircraft = AircraftModule;
})(window);
