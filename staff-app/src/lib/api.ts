import Constants from 'expo-constants';
import { Platform } from 'react-native';

// The server counts app users per platform and version from these.
const APP_HEADERS = { 'X-App-Platform': Platform.OS, 'X-App-Version': Constants.expoConfig?.version ?? '0.0.0' };

// The browser preview uses the API on whichever host served the page, so the
// same preview works on this computer and on a phone on the same Wi-Fi.
const previewApi = __DEV__ && Platform.OS === 'web' && typeof location !== 'undefined' ? `http://${location.hostname}:${process.env.EXPO_PUBLIC_API_PORT ?? 3000}/api` : null;

export const API_URL = (previewApi ?? process.env.EXPO_PUBLIC_API_URL ?? (__DEV__ ? 'http://localhost:3000/api' : 'https://portal.parcelmoover.com/api')).replace(/\/$/, '');
export const PORTAL_URL = (process.env.EXPO_PUBLIC_PORTAL_URL ?? 'https://portal.parcelmoover.com').replace(/\/$/, '');

const TIMEOUT_MS = 20000;

export type FieldError = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
    readonly errors?: FieldError[],
  ) {
    super(message);
  }
}

let authToken: string | null = null;
let onSessionEnded: (() => void) | null = null;

export const setAuthToken = (token: string | null) => {
  authToken = token;
};
export const authHeaders = (): Record<string, string> => (authToken ? { Authorization: `Bearer ${authToken}` } : {});
export const setSessionEndedHandler = (handler: (() => void) | null) => {
  onSessionEnded = handler;
};

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  params?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const query = Object.entries(options.params ?? {})
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  // The caller's signal (screen unmount, filter change) has to cancel the
  // request too. Keep the handler so it can be removed instead of leaking on
  // every request that carries a long-lived signal.
  const onCallerAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onCallerAbort);

  // Multipart bodies set their own Content-Type, including the boundary.
  const isForm = options.body instanceof FormData;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}${query ? `?${query}` : ''}`, {
      method: options.method ?? 'GET',
      signal: controller.signal,
      headers: {
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...APP_HEADERS,
        ...authHeaders(),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
    });
  } catch {
    if (options.signal?.aborted) throw new ApiError('Request cancelled.');
    throw new ApiError(
      timedOut
        ? 'Parcel Moover took too long to respond. Please try again.'
        : 'Could not reach Parcel Moover. Check your connection and try again.',
    );
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onCallerAbort);
  }

  const payload = await response.json().catch(() => null);
  if (response.ok) return payload as T;

  const message: string = payload?.message ?? 'Something went wrong. Please try again.';
  // A forced password change is handled by its own screen, so only a 401 ends the session.
  if (path !== '/auth/login' && response.status === 401) onSessionEnded?.();
  throw new ApiError(message, response.status, payload?.code, payload?.errors);
}
