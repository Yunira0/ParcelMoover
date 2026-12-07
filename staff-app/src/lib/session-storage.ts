import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { Section, StaffUser } from '@/lib/user';

const TOKEN_KEY = 'staffToken';
const USER_KEY = 'staffUser';
const SECTION_KEY = 'staffSection';

// SecureStore has no web implementation; the browser build is only a dev preview.
const store = Platform.OS === 'web'
  ? {
      get: async (key: string) => localStorage.getItem(key),
      set: async (key: string, value: string) => localStorage.setItem(key, value),
      remove: async (key: string) => localStorage.removeItem(key),
    }
  : {
      get: (key: string) => SecureStore.getItemAsync(key),
      set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
      remove: (key: string) => SecureStore.deleteItemAsync(key),
    };

export async function loadSession(): Promise<{ token: string; user: StaffUser; section: Section | null } | null> {
  const [token, user, section] = await Promise.all([store.get(TOKEN_KEY), store.get(USER_KEY), store.get(SECTION_KEY)]);
  if (!token || !user) return null;
  try {
    return { token, user: JSON.parse(user), section: section as Section | null };
  } catch {
    return null;
  }
}

export async function saveSession(token: string, user: StaffUser) {
  await Promise.all([store.set(TOKEN_KEY, token), store.set(USER_KEY, JSON.stringify(user))]);
}

/** The section the user last had open, so the app reopens there. */
export async function saveSection(section: Section) {
  await store.set(SECTION_KEY, section);
}

export async function clearSession() {
  await Promise.all([store.remove(TOKEN_KEY), store.remove(USER_KEY), store.remove(SECTION_KEY)]);
}
