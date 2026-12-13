// Read side of the storefront CMS: navigation, branding, published pages, policy list.
import { DEFAULT_BRANDING, DEFAULT_NAVIGATION, StorefrontPage, getSetting } from '@tworoutes/db';
import {
  brandingSchema,
  imageRefSchema,
  navigationSchema,
  seoSchema,
  type Branding,
  type Navigation,
  type PolicySummary,
  type StorefrontPage as StorefrontPageDto,
} from '@tworoutes/shared';
import { logger } from './logger';
import { validBlocks } from './pageRules';
import { cached } from './redis';

/** Stored navigation, validated; falls back to defaults (never breaks the header/footer). */
export async function getNavigation(): Promise<Navigation> {
  const raw = await getSetting('navigation');
  const parsed = navigationSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  logger.error({ issues: parsed.error.issues.slice(0, 3) }, 'Stored navigation is invalid; using defaults');
  return DEFAULT_NAVIGATION;
}

export async function getBranding(): Promise<Branding> {
  const raw = await getSetting('branding');
  const parsed = brandingSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  logger.error({ issues: parsed.error.issues.slice(0, 3) }, 'Stored branding is invalid; using defaults');
  return DEFAULT_BRANDING;
}

type PageLean = {
  _id: unknown;
  slug: string;
  kind?: string | null;
  title: string;
  intro?: string | null;
  heroImage?: unknown;
  blocks?: unknown[] | null;
  seo?: unknown;
  published?: boolean | null;
  inSitemap?: boolean | null;
  version?: string | null;
  effectiveDate?: Date | string | null;
  updatedAt?: Date | string | null;
};

/** DB row → public page. Invalid blocks are dropped (and logged) so one bad block never breaks the page. */
export function toPublicPage(p: PageLean): StorefrontPageDto {
  const hero = imageRefSchema.safeParse(p.heroImage);
  const seo = seoSchema.safeParse(p.seo ?? {});
  return {
    id: String(p._id),
    slug: p.slug,
    kind: (p.kind ?? 'custom') as StorefrontPageDto['kind'],
    title: p.title,
    intro: p.intro ?? undefined,
    heroImage: p.heroImage && hero.success ? hero.data : undefined,
    blocks: validBlocks(p.blocks, (index, type, error) => logger.warn({ slug: p.slug, index, type, error }, 'Skipping invalid page block')),
    seo: seo.success ? seo.data : { noIndex: false },
    published: p.published ?? true,
    inSitemap: p.inSitemap ?? true,
    version: p.version ?? undefined,
    effectiveDate: p.effectiveDate ? new Date(p.effectiveDate) : undefined,
    updatedAt: new Date(p.updatedAt ?? Date.now()).toISOString(),
  };
}

/** Published page by slug (cached). null = missing or unpublished. */
export async function getPublishedPage(slug: string): Promise<StorefrontPageDto | null> {
  return cached(`cache:sfpage:${slug}`, 300, async () => {
    const page = await StorefrontPage.findOne({ slug, published: true }).lean();
    return page ? toPublicPage(page) : null;
  });
}

export async function getPolicySummaries(): Promise<PolicySummary[]> {
  const pages = await StorefrontPage.find({ kind: 'policy', published: true }).sort({ slug: 1 }).select('slug title version updatedAt').lean();
  return pages.map((p) => ({
    slug: p.slug,
    title: p.title,
    version: p.version ?? undefined,
    updatedAt: new Date(p.updatedAt ?? Date.now()).toISOString(),
  }));
}
