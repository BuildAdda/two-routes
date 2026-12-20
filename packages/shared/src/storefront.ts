// v2.2 contracts: shipping lanes, storefront CMS (pages + blocks), navigation,
// branding, media (Google Drive), legal consent and admin-defined price rules.
// Web, admin, api and worker all import from here — change the shape here first.

import { z } from 'zod';
import { BANNER_PLACEMENTS, SERVICE_CODES } from './constants';
import { SLUG_RX as slugRx, countryCode, optionalText, trimmed } from './zod-helpers';
/** Internal path ("/rates", "/ship-to/us", "#calc") or absolute https URL. */
const href = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v.startsWith('/') || v.startsWith('#') || /^https?:\/\//.test(v) || v.startsWith('mailto:') || v.startsWith('tel:'), 'Use a path like /rates or a full https:// link');

// =====================================================================
// 1. Shipping lanes — which country parcels leave FROM and go TO.
//    Default seed: India is the only origin; every other country is a
//    destination; India is NOT a destination. Owner can change any of it.
// =====================================================================

export const laneCountrySchema = z.object({
  code: countryCode,
  name: trimmed(2, 80),
  /** Parcels can start here (we have a warehouse / virtual address here). */
  isOrigin: z.boolean().default(false),
  /** Customers can ship to this country. */
  isDestination: z.boolean().default(false),
  /** Rate-card zone used for price lookup when this is a destination (e.g. Z1). Empty = "contact us for a quote". */
  zone: optionalText(20),
  active: z.boolean().default(true),
  order: z.coerce.number().int().min(0).max(9999).default(0),
  /** Shown to customers on the country page / calculator (customs tip, duty note). */
  note: optionalText(500),
  /** Only for origins: the warehouse address customers use at checkout. */
  warehouseAddress: z
    .object({
      line1: trimmed(3, 160),
      line2: optionalText(160),
      city: trimmed(2, 80),
      state: trimmed(2, 80),
      postalCode: trimmed(3, 12),
      phone: trimmed(5, 30),
    })
    .optional(),
});
export type LaneCountryInput = z.infer<typeof laneCountrySchema>;

/** Public, read-only view sent to web: only active rows. */
export interface PublicLanes {
  origins: { code: string; name: string }[];
  destinations: { code: string; name: string; zone?: string; note?: string; quotable: boolean }[];
  /** Default origin preselected in forms (first active origin by order). */
  defaultOrigin: string | null;
}

// =====================================================================
// 2. Media (Google Drive)
//    Drive is the store; the DB keeps a MediaAsset row per file so admin
//    can list/search without hitting Drive each time. Public URL is served
//    through the API: GET /api/media/:driveFileId (cached, long max-age).
//    When Drive is not configured (local dev) the same API stores files on
//    disk and `driveFileId` is "local:<name>".
// =====================================================================

/** Folder convention (also used as Drive sub-folders): */
export const MEDIA_FOLDERS = [
  'brand', // logo, favicon, og-default
  'home', // home page sections
  'how-it-works',
  'services',
  'about',
  'rates',
  'contact',
  'stores', // store logos
  'ship-to', // country page images
  'banners', // hero sliders (home-hero, dashboard)
  'blog',
  'policies',
  'themes', // festival theme art (last phase)
  'misc',
] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

/** File naming: <folder>-<section>-<description>[-mobile|-desktop].<ext>, kebab-case, e.g. home-hero-diwali-sale-desktop.webp */
export const MEDIA_NAME_RX = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(webp|png|jpg|jpeg|svg|avif|gif|ico)$/;

export const mediaAssetSchema = z.object({
  name: z.string().trim().toLowerCase().regex(MEDIA_NAME_RX, 'Use lower-case words joined by hyphens, e.g. home-hero-sale-desktop.webp'),
  folder: z.enum(MEDIA_FOLDERS),
  alt: trimmed(3, 160),
});
export const mediaUpdateSchema = mediaAssetSchema.partial();

export interface MediaAsset {
  id: string;
  driveFileId: string;
  name: string;
  folder: MediaFolder;
  alt: string;
  url: string; // public URL: `${API_PUBLIC_URL}/api/media/<driveFileId>`
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  createdAt: string;
}

