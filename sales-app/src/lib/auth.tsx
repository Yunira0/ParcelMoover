import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, request, setAuthToken, setSessionEndedHandler } from '@/lib/api';
import { clearSession, loadSession, saveSession } from '@/lib/session-storage';
import type { SalesUser } from '@/lib/types';

type AuthValue = {
  user: SalesUser | null;
  ready: boolean;
  login: (email: string, password: string, beforeEnter?: () => Promise<void>) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

const isSales = (roles: string[]) => roles.includes('sales');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SalesUser | null>(null);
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
        // Confirms the saved token still works (a 401 ends the session) and picks up
        // name or role changes made since login.
        request<Pick<SalesUser, 'id' | 'fullName' | 'roles'> & { email: string | null }>('/me')
          .then(async (profile) => {
            if ((await loadSession())?.token !== session.token || profile.id !== session.user.id) return;
            if (!isSales(profile.roles)) return endSession();
            const fresh: SalesUser = {
              ...session.user,
              fullName: profile.fullName,
              email: profile.email ?? session.user.email,
              roles: profile.roles,
            };
            setUser(fresh);
            await saveSession(session.token, fresh);
          })
          .catch(() => {});
      })
      .finally(() => setReady(true));
    return () => setSessionEndedHandler(null);
  }, [endSession]);

  const login = useCallback(async (email: string, password: string, beforeEnter?: () => Promise<void>) => {
    const response = await request<{ data: SalesUser; accessToken: string }>('/auth/login', {
      method: 'POST',
      headers: { 'X-Auth-Mode': 'bearer' },
      body: { email, password },
    });
    if (!isSales(response.data.roles)) {
      throw new ApiError('This app is for sales accounts only.');
    }
    if (response.data.mustChangePassword) {
      throw new ApiError('Please set a new password on the web portal first, then log in here.');
    }
    await beforeEnter?.();
    setAuthToken(response.accessToken);
    try {
      await saveSession(response.accessToken, response.data);
    } catch (error) {
      setAuthToken(null);
      throw error;
    }
    setUser(response.data);
  }, []);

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

  const value = useMemo(
    () => ({ user, ready, login, logout, changePassword }),
    [user, ready, login, logout, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
