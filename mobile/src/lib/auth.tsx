import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, request, setAuthToken, setSessionEndedHandler } from '@/lib/api';
import { clearSession, loadSession, saveSession } from '@/lib/session-storage';
import type { VendorUser } from '@/lib/types';

export type Permission =
  | 'DASHBOARD_ACCESS'
  | 'ORDER_ACCESS'
  | 'FINANCE_ACCESS'
  | 'TICKETS_ACCESS'
  | 'REMARKS_ACCESS'
  | 'DELIVERY_CHARGES_ACCESS';

type AuthValue = {
  user: VendorUser | null;
  ready: boolean;
  isOwner: boolean;
  can: (permission: Permission) => boolean;
  /** True once the staff permission list has been fetched (or failed). */
  permissionsReady: boolean;
  /** Set when /staff/me could not be reached; the app cannot tell "no
   *  permissions" apart from "could not load permissions" without it. */
  permissionsError: string | null;
  reloadPermissions: () => Promise<void>;
  login: (email: string, password: string, beforeEnter?: () => Promise<void>) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

const isVendorSide = (user: VendorUser) => user.roles.includes('vendor') || user.roles.includes('vendor_staff');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<VendorUser | null>(null);
  const [staffPermissions, setStaffPermissions] = useState<string[]>([]);
  const [permissionsReady, setPermissionsReady] = useState(false);
  const [permissionsError, setPermissionsError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const endSession = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    setStaffPermissions([]);
    setPermissionsError(null);
    setPermissionsReady(false);
    await clearSession();
  }, []);

  const loadPermissions = useCallback(async (account: VendorUser) => {
    if (account.roles.includes('vendor')) {
      setStaffPermissions([]);
      setPermissionsError(null);
      setPermissionsReady(true);
      return;
    }
    setPermissionsError(null);
    try {
      const response = await request<{ data: { permissions: string[] } }>('/staff/me');
      setStaffPermissions(response.data.permissions);
    } catch {
      // One retry: a flaky connection at launch must not leave a staff member
      // with every feature hidden and no explanation for it.
      try {
        const response = await request<{ data: { permissions: string[] } }>('/staff/me');
        setStaffPermissions(response.data.permissions);
      } catch (retryError) {
        setPermissionsError((retryError as Error).message);
        throw retryError;
      }
    } finally {
      setPermissionsReady(true);
    }
  }, []);

  const reloadPermissions = useCallback(async () => {
    if (!user || user.roles.includes('vendor')) return;
    try {
      await loadPermissions(user);
    } catch {
      // Surfaced through permissionsError.
    }
  }, [user, loadPermissions]);

  useEffect(() => {
    setSessionEndedHandler(endSession);
    loadSession()
      .then((session) => {
        if (!session) return;
        setAuthToken(session.token);
        setUser(session.user);
        // Confirms the saved token still works (a 401 ends the session) and picks up
        // name or role changes made since login. /me answers with the bare profile.
        request<Pick<VendorUser, 'id' | 'fullName' | 'roles'> & { email: string | null }>('/me')
          .then(async (profile) => {
            // Skip if the user logged out (or in again) while this was in flight.
            if ((await loadSession())?.token !== session.token || profile.id !== session.user.id) return;
            if (!isVendorSide({ ...session.user, roles: profile.roles })) return endSession();
            const fresh: VendorUser = {
              ...session.user,
              fullName: profile.fullName,
              email: profile.email ?? session.user.email,
              roles: profile.roles,
            };
            setUser(fresh);
            await saveSession(session.token, fresh);
          })
          .catch(() => {});
        loadPermissions(session.user).catch(() => {});
      })
      .finally(() => setReady(true));
    return () => setSessionEndedHandler(null);
  }, [endSession, loadPermissions]);

  const login = useCallback(
    async (email: string, password: string, beforeEnter?: () => Promise<void>) => {
      // Bearer mode leaves browser cookies alone, the same way the rider app signs in.
      const response = await request<{ data: VendorUser; accessToken: string }>('/auth/login', {
        method: 'POST',
        headers: { 'X-Auth-Mode': 'bearer' },
        body: { email, password },
      });
      if (!isVendorSide(response.data)) {
        throw new ApiError('This app is for vendor accounts only.');
      }
      if (response.data.mustChangePassword) {
        throw new ApiError('Please set a new password on the web portal first, then log in here.');
      }
      // Run the entrance animation before persisting anything, so a failure
      // here can't leave a saved token with no signed-in user behind it.
      await beforeEnter?.();
      setAuthToken(response.accessToken);
      try {
        await saveSession(response.accessToken, response.data);
      } catch (error) {
        setAuthToken(null);
        throw error;
      }
      await loadPermissions(response.data).catch(() => {});
      setUser(response.data);
    },
    [loadPermissions],
  );

  const logout = useCallback(async () => {
    await request('/auth/logout', { method: 'POST' }).catch(() => {});
    await endSession();
  }, [endSession]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      // The server revokes the old token here and returns a replacement.
      const response = await request<{ accessToken?: string }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      if (response.accessToken && user) {
        setAuthToken(response.accessToken);
        await saveSession(response.accessToken, user);
      }
    },
    [user],
  );

  const isOwner = Boolean(user?.roles.includes('vendor'));
  const can = useCallback(
    (permission: Permission) => isOwner || staffPermissions.includes(permission),
    [isOwner, staffPermissions],
  );

  const value = useMemo(
    () => ({
      user,
      ready,
      isOwner,
      can,
      permissionsReady,
      permissionsError,
      reloadPermissions,
      login,
      logout,
      changePassword,
    }),
    [user, ready, isOwner, can, permissionsReady, permissionsError, reloadPermissions, login, logout, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
