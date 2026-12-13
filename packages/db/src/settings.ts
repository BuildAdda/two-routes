import { RETENTION_DEFAULTS, type Branding, type Navigation } from '@tworoutes/shared';
import type { Types } from 'mongoose';
import { Setting } from './models/system';

const link = (label: string, href: string) => ({ label, href, newTab: false });

/** Header / footer menus until the owner edits them in Admin → Menus, Branding & SEO. */
export const DEFAULT_NAVIGATION: Navigation = {
  header: [link('How it works', '/how-it-works'), link('Rates', '/rates'), link('Services', '/services'), link('Stores', '/stores'), link('FAQs', '/faqs')],
  mobileExtra: [link('Ship to', '/ship-to'), link('Blog', '/blog'), link('About us', '/about'), link('Contact', '/contact')],
  footerColumns: [
    { title: 'Company', links: [link('About us', '/about'), link('Contact', '/contact'), link('Blog', '/blog')] },
    { title: 'Help', links: [link('How it works', '/how-it-works'), link('Rates & calculator', '/rates'), link('FAQs', '/faqs'), link('Prohibited items', '/prohibited-items'), link('Countries we ship to', '/ship-to')] },
    {
      title: 'Legal',
      links: [
        link('Privacy Policy', '/privacy'),
        link('Terms & Conditions', '/terms'),
        link('Refund Policy', '/refund-policy'),
        link('Shipping Policy', '/shipping-policy'),
        link('Cancellation Policy', '/cancellation-policy'),
        link('Cookie Policy', '/cookie-policy'),
      ],
    },
  ],
  footerTagline: 'Shop from India, ship worldwide. Your own Indian address with parcel consolidation.',
  footerNote: undefined,
  headerCta: { loggedOutLabel: 'Sign up free', loggedInLabel: 'My account' },
};

/** Default SEO + brand settings until the owner edits them. */
export const DEFAULT_BRANDING: Branding = {
  defaultTitle: 'TwoRoutes — Shop India, ship worldwide',
  titleTemplate: '%s | TwoRoutes',
  defaultDescription: 'Get your own Indian address, shop any Indian store and ship worldwide. Combine parcels and save up to 70% on international shipping.',
  keywords: ['ship from India', 'Indian address', 'parcel forwarding India', 'shop India ship abroad'],
  announcement: { enabled: false, tone: 'navy' },
  verification: {},
  theme: { key: 'default', effects: true, decorateLogo: true },
  themeSchedule: [],
};

/** Defaults used until the client's real data is entered in Admin. */
export const SETTING_DEFAULTS = {
  site: {
    companyName: 'TwoRoutes',
    legalName: '',
    gstin: '',
    supportEmail: 'support@tworoutes.in',
    contactEmail: 'contactus@tworoutes.in',
    phone: '+91 00000 00000',
    whatsapp: '+91 00000 00000',
    officeAddress: 'Office address will be added by the client',
    warehouseAddress: {
      line1: 'TwoRoutes Warehouse, Unit 0',
      line2: 'Industrial Area',
      city: 'New Delhi',
      state: 'Delhi',
      postalCode: '110001',
      phone: '+91 00000 00000',
    },
    social: {} as Record<string, string>,
    mapEmbedUrl: '',
  },
  routing: {
    ownerEmails: ['owner@example.com'],
    contactForwardTo: ['owner@example.com'],
    supportForwardTo: ['owner@example.com'],
    alertOnNewLead: true,
    alertOnNewTicket: true,
    alertOnPayment: true,
  },
  retention: { ...RETENTION_DEFAULTS },
  fx: {
    markupPct: 0,
    manualRate: 0, // > 0 overrides the live rate
    lockMinutes: 30,
    lastRate: 84,
    lastSource: 'default',
    lastUpdatedAt: '',
  },
  /** v2.2 storefront menus (validated with navigationSchema on write). */
  navigation: DEFAULT_NAVIGATION,
  /** v2.2 logo, default SEO, announcement bar, theme (validated with brandingSchema on write). */
  branding: DEFAULT_BRANDING,
} as const;

export type SettingKey = keyof typeof SETTING_DEFAULTS;
type Widen<T> = T extends string ? string : T extends boolean ? boolean : T extends number ? number : T extends readonly (infer U)[] ? Widen<U>[] : { [K in keyof T]: Widen<T[K]> };
export type SettingValue<K extends SettingKey> = Widen<(typeof SETTING_DEFAULTS)[K]>;

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const doc = await Setting.findOne({ key }).lean();
  const defaults = SETTING_DEFAULTS[key] as unknown as SettingValue<K>;
  const stored: unknown = doc?.value;
  // Missing or corrupt (non-object) values fall back to the defaults instead of breaking callers.
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return defaults;
  return { ...defaults, ...(stored as object) } as SettingValue<K>;
}

export async function setSetting<K extends SettingKey>(
  key: K,
  value: SettingValue<K> | object,
  updatedBy?: Types.ObjectId | string,
): Promise<SettingValue<K>> {
  await Setting.updateOne({ key }, { $set: { value, updatedBy } }, { upsert: true });
  return value as SettingValue<K>;
}
