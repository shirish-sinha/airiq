(function (global) {
  "use strict";

  const SESSION_KEY = "smartrunway_session_v1";

  /**
   * Centralized Role-Permission Configuration
   * All dashboard views, widgets, tables, and data projections check this map.
   */
  const rolePermissions = {
    atc: [
      "view:atc_dashboard",
      "view:upcoming_five",
      "view:full_queue",
      "view:operational_alerts",
      "view:completed_ops",
      "view:simulator",
      "control:simulation"
    ],
    manager: [
      "view:manager_dashboard",
      "view:aggregate_stats",
      "view:fcfs_comparison",
      "view:completed_history",
      "view:simulator",
      "control:simulation"
    ],
    emergency: [
      "view:emergency_dashboard",
      "view:endurance_watch",
      "view:emergency_alerts",
      "view:completed_emergency",
      "view:simulator",
      "control:simulation"
    ]
  };

  const VIEW_REQUIRED_PERMISSIONS = {
    "atc-dashboard": ["view:atc_dashboard"],
    "manager-dashboard": ["view:manager_dashboard"],
    "emergency-dashboard": ["view:emergency_dashboard"],
    "queue": ["view:full_queue"],
    "alerts": ["view:operational_alerts", "view:emergency_alerts"],
    "completed": ["view:completed_ops", "view:completed_history", "view:completed_emergency"],
    "simulator": ["view:simulator"]
  };

  const ROLES = {
    atc: {
      id: "atc",
      username: "atc",
      password: "atc123",
      code: "ATC",
      name: "Air Traffic Controller",
      defaultCallsign: "TOWER-01",
      badgeClass: "badge-sky",
      defaultView: "atc-dashboard"
    },
    manager: {
      id: "manager",
      username: "manager",
      password: "manager123",
      code: "OPS",
      name: "Airport Operations Manager",
      defaultCallsign: "OPS-MGR",
      badgeClass: "badge-green",
      defaultView: "manager-dashboard"
    },
    emergency: {
      id: "emergency",
      username: "emergency",
      password: "emergency123",
      code: "EMO",
      name: "Emergency Operations Officer",
      defaultCallsign: "EMERG-01",
      badgeClass: "badge-amber",
      defaultView: "emergency-dashboard"
    }
  };

  function getSession() {
    try {
      const raw = global.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.roleId && ROLES[parsed.roleId]) {
        return parsed;
      }
    } catch (err) {
      return null;
    }
    return null;
  }

  function getCurrentRole() {
    const session = getSession();
    return session ? session.roleId : null;
  }

  function hasPermission(permission, explicitRoleId) {
    const roleId = explicitRoleId || getCurrentRole();
    if (!roleId || !rolePermissions[roleId]) return false;
    return rolePermissions[roleId].indexOf(permission) !== -1;
  }

  function validateRoleAccess(viewName, explicitRoleId) {
    const roleId = explicitRoleId || getCurrentRole();
    const requiredAny = VIEW_REQUIRED_PERMISSIONS[viewName];
    if (!roleId || !requiredAny) return false;
    return requiredAny.some(function (perm) {
      return hasPermission(perm, roleId);
    });
  }

  function sanitizeCompletedForManager(completedList) {
    return (completedList || []).map(function (c) {
      return {
        id: c.id,
        airline: c.airline,
        model: c.model,
        size: c.size,
        operation: c.operation,
        status: c.status,
        completionTimestamp: c.completionTimestamp,
        requestTimestamp: c.requestTimestamp,
        totalWaitingMinutes: c.totalWaitingMinutes,
        occupancyMinutes: c.occupancyMinutes
      };
    });
  }

  function sanitizeCompletedForAtc(completedList) {
    return (completedList || []).map(function (c) {
      return {
        id: c.id,
        airline: c.airline,
        model: c.model,
        size: c.size,
        operation: c.operation,
        status: c.status,
        completionTimestamp: c.completionTimestamp,
        requestTimestamp: c.requestTimestamp,
        totalWaitingMinutes: c.totalWaitingMinutes,
        occupancyMinutes: c.occupancyMinutes
      };
    });
  }

  function sanitizeCompletedForEmergency(completedList) {
    return (completedList || [])
      .filter(function (c) {
        return c.operation === "Landing" && c.wasUrgentAtCompletion;
      })
      .map(function (c) {
        return {
          id: c.id,
          airline: c.airline,
          model: c.model,
          size: c.size,
          operation: c.operation,
          status: c.status,
          completionTimestamp: c.completionTimestamp,
          requestTimestamp: c.requestTimestamp,
          totalWaitingMinutes: c.totalWaitingMinutes,
          occupancyMinutes: c.occupancyMinutes,
          completionUrgencyLevel: c.completionUrgencyLevel
        };
      });
  }

  /**
   * Role-Aware Data Filtering & Projection
   * Strips unauthorized fields BEFORE returning payloads to UI renderers.
   */
  function filterDataForRole(rawBundle, explicitRoleId) {
    const roleId = explicitRoleId || getCurrentRole();
    if (!roleId || !rawBundle) return null;

    const schedule = rawBundle.scheduleResult;
    const queue = schedule.queue || [];
    const completed = rawBundle.completedAircraft || [];
    const alerts = rawBundle.alerts || [];
    const datasetMeta = rawBundle.datasetMeta;
    const runwayStatus = schedule.runwayState.status;
    const totalScenarioCount = queue.length + completed.length;

    if (roleId === "atc") {
      const airborne = queue.filter(function (ac) { return ac.operation === "Landing"; });
      const ground = queue.filter(function (ac) { return ac.operation === "Takeoff"; });
      const critical = queue.filter(function (ac) { return ac.urgency.level === "critical"; });
      const lowest = airborne
        .slice()
        .sort(function (a, b) { return a.remainingEnduranceMinutes - b.remainingEnduranceMinutes; })[0] || null;

      const avgCurrent = queue.length
        ? Math.round(queue.reduce(function (s, a) { return s + a.currentWaitingMinutes; }, 0) / queue.length)
        : 0;
      const avgProjected = queue.length
        ? Math.round(queue.reduce(function (s, a) { return s + a.projectedTotalWaitMinutes; }, 0) / queue.length)
        : 0;

      const projectAtcFlight = function (ac) {
        return {
          id: ac.id,
          airline: ac.airline,
          model: ac.model,
          size: ac.size,
          operation: ac.operation,
          status: ac.status,
          recommendedRank: ac.recommendedRank,
          remainingEnduranceMinutes: ac.remainingEnduranceMinutes,
          currentWaitingMinutes: ac.currentWaitingMinutes,
          estimatedAdditionalWaitMinutes: ac.estimatedAdditionalWaitMinutes,
          projectedTotalWaitMinutes: ac.projectedTotalWaitMinutes,
          occupancyMinutes: ac.occupancyMinutes,
          urgency: { level: ac.urgency.level, label: ac.urgency.label, color: ac.urgency.color },
          recommendationReason: ac.recommendationReason
        };
      };

      return {
        roleId: "atc",
        datasetMeta: datasetMeta,
        runwayStatus: runwayStatus,
        separationMinutes: schedule.config.separationMinutes,
        kpis: {
          activeCount: queue.length,
          completedCount: completed.length,
          totalScenarioCount: totalScenarioCount,
          landingCount: airborne.length,
          takeoffCount: ground.length,
          criticalCount: critical.length,
          avgCurrentWaitMinutes: avgCurrent,
          avgProjectedTotalWaitMinutes: avgProjected,
          lowestEnduranceFlightId: lowest ? lowest.id : null,
          lowestEnduranceMinutes: lowest ? lowest.remainingEnduranceMinutes : null
        },
        nextOperation: queue[0] ? projectAtcFlight(queue[0]) : null,
        upcomingFive: queue.slice(0, 5).map(projectAtcFlight),
        fullActiveQueue: queue.map(projectAtcFlight),
        operationalAlerts: alerts.map(function (a) {
          return {
            id: a.id,
            severity: a.severity,
            flightId: a.flightId,
            title: a.title,
            reason: a.reason,
            timestamp: a.timestamp,
            acknowledged: a.acknowledged
          };
        }),
        completedFlights: sanitizeCompletedForAtc(completed)
      };
    }

    if (roleId === "manager") {
      const comparison = rawBundle.comparison;
      const smart = comparison.smartRunway;
      const airborne = queue.filter(function (ac) { return ac.operation === "Landing"; });
      const ground = queue.filter(function (ac) { return ac.operation === "Takeoff"; });
      const criticalCount = queue.filter(function (ac) { return ac.urgency.level === "critical"; }).length;
      const warningCount = queue.filter(function (ac) { return ac.urgency.level === "warning"; }).length;
      const normalCount = queue.length - criticalCount - warningCount;

      const avgCompletedWait = completed.length
        ? Math.round(completed.reduce(function (s, c) { return s + c.totalWaitingMinutes; }, 0) / completed.length)
        : 0;

      return {
        roleId: "manager",
        datasetMeta: datasetMeta,
        runwayStatus: runwayStatus,
        kpis: {
          activeCount: queue.length,
          completedCount: completed.length,
          totalScenarioCount: totalScenarioCount,
          landingCount: airborne.length,
          takeoffCount: ground.length,
          avgCurrentWaitMinutes: smart.avgCurrentWaitMinutes,
          avgEstAddWaitMinutes: smart.avgEstAddWaitMinutes,
          avgProjectedTotalWaitMinutes: smart.avgProjectedTotalWaitMinutes,
          maxProjectedTotalWaitMinutes: smart.maxProjectedTotalWaitMinutes,
          avgCompletedWaitMinutes: avgCompletedWait,
          simulatedUtilizationPct: smart.simulatedUtilizationPct,
          totalHorizonMinutes: schedule.feasibility.totalHorizonMinutes
        },
        urgencyDistribution: {
          critical: criticalCount,
          warning: warningCount,
          normal: normalCount
        },
        sizeDistribution: [
          { size: "Small", occupancyMinutes: 2, count: queue.filter(function (a) { return a.size === "Small"; }).length },
          { size: "Medium", occupancyMinutes: 3, count: queue.filter(function (a) { return a.size === "Medium"; }).length },
          { size: "Large", occupancyMinutes: 4, count: queue.filter(function (a) { return a.size === "Large"; }).length }
        ],
        slotDelays: queue.map(function (ac) {
          return {
            rank: ac.recommendedRank,
            size: ac.size,
            operation: ac.operation,
            occupancyMinutes: ac.occupancyMinutes,
            currentWaitingMinutes: ac.currentWaitingMinutes,
            estimatedAdditionalWaitMinutes: ac.estimatedAdditionalWaitMinutes,
            projectedTotalWaitMinutes: ac.projectedTotalWaitMinutes
          };
        }),
        comparison: comparison,
        completedFlights: sanitizeCompletedForManager(completed)
      };
    }

    if (roleId === "emergency") {
      const projectEmergencyFlight = function (ac) {
        return {
          id: ac.id,
          airline: ac.airline,
          model: ac.model,
          size: ac.size,
          operation: ac.operation,
          status: ac.status,
          remainingEnduranceMinutes: ac.remainingEnduranceMinutes,
          currentWaitingMinutes: ac.currentWaitingMinutes,
          estimatedAdditionalWaitMinutes: ac.estimatedAdditionalWaitMinutes,
          enduranceMarginMinutes: ac.enduranceMarginMinutes,
          urgency: { level: ac.urgency.level, label: ac.urgency.label, color: ac.urgency.color },
          warningReason: ac.recommendationReason
        };
      };

      const airborne = queue
        .filter(function (ac) { return ac.operation === "Landing" && typeof ac.remainingEnduranceMinutes === "number"; })
        .sort(function (a, b) { return a.enduranceMarginMinutes - b.enduranceMarginMinutes; });

      const criticalList = airborne.filter(function (ac) { return ac.urgency.level === "critical"; });
      const warningList = airborne.filter(function (ac) { return ac.urgency.level === "warning"; });
      const urgentAlerts = alerts.filter(function (a) { return a.severity === "critical" || a.severity === "warning"; });
      const completedEmergency = sanitizeCompletedForEmergency(completed);

      return {
        roleId: "emergency",
        datasetMeta: datasetMeta,
        runwayStatus: runwayStatus,
        reserveMinutes: schedule.config.reserveMinutes,
        kpis: {
          criticalCount: criticalList.length,
          warningCount: warningList.length,
          activeAirborneCount: airborne.length,
          activeUrgentAlertCount: urgentAlerts.length,
          completedEmergencyCount: completedEmergency.length,
          mostUrgent: airborne[0] ? projectEmergencyFlight(airborne[0]) : null
        },
        criticalAircraft: criticalList.map(projectEmergencyFlight),
        warningAircraft: warningList.map(projectEmergencyFlight),
        airborneEnduranceList: airborne.map(projectEmergencyFlight),
        emergencyAlerts: alerts.filter(function (a) {
          return a.severity === "critical" || a.severity === "warning" || a.severity === "info";
        }).map(function (a) {
          return {
            id: a.id,
            severity: a.severity,
            flightId: a.flightId,
            title: a.title,
            reason: a.reason,
            remainingEnduranceMinutes: a.remainingEnduranceMinutes,
            estimatedAdditionalWaitMinutes: a.estimatedAdditionalWaitMinutes,
            enduranceMarginMinutes: a.enduranceMarginMinutes,
            timestamp: a.timestamp,
            acknowledged: a.acknowledged
          };
        }),
        completedFlights: completedEmergency
      };
    }

    return null;
  }

  const AuthModule = {
    rolePermissions: rolePermissions,
    getRoles: function () {
      return ROLES;
    },
    getRoleConfig: function (roleId) {
      return ROLES[roleId] || null;
    },
    getDemoCredentials: function (roleId) {
      const role = ROLES[roleId];
      if (!role) return null;
      return {
        username: role.username,
        password: role.password
      };
    },
    getCurrentRole: getCurrentRole,
    hasPermission: hasPermission,
    validateRoleAccess: validateRoleAccess,
    canAccessView: function (roleId, viewName) {
      return validateRoleAccess(viewName, roleId);
    },
    filterDataForRole: filterDataForRole,
    getSession: getSession,

    authenticate: function (username, password) {
      const normalizedUser = (username || "").trim().toLowerCase();
      const rawPass = password || "";

      if (!normalizedUser || !rawPass) {
        return {
          ok: false,
          error: "Please enter both username and password."
        };
      }

      let matchedRole = null;
      Object.keys(ROLES).some(function (key) {
        const candidate = ROLES[key];
        if (candidate.username === normalizedUser && candidate.password === rawPass) {
          matchedRole = candidate;
          return true;
        }
        return false;
      });

      if (!matchedRole) {
        return {
          ok: false,
          error: "Invalid credentials. Select a demo role or check your username and password."
        };
      }

      const session = {
        roleId: matchedRole.id,
        username: matchedRole.username,
        roleCode: matchedRole.code,
        roleName: matchedRole.name,
        badgeClass: matchedRole.badgeClass,
        defaultView: matchedRole.defaultView,
        operatorName: matchedRole.defaultCallsign,
        loggedInAt: new Date().toISOString()
      };

      try {
        global.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } catch (err) {
        // Ignore storage errors
      }

      return {
        ok: true,
        session: session
      };
    },

    logout: function () {
      try {
        global.localStorage.removeItem(SESSION_KEY);
      } catch (err) {
        // Ignore storage errors
      }
    }
  };

  global.SmartRunway = global.SmartRunway || {};
  global.SmartRunway.Auth = AuthModule;
  global.SmartRunway.Permissions = {
    rolePermissions: rolePermissions,
    getCurrentRole: getCurrentRole,
    hasPermission: hasPermission,
    filterDataForRole: filterDataForRole,
    validateRoleAccess: validateRoleAccess
  };
})(window);