/** Image reference stored inside blocks/banners/settings. */
export const imageRefSchema = z.object({
  url: trimmed(1, 500),
  alt: trimmed(1, 160),
  width: z.coerce.number().int().positive().max(10000).optional(),
  height: z.coerce.number().int().positive().max(10000).optional(),
  mediaId: optionalText(40),
});
export type ImageRef = z.infer<typeof imageRefSchema>;
const optionalImage = imageRefSchema.optional();

// =====================================================================
// 3. Storefront pages built from blocks
// =====================================================================

const cta = z.object({ label: trimmed(1, 40), href });
const optionalCta = cta.optional();

const blockBase = {
  /** Stable id inside the page (uuid or short id) — used as React key and anchor. */
  id: trimmed(1, 40),
  visible: z.boolean().default(true),
  /** Optional anchor (#section) for in-page links. */
  anchor: z.string().trim().regex(slugRx).max(40).optional().or(z.literal('').transform(() => undefined)),
};

export const BLOCK_TYPES = [
  'hero',
  'bannerSlider',
  'calculator',
  'steps',
  'features',
  'cards',
  'stats',
  'testimonials',
  'richText',
  'imageText',
  'cta',
  'faqList',
  'storeGrid',
  'countryGrid',
  'contactInfo',
  'contactForm',
  'logoStrip',
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export const heroBlock = z.object({
  ...blockBase,
  type: z.literal('hero'),
  eyebrow: optionalText(60),
  heading: trimmed(2, 120),
  text: optionalText(400),
  primaryCta: optionalCta,
  secondaryCta: optionalCta,
  image: optionalImage,
  imageMobile: optionalImage,
  /** light = surface background (Minimalism default), dark = ink background */
  tone: z.enum(['dark', 'light']).default('light'),
});
export const bannerSliderBlock = z.object({
  ...blockBase,
  type: z.literal('bannerSlider'),
  placement: z.enum(BANNER_PLACEMENTS).default('home_hero'),
  /** Shown if no banner is live. */
  fallbackHeading: optionalText(120),
  fallbackText: optionalText(300),
});
export const calculatorBlock = z.object({
  ...blockBase,
  type: z.literal('calculator'),
  heading: optionalText(120),
  compact: z.boolean().default(false),
});
export const stepsBlock = z.object({
  ...blockBase,
  type: z.literal('steps'),
  eyebrow: optionalText(60),
  heading: trimmed(2, 120),
  intro: optionalText(400),
  /** journey = sticky scroll story: the shop-and-ship animation builds up as each step scrolls past (web v2). */
  layout: z.enum(['grid', 'timeline', 'journey']).default('grid'),
  items: z.array(z.object({ title: trimmed(2, 80), text: trimmed(2, 400), image: optionalImage })).min(1).max(10),
  cta: optionalCta,
  /** Emit HowTo structured data for this block. */
  howToSchema: z.boolean().default(false),
});
export const featuresBlock = z.object({
  ...blockBase,
  type: z.literal('features'),
  eyebrow: optionalText(60),
  heading: trimmed(2, 120),
  intro: optionalText(400),
  tone: z.enum(['light', 'surface', 'dark']).default('light'),
  columns: z.coerce.number().int().min(2).max(4).default(4),
  items: z
    .array(z.object({ icon: optionalText(40), title: trimmed(2, 80), text: trimmed(2, 300) }))
    .min(1)
    .max(12),
  cta: optionalCta,
});
export const cardsBlock = z.object({
  ...blockBase,
  type: z.literal('cards'),
  eyebrow: optionalText(60),
  heading: trimmed(2, 120),
  intro: optionalText(400),
  tone: z.enum(['light', 'surface']).default('light'),
  items: z
    .array(
      z.object({
        id: z.string().trim().regex(slugRx).max(40).optional().or(z.literal('').transform(() => undefined)),
        title: trimmed(2, 80),
        text: trimmed(2, 600),
        image: optionalImage,
        points: z.array(trimmed(1, 120)).max(8).default([]),
        link: optionalCta,
      }),
    )
    .min(1)
    .max(12),
  /** Emit Service structured data for each card. */
  serviceSchema: z.boolean().default(false),
});
export const statsBlock = z.object({
  ...blockBase,
  type: z.literal('stats'),
  heading: optionalText(120),
  items: z.array(z.object({ value: trimmed(1, 20), label: trimmed(2, 80) })).min(1).max(6),
});
export const testimonialsBlock = z.object({
  ...blockBase,
  type: z.literal('testimonials'),
  heading: trimmed(2, 120),
  items: z
    .array(
      z.object({
        quote: trimmed(10, 500),
        name: trimmed(2, 60),
        place: optionalText(60),
        rating: z.coerce.number().int().min(1).max(5).optional(),
        image: optionalImage,
      }),
    )
    .min(1)
    .max(12),
});
export const richTextBlock = z.object({
  ...blockBase,
  type: z.literal('richText'),
  heading: optionalText(120),
  /** Sanitised HTML (server strips scripts/handlers). */
  html: z.string().max(200_000),
});
export const imageTextBlock = z.object({
  ...blockBase,
  type: z.literal('imageText'),
  eyebrow: optionalText(60),
  heading: trimmed(2, 120),
  html: z.string().max(20_000),
  image: imageRefSchema,
  imageSide: z.enum(['left', 'right']).default('right'),
  cta: optionalCta,
});
export const ctaBlock = z.object({
  ...blockBase,
  type: z.literal('cta'),
  heading: trimmed(2, 120),
  text: optionalText(300),
  primaryCta: cta,
  secondaryCta: optionalCta,
  tone: z.enum(['dark', 'orange', 'light']).default('dark'),
});
export const faqListBlock = z.object({
  ...blockBase,
  type: z.literal('faqList'),
  heading: trimmed(2, 120),
  /** Empty = all published FAQs; otherwise only these FAQ categories. */
  categories: z.array(trimmed(1, 40)).max(10).default([]),
  limit: z.coerce.number().int().min(1).max(50).default(6),
  searchable: z.boolean().default(false),
  /** Emit FAQPage structured data. */
  faqSchema: z.boolean().default(true),
});
export const storeGridBlock = z.object({
  ...blockBase,
  type: z.literal('storeGrid'),
  eyebrow: optionalText(60),
  heading: trimmed(2, 120),
  limit: z.coerce.number().int().min(1).max(200).default(8),
  showFilter: z.boolean().default(false),
  cta: optionalCta,
});
export const countryGridBlock = z.object({
  ...blockBase,
  type: z.literal('countryGrid'),
  eyebrow: optionalText(60),
  heading: trimmed(2, 120),
  intro: optionalText(400),
  /** Empty = all active destinations. */
  countries: z.array(countryCode).max(250).default([]),
  limit: z.coerce.number().int().min(1).max(250).default(12),
  cta: optionalCta,
});
export const contactInfoBlock = z.object({
  ...blockBase,
  type: z.literal('contactInfo'),
  heading: optionalText(120),
  showMap: z.boolean().default(true),
  showHours: z.boolean().default(true),
});
export const contactFormBlock = z.object({
  ...blockBase,
  type: z.literal('contactForm'),
  heading: optionalText(120),
  intro: optionalText(300),
});
export const logoStripBlock = z.object({
  ...blockBase,
  type: z.literal('logoStrip'),
  heading: optionalText(120),
  items: z.array(z.object({ image: imageRefSchema, href: href.optional() })).min(1).max(20),
});

export const blockSchema = z.discriminatedUnion('type', [
  heroBlock,
  bannerSliderBlock,
  calculatorBlock,
  stepsBlock,
  featuresBlock,
  cardsBlock,
  statsBlock,
  testimonialsBlock,
  richTextBlock,
  imageTextBlock,
  ctaBlock,
  faqListBlock,
  storeGridBlock,
  countryGridBlock,
  contactInfoBlock,
  contactFormBlock,
  logoStripBlock,
]);
export type Block = z.infer<typeof blockSchema>;
export type BlockOf<T extends BlockType> = Extract<Block, { type: T }>;

export const seoSchema = z
  .object({
    title: optionalText(70),
    description: optionalText(170),
    ogImage: optionalText(500),
    noIndex: z.boolean().default(false),
    /** Optional canonical override (absolute URL). */
    canonical: optionalText(500),
  })
  .default({});
export type Seo = z.infer<typeof seoSchema>;

/**
 * Page kinds:
 *  - 'system'  built-in route (home, how-it-works, services, about, rates, contact,
 *              stores, faqs, blog, prohibited-items, ship-to). Slug is fixed and the
 *              page cannot be deleted; blocks/SEO are editable.
 *  - 'custom'  any new page the admin creates, served at /<slug>.
 *  - 'policy'  legal text (privacy, terms, refund-policy, shipping-policy,
 *              cancellation-policy, cookie-policy). Body is richText + version.
 */
export const PAGE_KINDS = ['system', 'custom', 'policy'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

/** Slugs of built-in pages (path "/" is slug "home"). */
export const SYSTEM_PAGE_SLUGS = [
  'home',
  'how-it-works',
  'services',
  'about',
  'rates',
  'contact',
  'stores',
  'faqs',
  'blog',
  'prohibited-items',
  'ship-to',
] as const;
export const POLICY_SLUGS = ['privacy', 'terms', 'refund-policy', 'shipping-policy', 'cancellation-policy', 'cookie-policy'] as const;
/** Slugs a custom page may not use (routes that already exist). */
export const RESERVED_SLUGS = [
  ...SYSTEM_PAGE_SLUGS,
  ...POLICY_SLUGS,
  'account',
  'login',
  'signup',
  'verify',
  'forgot-password',
  'api',
  'track',
  'sitemap.xml',
  'robots.txt',
] as const;

export const storefrontPageSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(slugRx, 'Use lower-case words joined by hyphens').max(80),
  kind: z.enum(PAGE_KINDS).default('custom'),
  title: trimmed(2, 120),
  /** Short line under the H1 in the page header (inner pages). */
  intro: optionalText(300),
  /** Inner-page header image (optional). */
  heroImage: optionalImage,
  blocks: z.array(blockSchema).max(40).default([]),
  seo: seoSchema,
  published: z.boolean().default(true),
  /** Show in sitemap.xml */
  inSitemap: z.boolean().default(true),
  /** Policies only: bump when text changes in a way users must re-accept. */
  version: optionalText(20),
  effectiveDate: z.coerce.date().optional(),
});
export type StorefrontPageInput = z.infer<typeof storefrontPageSchema>;
export interface StorefrontPage extends StorefrontPageInput {
  id: string;
  updatedAt: string;
}

