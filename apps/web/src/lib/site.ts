import { cache } from 'react';
import type { Branding, Navigation, PublicLanes } from '@tworoutes/shared';
import { FALLBACK_BRANDING, FALLBACK_LANES, FALLBACK_NAVIGATION, FALLBACK_SITE } from './fallback-content';
import { serverGet } from './server-api';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export interface SiteInfo {
  companyName: string;
  legalName?: string;
  supportEmail: string;
  contactEmail: string;
  phone: string;
  whatsapp: string;
  officeAddress: string;
  social: Record<string, string>;
  mapEmbedUrl?: string;
}

export interface PaymentFlags {
  mock: boolean;
  razorpay: boolean;
  stripe: boolean;
}

export interface PolicyRef {
  slug: string;
  title: string;
  version?: string;
  updatedAt?: string;
}

export interface SiteSettings {
  site: SiteInfo;
  services: { code: string; name: string; etaDays: string }[];
  /** Quotable destinations (kept for backward compatibility). */
  countries: { code: string; name: string }[];
  payments: PaymentFlags;
  lanes: PublicLanes;
  navigation: Navigation;
  branding: Branding;
  policies: PolicyRef[];
  /** True when the API could not be reached and defaults are shown. */
  isFallback: boolean;
}

/** Tags used by the API's on-demand revalidation for anything inside /public/settings. */
export const SETTINGS_TAGS = ['settings', 'navigation', 'branding', 'lanes'];

const FALLBACK_SERVICES = [
  { code: 'express', name: 'Express', etaDays: '4–6 days' },
  { code: 'standard', name: 'Standard', etaDays: '7–10 days' },
  { code: 'economy', name: 'Economy', etaDays: '12–15 days' },
];

type RawSettings = Partial<
  Omit<SiteSettings, 'isFallback' | 'site' | 'lanes' | 'navigation' | 'branding'>
> & {
  site?: Partial<SiteInfo>;
  lanes?: Partial<PublicLanes>;
  navigation?: Partial<Navigation>;
  branding?: Partial<Branding>;
};

const arr = <T>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : []);

/** Merges whatever the API returned with safe defaults, so every field is always present. */
export function normaliseSettings(raw: RawSettings | null): SiteSettings {
  const site: SiteInfo = { ...FALLBACK_SITE, ...(raw?.site ?? {}), social: { ...(raw?.site?.social ?? {}) } };
  const rawLanes = raw?.lanes;
  const lanes: PublicLanes =
    rawLanes && Array.isArray(rawLanes.destinations)
      ? {
          origins: arr(rawLanes.origins),
          destinations: arr(rawLanes.destinations),
          defaultOrigin: rawLanes.defaultOrigin ?? rawLanes.origins?.[0]?.code ?? null,
        }
      : FALLBACK_LANES;
  const nav = raw?.navigation;
  const navigation: Navigation = {
    ...FALLBACK_NAVIGATION,
    ...(nav ?? {}),
    header: nav?.header?.length ? nav.header : FALLBACK_NAVIGATION.header,
    mobileExtra: arr(nav?.mobileExtra ?? FALLBACK_NAVIGATION.mobileExtra),
    footerColumns: nav?.footerColumns?.length ? nav.footerColumns : FALLBACK_NAVIGATION.footerColumns,
    headerCta: { ...FALLBACK_NAVIGATION.headerCta, ...(nav?.headerCta ?? {}) },
  };
  const b = raw?.branding;
  const branding: Branding = {
    ...FALLBACK_BRANDING,
    ...(b ?? {}),
    defaultTitle: b?.defaultTitle || FALLBACK_BRANDING.defaultTitle,
    defaultDescription: b?.defaultDescription || FALLBACK_BRANDING.defaultDescription,
    titleTemplate: b?.titleTemplate?.includes('%s') ? b.titleTemplate : FALLBACK_BRANDING.titleTemplate,
    keywords: arr(b?.keywords ?? FALLBACK_BRANDING.keywords),
    announcement: { ...FALLBACK_BRANDING.announcement, ...(b?.announcement ?? {}) },
    verification: { ...(b?.verification ?? {}) },
    theme: { ...FALLBACK_BRANDING.theme, ...(b?.theme ?? {}) },
    themeSchedule: arr(b?.themeSchedule),
  };
  const quotable = lanes.destinations.filter((d) => d.quotable).map((d) => ({ code: d.code, name: d.name }));
  return {
    site,
    services: raw?.services?.length ? raw.services : FALLBACK_SERVICES,
    countries: quotable.length > 0 ? quotable : arr(raw?.countries),
    payments: {
      mock: Boolean(raw?.payments?.mock),
      razorpay: Boolean(raw?.payments?.razorpay),
      stripe: Boolean(raw?.payments?.stripe),
    },
    lanes,
    navigation,
    branding,
    policies: arr(raw?.policies),
    isFallback: raw === null,
  };
}

/** One request per render, cached by Next (ISR) and busted by the API via tags. */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const raw = await serverGet<RawSettings>('/public/settings', { revalidate: 300, tags: SETTINGS_TAGS });
  return normaliseSettings(raw);
});

/** "India" → "Indian" for the customer's virtual address wording; other origins use the country name. */
export function originAdjective(name: string | undefined, code?: string | null): string {
  if (code === 'IN' || name === 'India') return 'Indian';
  return name || 'warehouse';
}

export function defaultOrigin(lanes: PublicLanes): { code: string; name: string } | null {
  return lanes.origins.find((o) => o.code === lanes.defaultOrigin) ?? lanes.origins[0] ?? null;
}

/** "India" / "India and UAE" / "India, UAE and UK" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
