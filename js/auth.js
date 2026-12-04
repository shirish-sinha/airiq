(function (global) {
  "use strict";

  const SESSION_KEY = "smartrunway_session_v1";

  const ROLES = {
    atc: {
      id: "atc",
      username: "atc",
      password: "atc123",
      code: "ATC",
      name: "Air Traffic Controller",
      defaultCallsign: "TOWER-01",
      badgeClass: "badge-sky",
      defaultView: "atc-dashboard",
      allowedViews: ["atc-dashboard", "queue", "simulator"],
      subtitle: "Priority queue sequencing, waiting-time monitoring, and runway status."
    },
    manager: {
      id: "manager",
      username: "manager",
      password: "manager123",
      code: "OPS",
      name: "Airport Operations Manager",
      defaultCallsign: "OPS-MGR",
      badgeClass: "badge-green",
      defaultView: "manager-dashboard",
      allowedViews: ["manager-dashboard", "queue", "simulator"],
      subtitle: "Overall aircraft statistics, average waiting times, and runway utilization."
    },
    emergency: {
      id: "emergency",
      username: "emergency",
      password: "emergency123",
      code: "EMO",
      name: "Emergency Operations Officer",
      defaultCallsign: "EMERG-01",
      badgeClass: "badge-amber",
      defaultView: "emergency-dashboard",
      allowedViews: ["emergency-dashboard", "alerts", "simulator"],
      subtitle: "Critical aircraft watch, urgency monitoring, and emergency alert history."
    }
  };

  const AuthModule = {
    getRoles: function () {
      return ROLES;
    },

    getRoleConfig: function (roleId) {
      return ROLES[roleId] || null;
    },

    canAccessView: function (roleId, viewName) {
      const role = ROLES[roleId];
      if (!role) return false;
      return role.allowedViews.indexOf(viewName) !== -1;
    },

    getSession: function () {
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
    },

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
          error: "Invalid credentials. Check your demo username and password."
        };
      }

      const session = {
        roleId: matchedRole.id,
        username: matchedRole.username,
        roleCode: matchedRole.code,
        roleName: matchedRole.name,
        badgeClass: matchedRole.badgeClass,
        defaultView: matchedRole.defaultView,
        subtitle: matchedRole.subtitle,
        operatorName: matchedRole.defaultCallsign,
        loggedInAt: new Date().toISOString()
      };

      try {
        global.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } catch (err) {
        // Ignore storage errors in restricted environments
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
})(window);
