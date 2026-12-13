'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { resolveActiveTheme, type ActiveTheme } from '@tworoutes/shared';
import { applyThemeAttributes, previewTheme, type ThemeData } from '@/lib/theme';
import { useReducedMotion } from '@/lib/useReducedMotion';

// Moving effects live in their own chunk: only downloaded when a festival theme with effects is active.
const ThemeLayer = dynamic(() => import('./ThemeLayer'), { ssr: false });

/** Re-check the schedule now and then, so a tab left open flips at the festival's start/end. */
const RECHECK_MS = 10 * 60 * 1000;

/**
 * The server already set data-theme on <html> for first paint (from cached settings).
 * Here the browser re-resolves with its own clock (cached pages flip on the right day)
 * or applies a `?theme=<key>` preview, and loads the effects chunk only when needed.
 */
export function ThemeBoot({ theme, themeSchedule }: ThemeData) {
  const pathname = usePathname();
  // Start as 'reduced' so effects never flash on before the preference is known.
  const reducedMotion = useReducedMotion(true);
  const [active, setActive] = useState<ActiveTheme | null>(null);

  useEffect(() => {
    const preview = previewTheme(window.location.search);
    const resolve = () => {
      let next: ActiveTheme;
      try {
        next = preview ?? resolveActiveTheme({ theme, themeSchedule }, new Date());
      } catch (err) {
        // A malformed schedule from Admin must never break the page: fall back to the normal look.
        console.error('Theme could not be resolved; using the default theme', err);
        next = { key: 'default', effects: false, decorateLogo: false, source: 'default' };
      }
      applyThemeAttributes(next);
      setActive((prev) =>
        prev &&
        prev.key === next.key &&
        prev.effects === next.effects &&
        prev.decorateLogo === next.decorateLogo
          ? prev
          : next,
      );
    };
    resolve();
    if (preview) return undefined;
    const timer = window.setInterval(resolve, RECHECK_MS);
    return () => window.clearInterval(timer);
  }, [theme, themeSchedule]);

  // Effects run on the home page hero only; still decorations (CSS) show everywhere.
  if (!active || active.key === 'default' || !active.effects || reducedMotion || pathname !== '/')
    return null;
  return <ThemeLayer themeKey={active.key} />;
}