/** POST /admin/storefront/pages/import (multipart "file": .docx or .pdf) → { html, type } (sanitised, not saved). */
export const IMPORT_DOC_TYPES = [
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/pdf',
] as const;

// =====================================================================
// 4. Navigation, footer, branding, announcement bar, theme
// =====================================================================

const navLink = z.object({ label: trimmed(1, 40), href, newTab: z.boolean().default(false) });
export const navigationSchema = z.object({
  header: z.array(navLink).max(8).default([]),
  /** Extra links only shown in the mobile menu (e.g. Blog, Contact). */
  mobileExtra: z.array(navLink).max(8).default([]),
  footerColumns: z
    .array(z.object({ title: trimmed(1, 40), links: z.array(navLink).max(10) }))
    .max(5)
    .default([]),
  footerTagline: optionalText(300),
  footerNote: optionalText(200),
  headerCta: z.object({ loggedOutLabel: trimmed(1, 30), loggedInLabel: trimmed(1, 30) }).default({ loggedOutLabel: 'Sign up free', loggedInLabel: 'My account' }),
});
export type Navigation = z.infer<typeof navigationSchema>;

export const THEMES = ['default', 'winter', 'christmas', 'diwali', 'holi', 'rakhi', 'halloween'] as const;
export type ThemeKey = (typeof THEMES)[number];

