// Small, dependency-free helpers shared by server and client components.

/** Absolute http(s) URL (opens in a new tab, never goes through next/link). */
export function isExternalHref(href: string | null | undefined): href is string {
  return typeof href === 'string' && /^https?:\/\//i.test(href);
}

/** Links that must be a plain <a> (mail, phone, in-page anchors). */
export function isSpecialHref(href: string): boolean {
  return href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('#');
}

/** `tel:` href from an admin-typed phone number ("+91 98 765" → "tel:+9198765"). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

/** Parses an ISO string / Date; null for empty or invalid values. */
export function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "9 December 2026" (Indian English); null when the date is missing or invalid. */
export function formatLongDate(value: string | Date | null | undefined): string | null {
  const d = toDate(value);
  return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
}

/** "9 Dec, 14:05" — short date + time for "updated …" labels; null when invalid. */
export function formatShortDateTime(value: string | Date | null | undefined): string | null {
  const d = toDate(value);
  return d ? d.toLocaleString('en-IN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : null;
}

/** A–Z by `name` without mutating the input; items without a name sort last. */
export function sortByName<T extends { name?: string | null }>(list: readonly T[] | null | undefined): T[] {
  return [...(list ?? [])].sort((a, b) => (a.name ?? '￿').localeCompare(b.name ?? '￿'));
}

/** Finite number or the fallback (guards NaN / strings from API data). */
export function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
