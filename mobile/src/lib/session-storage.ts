import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { VendorUser } from '@/lib/types';

const TOKEN_KEY = 'vendorToken';
const USER_KEY = 'vendorUser';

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

export async function loadSession(): Promise<{ token: string; user: VendorUser } | null> {
  const [token, user] = await Promise.all([store.get(TOKEN_KEY), store.get(USER_KEY)]);
  if (!token || !user) return null;
  try {
    return { token, user: JSON.parse(user) };
  } catch {
    return null;
  }
}

export async function saveSession(token: string, user: VendorUser) {
  await Promise.all([store.set(TOKEN_KEY, token), store.set(USER_KEY, JSON.stringify(user))]);
}

export async function clearSession() {
  await Promise.all([store.remove(TOKEN_KEY), store.remove(USER_KEY)]);
}