/** Friendly names + one-line descriptions for admin. */
export const THEME_INFO: Record<ThemeKey, { name: string; description: string }> = {
  default: { name: 'Normal (no festival)', description: 'The clean everyday look.' },
  winter: { name: 'Winter', description: 'Gentle falling snow and cool tones.' },
  christmas: { name: 'Christmas', description: 'Snow, a Santa hat on the logo and festive accents.' },
  diwali: { name: 'Diwali', description: 'Glowing diyas and soft firework bursts.' },
  holi: { name: 'Holi', description: 'Colourful powder splashes.' },
  rakhi: { name: 'Raksha Bandhan', description: 'A rakhi thread and flower accents.' },
  halloween: { name: 'Halloween', description: 'Friendly pumpkins and flying bats.' },
};

const themeOptions = {
  /** Moving effects (snow, fireworks...). Off = only still decorations. Reduced-motion users always get still. */
  effects: z.boolean().default(true),
  /** Small decoration on the logo (Santa hat, diya...). */
  decorateLogo: z.boolean().default(true),
};
export const themeSettingSchema = z.object({
  key: z.enum(THEMES).default('default'),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  ...themeOptions,
});
export const themeScheduleItemSchema = z
  .object({ key: z.enum(THEMES).exclude(['default']), startAt: z.coerce.date(), endAt: z.coerce.date(), ...themeOptions })
  .refine((t) => t.endAt > t.startAt, { message: 'End date must be after the start date', path: ['endAt'] });
