'use client';

import { useCallback, useRef, useState } from 'react';

/**
 * Busy flag + double-submit guard for buttons and forms.
 * `run(fn)` ignores the call while a previous one is still running (a ref, so
 * two quick taps in the same frame cannot both get through) and always clears
 * the flag afterwards. Errors are re-thrown: handle them at the call site.
 */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      return await fn();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, run };
}
