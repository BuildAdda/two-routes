import type { MetadataRoute } from 'next';
import { POLICY_SLUGS, SYSTEM_PAGE_SLUGS } from '@tworoutes/shared';
import { SITE_URL } from '@/lib/site';
import { getSitemapData } from '@/lib/storefront';

export const revalidate = 3600;

const PRIORITY: Record<string, number> = { home: 1, rates: 0.9, 'how-it-works': 0.8, services: 0.8, 'ship-to': 0.8, stores: 0.7, blog: 0.7, faqs: 0.7, 'prohibited-items': 0.6, about: 0.5, contact: 0.5 };

const date = (value?: string) => {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

/** Built from /public/sitemap: system + custom + policy pages, ship-to countries and blog posts with real lastModified. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { pages, posts, destinations } = await getSitemapData();
  const updated = new Map(pages.filter((p) => p?.slug).map((p) => [p.slug, date(p.updatedAt)]));
  const url = (path: string) => `${SITE_URL}${path}`;
  const pathOf = (slug: string) => (slug === 'home' ? '/' : `/${slug}`);

  // System pages and policies always exist as routes (they fall back to defaults if not in the CMS).
  const system = SYSTEM_PAGE_SLUGS.map((slug) => ({ url: url(pathOf(slug)), lastModified: updated.get(slug), priority: PRIORITY[slug] ?? 0.5 }));
  const policies = POLICY_SLUGS.map((slug) => ({ url: url(`/${slug}`), lastModified: updated.get(slug), priority: 0.3 }));
  const custom = pages.filter((p) => p?.kind === 'custom' && typeof p.slug === 'string' && p.slug.length > 0).map((p) => ({ url: url(`/${p.slug}`), lastModified: date(p.updatedAt), priority: 0.6 }));
  const shipTo = updated.get('ship-to');
  const countries = destinations.filter((d) => typeof d?.code === 'string' && d.code.length === 2).map((d) => ({ url: url(`/ship-to/${d.code.toLowerCase()}`), lastModified: shipTo, priority: 0.7 }));
  const blog = posts.filter((p) => typeof p?.slug === 'string' && p.slug.length > 0).map((p) => ({ url: url(`/blog/${p.slug}`), lastModified: date(p.updatedAt), priority: 0.6 }));
  const signup: { url: string; lastModified?: Date; priority: number } = { url: url('/signup'), priority: 0.6 };

  return [...system, ...policies, ...custom, ...countries, ...blog, signup].map((e) => (e.lastModified ? e : { url: e.url, priority: e.priority }));
}