export type ThemeSetting = z.infer<typeof themeSettingSchema>;
export type ThemeScheduleItem = z.infer<typeof themeScheduleItemSchema>;
export interface ActiveTheme {
  key: ThemeKey;
  effects: boolean;
  decorateLogo: boolean;
  source: 'manual' | 'schedule' | 'default';
}

const toTime = (d: Date | string | undefined | null): number | null => {
  if (d === undefined || d === null || d === '') return null;
  const t = new Date(d).getTime();
  return Number.isNaN(t) ? null : t;
};
const within = (now: number, start: Date | string | undefined | null, end: Date | string | undefined | null): boolean => {
  const s = toTime(start);
  const e = toTime(end);
  return (s === null || now >= s) && (e === null || now <= e);
};

/**
 * Which theme the site shows right now. Null-safe on old/partial branding data.
 * Order: manual theme (if not default and within its dates) → first schedule entry covering now → default.
 */
export function resolveActiveTheme(
  branding: { theme?: Partial<ThemeSetting> | null; themeSchedule?: Partial<ThemeScheduleItem>[] | null } | null | undefined,
  now: Date = new Date(),
): ActiveTheme {
  const t = now.getTime();
  const manual = branding?.theme;
  if (manual?.key && manual.key !== 'default' && (THEMES as readonly string[]).includes(manual.key) && within(t, manual.startAt, manual.endAt)) {
    return { key: manual.key, effects: manual.effects ?? true, decorateLogo: manual.decorateLogo ?? true, source: 'manual' };
  }
  for (const item of branding?.themeSchedule ?? []) {
    if (!item?.key || !(THEMES as readonly string[]).includes(item.key)) continue;
    if (toTime(item.startAt) === null || toTime(item.endAt) === null) continue;
    if (within(t, item.startAt, item.endAt)) {
      return { key: item.key, effects: item.effects ?? true, decorateLogo: item.decorateLogo ?? true, source: 'schedule' };
    }
  }
  return { key: 'default', effects: false, decorateLogo: false, source: 'default' };
}

export const brandingSchema = z.object({
  logo: optionalImage,
  logoLight: optionalImage,
  favicon: optionalText(500),
  ogDefault: optionalImage,
  /** Default SEO for pages without their own. */
  defaultTitle: trimmed(5, 70),
  titleTemplate: trimmed(3, 40).default('%s | TwoRoutes'),
  defaultDescription: trimmed(20, 170),
  keywords: z.array(trimmed(2, 60)).max(20).default([]),
  announcement: z
    .object({ enabled: z.boolean().default(false), text: optionalText(160), href: href.optional(), tone: z.enum(['navy', 'orange', 'teal']).default('navy') })
    .default({ enabled: false, tone: 'navy' }),
  businessHours: optionalText(120),
  /** Search engine verification codes (meta tags). */
  verification: z.object({ google: optionalText(100), bing: optionalText(100) }).default({}),
  /** Analytics id (GA4 G-XXXX). Empty = no analytics script. */
  gaMeasurementId: optionalText(30),
  /**
   * Festival theme set by hand. Wins over the schedule while it applies
   * (key not 'default' and now within its optional dates).
   */
  theme: themeSettingSchema.default({ key: 'default' }),
  /** Yearly plan: e.g. Diwali 25 Oct–5 Nov, Christmas 15 Dec–2 Jan. Used when no manual theme applies. */
  themeSchedule: z.array(themeScheduleItemSchema).max(20).default([]),
});
export type Branding = z.infer<typeof brandingSchema>;

