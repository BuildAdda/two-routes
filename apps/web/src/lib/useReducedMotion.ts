'use client';

import { useEffect, useState } from 'react';

/**
 * Live `prefers-reduced-motion: reduce` flag.
 * `initial` is what the server render / first client render assumes before the media query is read
 * (true = start without motion, safest for effects that should never flash on).
 */
export function useReducedMotion(initial = false): boolean {
  const [reduced, setReduced] = useState(initial);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      setReduced(false);
      return undefined;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}
