import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, request, setAuthToken, setSessionEndedHandler } from '@/lib/api';
import { clearSession, loadSession, saveSection, saveSession } from '@/lib/session-storage';
import { sectionsFor, type Section, type StaffUser } from '@/lib/user';

type AuthValue = {
  user: StaffUser | null;
  ready: boolean;
  /** Every section this account's roles open, first one is the default. */
  sections: Section[];
  section: Section | null;
  switchSection: (section: Section) => void;
  login: (email: string, password: string, beforeEnter?: () => Promise<void>) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [picked, setPicked] = useState<Section | null>(null);
  const [ready, setReady] = useState(false);

  const endSession = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    setPicked(null);
    await clearSession();
  }, []);

  useEffect(() => {
    setSessionEndedHandler(endSession);
    loadSession()
      .then((session) => {
        if (!session) return;
        setAuthToken(session.token);
        setUser(session.user);
        setPicked(session.section);
        // Confirms the token still works (a 401 ends the session) and picks up role changes.
        request<Pick<StaffUser, 'id' | 'fullName' | 'roles'> & { email: string | null }>('/me')
          .then(async (profile) => {
            if ((await loadSession())?.token !== session.token || profile.id !== session.user.id) return;
            if (sectionsFor(profile.roles).length === 0) return endSession();
            const fresh: StaffUser = {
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
    const response = await request<{ data: StaffUser; accessToken: string }>('/auth/login', {
      method: 'POST',
      headers: { 'X-Auth-Mode': 'bearer' },
      body: { email, password },
    });
    if (sectionsFor(response.data.roles).length === 0) {
      // Close the session the server just opened, since this app won't use it.
      request('/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${response.accessToken}` } }).catch(() => {});
      throw new ApiError(
        response.data.roles.some((role) => role === 'vendor' || role === 'vendor_staff')
          ? 'This app is for Parcel Moover staff. Vendors use the Parcel Moover vendor app.'
          : 'This account has no rider, hub or sales access.',
      );
    }
    await beforeEnter?.();
    setAuthToken(response.accessToken);
    try {
      await saveSession(response.accessToken, response.data);
    } catch (error) {
      setAuthToken(null);
      throw error;
    }
    setPicked(null);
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

  const sections = useMemo(() => (user ? sectionsFor(user.roles) : []), [user]);
  // A saved section the account no longer has falls back to its first one.
  const section = picked && sections.includes(picked) ? picked : (sections[0] ?? null);

  const switchSection = useCallback((next: Section) => {
    setPicked(next);
    saveSection(next).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ user, ready, sections, section, switchSection, login, logout, changePassword }),
    [user, ready, sections, section, switchSection, login, logout, changePassword],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