// =====================================================================
// 5. Legal consent (DPDP Act 2023 / IT Rules)
// =====================================================================

export const CONSENT_PURPOSES = ['terms', 'privacy', 'marketing_whatsapp', 'marketing_email'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
/** Where a consent row was captured. */
export const CONSENT_SOURCES = ['signup', 'profile', 'reaccept', 'admin'] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];

/** Stored in user.consents[] — one row per purpose per acceptance (append-only). */
export interface ConsentRecord {
  purpose: ConsentPurpose;
  granted: boolean;
  /** Version of the policy page accepted (page.version), e.g. "2026-12-01". */
  version: string;
  at: string;
  ip?: string;
  userAgent?: string;
  /** Where it was captured: signup | profile | reaccept | admin */
  source: ConsentSource;
}

/** Signup body additions (registerSchema extends these). */
export const signupConsentSchema = z.object({
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the Terms & Conditions and Privacy Policy' }) }),
  marketingOptIn: z.boolean().default(false),
});

// =====================================================================
// 6. Admin price rules — extra charge lines the owner can add without code.
//    Applied by calculateQuote after the built-in lines, before markup/GST.
// =====================================================================

export const PRICE_RULE_TYPES = ['fixed', 'per_kg', 'pct_freight', 'pct_subtotal'] as const;
export const priceRuleSchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9_]+$/).max(40),
  label: trimmed(2, 80),
  type: z.enum(PRICE_RULE_TYPES),
  /** INR for fixed/per_kg; percent for pct_*. */
  value: z.coerce.number().min(-100000).max(1000000),
  /** Empty = all destinations. */
  countries: z.array(countryCode).max(250).default([]),
  /** Empty = all services. */
  services: z.array(z.enum(SERVICE_CODES)).max(3).default([]),
  minChargeableKg: z.coerce.number().min(0).max(1000).optional(),
  maxChargeableKg: z.coerce.number().min(0).max(1000).optional(),
  active: z.boolean().default(true),
});
export type PriceRule = z.infer<typeof priceRuleSchema>;

// =====================================================================
// 7. v2.2 API helpers (added by the API agent — additive)
// =====================================================================

/** POST /api/me/consents — marketing choices changed in the profile. */
export const consentUpdateSchema = z
  .object({
    marketing_email: z.boolean().optional(),
    marketing_whatsapp: z.boolean().optional(),
  })
  .refine((v) => v.marketing_email !== undefined || v.marketing_whatsapp !== undefined, 'Nothing to update');

/** POST /api/me/consents/reaccept — customer accepts the current Terms + Privacy versions. */
export const consentReacceptSchema = z
  .object({
    acceptTerms: z.literal(true).optional(),
    /** Web sends the policies it showed; the server always records the current versions. */
    policies: z.array(z.object({ slug: z.string().trim().max(80), version: z.string().trim().max(20).optional() })).max(10).optional(),
  })
  .refine((v) => v.acceptTerms === true || (v.policies?.length ?? 0) > 0, 'Please accept the Terms & Conditions and Privacy Policy');

/** PUT /api/me/consents/marketing — single profile toggle (email + WhatsApp promotions). */
export const marketingToggleSchema = z.object({ marketingOptIn: z.boolean() });

/** Cache tags sent to the web app's POST /api/revalidate. */
export const REVALIDATE_TAGS = ['settings', 'navigation', 'branding', 'lanes', 'pages', 'banners', 'stores', 'faqs', 'blog', 'media', 'prohibited'] as const;
export type RevalidateTag = (typeof REVALIDATE_TAGS)[number] | `page:${string}`;

/** GET /admin/media query. */
export const mediaListQuery = z.object({
  folder: z.enum(MEDIA_FOLDERS).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(60),
});

/** POST /admin/media multipart fields (besides files[]). */
export const mediaUploadFieldsSchema = z.object({
  folder: z.enum(MEDIA_FOLDERS),
  alt: trimmed(3, 160),
  /** Optional file name for a single upload; otherwise derived from the original name. */
  name: z.string().trim().toLowerCase().max(120).optional().or(z.literal('').transform(() => undefined)),
});

/** Public page shape when a policy is listed in /public/settings. */
export interface PolicySummary {
  slug: string;
  title: string;
  version?: string;
  updatedAt: string;
}
