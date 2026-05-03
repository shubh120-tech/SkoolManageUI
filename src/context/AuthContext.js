import React, { createContext, useContext, useState, useEffect } from 'react';
import { accessApi, authApi, decodeToken, staffApi } from '../lib/api';
import {
  mergePermissions,
  normalizeJwtRole,
  normalizeUserPermissions,
  parsePermissionsApiPayload,
} from '../lib/permissions';

const AuthContext = createContext(null);

let logoutTimer = null;

const scheduleLogout = (token, logout) => {
  if (logoutTimer) {
    clearTimeout(logoutTimer);
    logoutTimer = null;
  }
  if (!token) return;

  const decoded = decodeToken(token);
  const exp = decoded?.exp;
  if (!exp) return;

  const msUntilExpiry = exp * 1000 - Date.now();
  if (msUntilExpiry <= 0) {
    logout();
    return;
  }

  logoutTimer = setTimeout(() => {
    logout();
  }, msUntilExpiry);
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const hydrateProfile = async () => {
    try {
      const res = await authApi.getProfile();
      const raw = res?.data ?? res?.Data ?? res;
      const fullName =
        raw?.fullName ??
        raw?.FullName ??
        raw?.name ??
        raw?.Name ??
        '';
      const email = raw?.email ?? raw?.Email ?? '';
      if (fullName) localStorage.setItem('full_name', String(fullName));
      if (email) localStorage.setItem('email', String(email));

      /**
       * Permission model (RBAC):
       * 1) If /auth/me returns effectivePermissions / EffectivePermissions — treat as full list (best).
       * 2) Else if user has assignedRoleId and GET /access/roles/{id}/permissions succeeds — that list is the
       *    source of truth; merge profile + /auth/permissions + /staff/{id}/permissions on top, but do NOT
       *    start from stale JWT/localStorage (those often lack role grants and hide the real template).
       * 3) Else — merge new slices onto token/storage as before.
       */
      const token = localStorage.getItem('access_token');
      const decoded = token ? decodeToken(token) : null;
      const assignedRoleId =
        raw?.roleId ??
        raw?.RoleId ??
        raw?.assignedRoleId ??
        raw?.AssignedRoleId ??
        decoded?.roleId ??
        decoded?.RoleId ??
        decoded?.assigned_role_id ??
        null;
      const hasAssignedRoleId =
        assignedRoleId != null && String(assignedRoleId).trim() !== '';

      const fromProfile = normalizeUserPermissions(raw, null);

      let fromAuthParsed = [];
      try {
        const pr = await authApi.getMyPermissions();
        fromAuthParsed = parsePermissionsApiPayload(pr);
      } catch {
        /* Optional endpoint */
      }

      let fromRole = [];
      if (hasAssignedRoleId) {
        try {
          const rr = await accessApi.getRolePermissions(String(assignedRoleId).trim());
          fromRole = parsePermissionsApiPayload(rr);
        } catch {
          /* 403 until backend allows “read own role permissions” for school users */
        }
      }

      const staffId = raw?.staffId ?? raw?.StaffId ?? raw?.staff_id;
      let fromStaff = [];
      if (staffId != null && String(staffId).trim() !== '') {
        try {
          const sr = await staffApi.getStaffPermissions(String(staffId).trim());
          fromStaff = parsePermissionsApiPayload(sr);
        } catch {
          /* Forbidden or missing staff */
        }
      }

      const effectiveFromMe = parsePermissionsApiPayload({
        success: true,
        data: raw?.effectivePermissions ?? raw?.EffectivePermissions,
      });

      const supplemental = mergePermissions(
        [],
        ...(fromProfile.length > 0 ? [fromProfile] : []),
        ...(fromAuthParsed.length > 0 ? [fromAuthParsed] : []),
        ...(fromStaff.length > 0 ? [fromStaff] : []),
      );

      setUser((prev) => {
        if (!prev) return prev;
        const sf = raw?.schoolFeatures ?? raw?.SchoolFeatures;
        const profileRole = raw?.role ?? raw?.Role;
        const profileRoleName = raw?.roleName ?? raw?.RoleName;
        const basePrev = Array.isArray(prev.perm) ? prev.perm : [];

        let perm = basePrev;
        if (effectiveFromMe.length > 0) {
          perm = mergePermissions([], effectiveFromMe, supplemental);
        } else if (hasAssignedRoleId && fromRole.length > 0) {
          perm = mergePermissions([], fromRole, supplemental);
        } else if (supplemental.length > 0) {
          perm = mergePermissions(basePrev, supplemental);
        }

        if (
          effectiveFromMe.length > 0 ||
          (hasAssignedRoleId && fromRole.length > 0) ||
          supplemental.length > 0
        ) {
          try {
            localStorage.setItem('permissions', JSON.stringify(perm));
          } catch {
            /* ignore quota */
          }
        }
        return {
          ...prev,
          fullName: prev.fullName || fullName || prev.FullName || prev.name,
          email: prev.email || email || prev.Email,
          ...(sf && typeof sf === 'object' ? { schoolFeatures: sf } : {}),
          ...(profileRole != null && String(profileRole).trim() !== ''
            ? { role: String(profileRole).trim() }
            : {}),
          ...(profileRoleName != null && String(profileRoleName).trim() !== ''
            ? { roleName: String(profileRoleName).trim() }
            : {}),
          ...(assignedRoleId != null && String(assignedRoleId).trim() !== ''
            ? { assignedRoleId: String(assignedRoleId).trim() }
            : {}),
          perm,
          permissions: perm,
        };
      });
    } catch {
      // If profile fails, keep token-based user.
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token) {
      const decoded = decodeToken(token);
      if (decoded) {
        const stored = localStorage.getItem('permissions');
        let storedParsed = null;
        try {
          storedParsed = stored ? JSON.parse(stored) : null;
        } catch {
          storedParsed = null;
        }
        const fromToken = normalizeUserPermissions(decoded, null);
        const fromStored = Array.isArray(storedParsed) ? storedParsed : [];
        const perm = mergePermissions(fromToken, fromStored);
        const role = normalizeJwtRole(decoded) || decoded.role || decoded.Role || '';
        const storedName = localStorage.getItem('full_name') || '';
        const storedEmail = localStorage.getItem('email') || '';
        setUser({
          ...decoded,
          role,
          perm,
          permissions: perm,
          fullName:
            decoded?.fullName ||
            decoded?.FullName ||
            decoded?.name ||
            storedName ||
            '',
          email: decoded?.email || decoded?.Email || storedEmail || '',
        });
        scheduleLogout(token, () => {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('role');
          localStorage.removeItem('permissions');
          localStorage.removeItem('full_name');
          localStorage.removeItem('email');
          setUser(null);
        });
        // Hydrate name/email from profile for header display.
        hydrateProfile();
      } else {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('role');
        localStorage.removeItem('permissions');
        localStorage.removeItem('full_name');
        localStorage.removeItem('email');
      }
    }
    setLoading(false);
  }, []);

  const login = (accessToken, refreshToken, roleFromApi, permissions) => {
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('refresh_token', refreshToken);
    if (roleFromApi != null) {
      localStorage.setItem('role', typeof roleFromApi === 'string' ? roleFromApi : JSON.stringify(roleFromApi));
    }
    if (permissions != null) {
      localStorage.setItem('permissions', Array.isArray(permissions) ? JSON.stringify(permissions) : permissions);
    }
    const decoded = decodeToken(accessToken);
    const fromToken = normalizeUserPermissions(decoded, null);
    const fromApi = Array.isArray(permissions) ? permissions : permissions ? [permissions] : [];
    const permArray = mergePermissions(fromToken, fromApi);
    const role = normalizeJwtRole(decoded) || (typeof roleFromApi === 'string' ? roleFromApi : '') || '';
    if (decoded) {
      const storedName = localStorage.getItem('full_name') || '';
      const storedEmail = localStorage.getItem('email') || '';
      setUser({
        ...decoded,
        role,
        perm: permArray,
        permissions: permArray,
        fullName:
          decoded?.fullName ||
          decoded?.FullName ||
          decoded?.name ||
          storedName ||
          '',
        email: decoded?.email || decoded?.Email || storedEmail || '',
      });
      scheduleLogout(accessToken, () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('role');
        localStorage.removeItem('permissions');
        localStorage.removeItem('full_name');
        localStorage.removeItem('email');
        setUser(null);
      });
      hydrateProfile();
    } else {
      setUser(null);
    }
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('role');
    localStorage.removeItem('permissions');
    localStorage.removeItem('full_name');
    localStorage.removeItem('email');
    setUser(null);
  };

  const hasPermission = (permission) => {
    if (!user || !user.perm) return false;
    const need = String(permission).trim();
    if (!need) return false;
    const list = user.perm;
    if (list.includes(need)) return true;
    const lower = need.toLowerCase();
    return list.some((p) => String(p).trim().toLowerCase() === lower);
  };

  const hasSchoolFeature = (featureKey) => {
    if (!user?.schoolFeatures || !featureKey) return false;
    const m = user.schoolFeatures;
    return m[featureKey] === true;
  };

  const value = {
    user,
    loading,
    login,
    logout,
    hasPermission,
    hasSchoolFeature,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
