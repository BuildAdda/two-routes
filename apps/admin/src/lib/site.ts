// Small helpers shared by the v2.2 admin screens.

/**
 * Public website origin for "Preview on website" links.
 * NEXT_PUBLIC_WEB_URL is baked in at build time (next.config.mjs falls back to WEB_URL
 * from the root .env). NEXT_PUBLIC_SITE_URL is the admin's own URL, so it is not used here.
 */
export const WEB_URL = (process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000').replace(/\/$/, '');

/** Path on the website for a storefront page slug ("home" is "/"). */
export function pagePath(slug: string): string {
  return slug === 'home' ? '/' : `/${slug}`;
}

export function previewUrl(pathOrSlug: string): string {
  const path = pathOrSlug.startsWith('/') ? pathOrSlug : pagePath(pathOrSlug);
  return `${WEB_URL}${path}`;
}

/** Mongo rows come back with `_id`, new endpoints may use `id`. */
export function idOf(row: { id?: string; _id?: string } | null | undefined): string {
  return String(row?.id ?? row?._id ?? '');
}

/** Endpoints may return a plain array or a paginated `{ items }` object. */
export function itemsOf<T>(data: T[] | { items?: T[] } | null | undefined): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return Array.isArray(data.items) ? data.items : [];
}

/** "Shop from India" → "shop-from-india" */
export function slugify(text: string, max = 80): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

export function shortId(prefix = 'b'): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 10) : Math.random().toString(36).slice(2, 12);
  return `${prefix}${rnd}`;
}

export function formatBytes(n: number | undefined | null): string {
  if (!n || n < 0) return '-';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Strip db-only keys before sending a document back to a PUT endpoint. */
export function stripMeta<T extends Record<string, unknown>>(doc: T): Omit<T, '_id' | 'id' | '__v' | 'createdAt' | 'updatedAt'> {
  const { _id, id, __v, createdAt, updatedAt, ...rest } = doc as Record<string, unknown>;
  void _id;
  void id;
  void __v;
  void createdAt;
  void updatedAt;
  return rest as Omit<T, '_id' | 'id' | '__v' | 'createdAt' | 'updatedAt'>;
}

export { countryName, ISO_COUNTRIES } from '@tworoutes/shared';
