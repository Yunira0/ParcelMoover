import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

export function useFetch<T>(fetcher: (signal: AbortSignal) => Promise<T>, options: { enabled?: boolean } = {}) {
  const enabled = options.enabled ?? true;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    latest.current?.abort();
    const controller = new AbortController();
    latest.current = controller;
    try {
      const result = await fetcher(controller.signal);
      if (controller.signal.aborted) return;
      setData(result);
      setError(null);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [fetcher]);

  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    reload();
    return () => latest.current?.abort();
  }, [enabled, reload]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    reload();
  }, [reload]);

  // Exposed so a screen can show a change immediately (e.g. a Switch) instead
  // of waiting for the round trip, then confirm or roll back with reload().
  return { data, error, loading, refreshing, refresh, reload, setData };
}

type ListPage<T> = { data: T[]; meta?: { total?: number; totalPages?: number } };

// Page-numbered lists that grow as the user scrolls. Passing a new fetchPage
// (from useCallback, when a filter changes) starts again from page one.
export function useList<T, R extends ListPage<T> = ListPage<T>>(fetchPage: (page: number, signal: AbortSignal) => Promise<R>) {
  const [items, setItems] = useState<T[]>([]);
  const [first, setFirst] = useState<R | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const latest = useRef<AbortController | null>(null);
  const more = useRef<AbortController | null>(null);
  const page = useRef(1);
  const totalPages = useRef(1);
  const moreInFlight = useRef(false);
  // Bumped whenever the list restarts, so a page that resolves after a filter
  // change or a refresh is dropped instead of appended to the new list.
  const generation = useRef(0);

  const stopMore = useCallback(() => {
    generation.current += 1;
    more.current?.abort();
    more.current = null;
    moreInFlight.current = false;
    setLoadingMore(false);
  }, []);

  const reload = useCallback(async () => {
    stopMore();
    latest.current?.abort();
    const controller = new AbortController();
    latest.current = controller;
    try {
      const response = await fetchPage(1, controller.signal);
      if (controller.signal.aborted) return;
      page.current = 1;
      totalPages.current = response.meta?.totalPages ?? 1;
      setItems(response.data);
      setFirst(response);
      setHasMore(totalPages.current > 1);
      setError(null);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [fetchPage, stopMore]);

  useEffect(() => {
    setLoading(true);
    reload();
    return () => {
      latest.current?.abort();
      more.current?.abort();
    };
  }, [reload]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    reload();
  }, [reload]);

  // The page number lives in a ref, so two onEndReached events in one tick
  // can't both pass the guard and fetch (and append) the same page twice.
  const loadMore = useCallback(async () => {
    if (moreInFlight.current || page.current >= totalPages.current) return;
    const gen = generation.current;
    const controller = new AbortController();
    more.current?.abort();
    more.current = controller;
    moreInFlight.current = true;
    setLoadingMore(true);
    try {
      const response = await fetchPage(page.current + 1, controller.signal);
      if (controller.signal.aborted || gen !== generation.current) return;
      page.current += 1;
      totalPages.current = response.meta?.totalPages ?? totalPages.current;
      setItems((current) => [...current, ...response.data]);
      setHasMore(page.current < totalPages.current);
    } catch {
      // The page number stays put, so scrolling down again retries it.
    } finally {
      if (more.current === controller) {
        more.current = null;
        moreInFlight.current = false;
        setLoadingMore(false);
      }
    }
  }, [fetchPage]);

  return {
    items,
    first,
    total: first?.meta?.total ?? null,
    error,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    refresh,
    reload,
    loadMore,
  };
}

/** Quietly refetches when the user comes back to a screen, skipping the first focus. */
export function useReloadOnFocus(reload: () => void) {
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) reload();
      focusedBefore.current = true;
    }, [reload]),
  );
}
