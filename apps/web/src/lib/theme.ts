import { THEMES, type ActiveTheme, type Branding, type ThemeKey } from '@tworoutes/shared';

/** What the client needs to re-resolve the theme with its own clock (pages are cached). */
export interface ThemeData {
  theme?: Branding['theme'] | null;
  themeSchedule?: Branding['themeSchedule'] | null;
}

export const isThemeKey = (v: unknown): v is ThemeKey =>
  typeof v === 'string' && (THEMES as readonly string[]).includes(v);

/**
 * `?theme=<key>` preview (only valid keys; `default` previews the normal look).
 * Previews always show effects and the logo decoration so the owner sees everything.
 */
export function previewTheme(search: string): ActiveTheme | null {
  let key: string | null = null;
  try {
    key = new URLSearchParams(search).get('theme');
  } catch (err) {
    console.warn('Theme preview: unreadable query string', err);
    return null;
  }
  if (!isThemeKey(key)) return null;
  return key === 'default'
    ? { key, effects: false, decorateLogo: false, source: 'default' }
    : { key, effects: true, decorateLogo: true, source: 'manual' };
}

/** Attributes on <html>. Default theme = no attributes at all (today's look, nothing extra). */
export function themeAttributes(active: ActiveTheme): Record<string, string | undefined> {
  if (active.key === 'default')
    return { 'data-theme': undefined, 'data-theme-logo': undefined, 'data-theme-fx': undefined };
  return {
    'data-theme': active.key,
    'data-theme-logo': active.decorateLogo ? 'on' : undefined,
    'data-theme-fx': active.effects ? 'on' : 'off',
  };
}

/** Applies themeAttributes() to the live <html> element (client only). */
export function applyThemeAttributes(active: ActiveTheme): void {
  const html = document.documentElement;
  for (const [name, value] of Object.entries(themeAttributes(active))) {
    if (value === undefined) html.removeAttribute(name);
    else html.setAttribute(name, value);
  }
}
