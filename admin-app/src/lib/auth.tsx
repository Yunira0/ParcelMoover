import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, request, setAuthToken, setSessionEndedHandler } from '@/lib/api';
import { clearSession, loadSession, saveSession } from '@/lib/session-storage';
import type { AdminUser } from '@/lib/types';

type AuthValue = {
  user: AdminUser | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

const ADMIN_ROLES = ['admin', 'super_admin'];

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [ready, setReady] = useState(false);

  const endSession = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    await clearSession();
  }, []);

  useEffect(() => {
    setSessionEndedHandler(endSession);
    loadSession()
      .then((session) => {
        if (!session) return;
        setAuthToken(session.token);
        setUser(session.user);
        // A 401 here (revoked or deactivated) ends the session.
        request('/me').catch(() => {});
      })
      .finally(() => setReady(true));
    return () => setSessionEndedHandler(null);
  }, [endSession]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await request<{ data: AdminUser; accessToken: string }>('/auth/login', {
      method: 'POST',
      headers: { 'X-Auth-Mode': 'bearer' },
      body: { email, password },
    });
    if (!response.data.roles.some((role) => ADMIN_ROLES.includes(role))) throw new ApiError('This app is for hub admins only.');
    setAuthToken(response.accessToken);
    await saveSession(response.accessToken, response.data);
    setUser(response.data);
  }, []);

  const logout = useCallback(async () => {
    await request('/auth/logout', { method: 'POST' }).catch(() => {});
    await endSession();
  }, [endSession]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      // The server revokes the old token and returns a new one.
      const response = await request<{ accessToken?: string }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      if (!user) return;
      const next = { ...user, mustChangePassword: false };
      if (response.accessToken) {
        setAuthToken(response.accessToken);
        await saveSession(response.accessToken, next);
      }
      setUser(next);
    },
    [user],
  );

  const value = useMemo(() => ({ user, ready, login, logout, changePassword }), [user, ready, login, logout, changePassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
