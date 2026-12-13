'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '@tworoutes/ui/api';

const isAbort = (err: unknown) => err instanceof Error && err.name === 'AbortError';

/** Small data hook: loads on mount / path change, cancels stale requests, exposes reload. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) {
      // Nothing to load (e.g. waiting for an id): never leave a spinner stuck on.
      setLoading(false);
      return undefined;
    }
    // Aborting on cleanup also covers unmount, so no "is mounted" flag is needed.
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api<T>(path, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((err: unknown) => {
        if (isAbort(err) || controller.signal.aborted) return;
        console.error(`[useApi] ${path} failed`, err);
        setError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}
