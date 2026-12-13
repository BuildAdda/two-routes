import 'server-only';
import { cache } from 'react';
import type { ImageRef, PageKind } from '@tworoutes/shared';
import { fallbackPage } from './fallback-content';
import { serverFetch, serverGet } from './server-api';

/** A storefront page as the web renders it — every field except slug/title may be missing. */
export interface PageData {
  slug: string;
  kind: PageKind;
  title: string;
  intro?: string;
  heroImage?: ImageRef;
  blocks: unknown[];
  seo: { title?: string; description?: string; ogImage?: string; noIndex?: boolean; canonical?: string };
  version?: string;
  effectiveDate?: string;
  updatedAt?: string;
  /** Rendered from lib/fallback-content (API down or page not created yet). */
  isFallback: boolean;
}

export const pageTags = (slug: string) => ['pages', `page:${slug}`];

type RawPage = Partial<Omit<PageData, 'isFallback'>> & { slug?: string; title?: string; effectiveDate?: string | Date };

function normalise(raw: RawPage, slug: string): PageData {
  return {
    slug: raw.slug || slug,
    kind: raw.kind ?? 'custom',
    title: raw.title || slug,
    intro: raw.intro || undefined,
    heroImage: raw.heroImage?.url ? raw.heroImage : undefined,
    blocks: Array.isArray(raw.blocks) ? raw.blocks : [],
    seo: raw.seo ?? {},
    version: raw.version || undefined,
    effectiveDate: raw.effectiveDate ? String(raw.effectiveDate) : undefined,
    updatedAt: raw.updatedAt,
    isFallback: false,
  };
}

/** Published page from the CMS, or { missing | error }. Deduped per request. */
export const fetchPage = cache(async (slug: string) => {
  const res = await serverFetch<RawPage>(`/public/storefront/pages/${encodeURIComponent(slug)}`, { revalidate: 300, tags: pageTags(slug) });
  if (res.status === 'ok' && res.data) return { status: 'ok' as const, page: normalise(res.data, slug) };
  return { status: res.status === 'not_found' ? ('not_found' as const) : ('error' as const) };
});

/**
 * System/policy page: CMS content, or the small built-in default when the API is down
 * or the page was never created. Never throws, never returns null for known slugs.
 */
export async function getSystemPage(slug: string): Promise<PageData> {
  const res = await fetchPage(slug);
  if (res.status === 'ok') return res.page;
  const fb = fallbackPage(slug);
  return {
    slug,
    kind: fb?.kind ?? 'system',
    title: fb?.title ?? slug,
    intro: fb?.intro,
    blocks: fb?.blocks ?? [],
    seo: {},
    isFallback: true,
  };
}

export interface DestinationInfo {
  code: string;
  name: string;
  zone?: string;
  note?: string;
  quotable: boolean;
}

export const fetchDestination = cache(async (code: string) =>
  serverFetch<DestinationInfo>(`/public/destinations/${encodeURIComponent(code.toUpperCase())}`, { revalidate: 600, tags: ['lanes'] }),
);

export interface SitemapData {
  posts: { slug: string; updatedAt?: string }[];
  pages: { slug: string; kind: PageKind; updatedAt?: string }[];
  destinations: { code: string; name: string }[];
}

/** `staticParams`: called from generateStaticParams (see serverFetch). */
export const getSitemapData = cache(async (staticParams = false): Promise<SitemapData> => {
  const data = await serverGet<Partial<SitemapData>>('/public/sitemap', { revalidate: 3600, tags: ['pages', 'blog', 'lanes'], staticParams });
  return {
    posts: Array.isArray(data?.posts) ? data.posts : [],
    pages: Array.isArray(data?.pages) ? data.pages : [],
    destinations: Array.isArray(data?.destinations) ? data.destinations : [],
  };
});

/** Does the page contain a visible block of this type (optionally matching a predicate)? */
export function hasBlock(blocks: unknown[], type: string, match?: (b: Record<string, unknown>) => boolean): boolean {
  return blocks.some((raw) => {
    const b = raw as Record<string, unknown> | null;
    return Boolean(b && b.type === type && b.visible !== false && (!match || match(b)));
  });
}
