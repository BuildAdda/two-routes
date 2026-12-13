// Safe, minimal defaults shown ONLY when the API is unreachable or a system
// page has not been created in Admin yet. Real content always comes from Admin.
import { DESTINATION_COUNTRIES, type Branding, type Navigation, type PublicLanes } from '@tworoutes/shared';
import type { SiteInfo } from './site';

export const FALLBACK_SITE: SiteInfo = {
  companyName: 'TwoRoutes',
  supportEmail: 'support@tworoutes.in',
  contactEmail: 'contactus@tworoutes.in',
  phone: '',
  whatsapp: '',
  officeAddress: '',
  social: {},
};

export const FALLBACK_LANES: PublicLanes = {
  origins: [{ code: 'IN', name: 'India' }],
  destinations: DESTINATION_COUNTRIES.map((c) => ({
    code: c.code,
    name: c.name,
    zone: c.zone,
    quotable: true,
  })),
  defaultOrigin: 'IN',
};

export const FALLBACK_NAVIGATION: Navigation = {
  header: [
    { label: 'How it works', href: '/how-it-works', newTab: false },
    { label: 'Rates', href: '/rates', newTab: false },
    { label: 'Services', href: '/services', newTab: false },
    { label: 'Stores', href: '/stores', newTab: false },
    { label: 'Help', href: '/faqs', newTab: false },
  ],
  mobileExtra: [
    { label: 'Ship to', href: '/ship-to', newTab: false },
    { label: 'Blog', href: '/blog', newTab: false },
    { label: 'Contact us', href: '/contact', newTab: false },
  ],
  footerColumns: [
    {
      title: 'Service',
      links: [
        { label: 'How it works', href: '/how-it-works', newTab: false },
        { label: 'Services', href: '/services', newTab: false },
        { label: 'Rates & calculator', href: '/rates', newTab: false },
        { label: 'Countries we ship to', href: '/ship-to', newTab: false },
      ],
    },
    {
      title: 'Help',
      links: [
        { label: 'FAQs & help centre', href: '/faqs', newTab: false },
        { label: 'Prohibited items', href: '/prohibited-items', newTab: false },
        { label: 'Blog & guides', href: '/blog', newTab: false },
        { label: 'Contact us', href: '/contact', newTab: false },
      ],
    },
    {
      title: 'Company',
      links: [
        { label: 'About us', href: '/about', newTab: false },
        { label: 'Supported stores', href: '/stores', newTab: false },
      ],
    },
  ],
  footerTagline: 'Shop from any store in India and we ship it to you, worldwide.',
  footerNote: undefined,
  headerCta: { loggedOutLabel: 'Sign up free', loggedInLabel: 'My account' },
};

export const FALLBACK_BRANDING: Branding = {
  defaultTitle: 'TwoRoutes — Shop India, ship worldwide',
  titleTemplate: '%s | TwoRoutes',
  defaultDescription:
    'Get your own address in India, shop from any Indian store and we combine your parcels and ship them to you abroad.',
  keywords: [],
  announcement: { enabled: false, tone: 'navy' },
  verification: {},
  theme: { key: 'default', effects: true, decorateLogo: true },
  themeSchedule: [],
};

/** Policy titles used for links/fallbacks when the API is down. */
export const POLICY_TITLES: Record<string, string> = {
  privacy: 'Privacy Policy',
  terms: 'Terms & Conditions',
  'refund-policy': 'Refund Policy',
  'shipping-policy': 'Shipping Policy',
  'cancellation-policy': 'Cancellation Policy',
  'cookie-policy': 'Cookie Policy',
};

export interface FallbackPage {
  slug: string;
  kind: 'system' | 'policy';
  title: string;
  intro?: string;
  /** Raw blocks; validated by the block renderer like CMS data. */
  blocks: unknown[];
}

const ctaBlock = (id: string) => ({
  id,
  type: 'cta',
  heading: 'Ready to shop from India?',
  text: 'Create a free account and get your address in under a minute.',
  primaryCta: { label: 'Sign up free', href: '/signup' },
  secondaryCta: { label: 'Check rates', href: '/rates' },
  tone: 'dark',
});

const SYSTEM: Record<string, FallbackPage> = {
  home: {
    slug: 'home',
    kind: 'system',
    title: 'Shop India. Ship worldwide.',
    blocks: [
      {
        id: 'fb-banner',
        type: 'bannerSlider',
        placement: 'home_hero',
        fallbackHeading: 'Shop India. Ship worldwide.',
        fallbackText: 'Your own address in India. We combine your parcels and ship them to you abroad.',
      },
      { id: 'fb-calc', type: 'calculator', compact: true },
      {
        id: 'fb-countries',
        type: 'countryGrid',
        heading: 'Where we ship',
        limit: 12,
        cta: { label: 'All countries', href: '/ship-to' },
      },
      ctaBlock('fb-cta'),
    ],
  },
  'how-it-works': {
    slug: 'how-it-works',
    kind: 'system',
    title: 'How it works',
    intro: 'From an Indian store to your door abroad.',
    blocks: [ctaBlock('fb-cta')],
  },
  services: {
    slug: 'services',
    kind: 'system',
    title: 'Our services',
    intro: 'Simple, transparent shipping from India to the world.',
    blocks: [ctaBlock('fb-cta')],
  },
  about: { slug: 'about', kind: 'system', title: 'About us', blocks: [ctaBlock('fb-cta')] },
  rates: {
    slug: 'rates',
    kind: 'system',
    title: 'Shipping rates & calculator',
    intro: 'Enter your parcel details to compare services.',
    blocks: [],
  },
  contact: {
    slug: 'contact',
    kind: 'system',
    title: 'Contact us',
    intro: 'We usually reply within one working day.',
    blocks: [
      {
        id: 'fb-grievance',
        type: 'richText',
        anchor: 'grievance-officer',
        heading: 'Grievance Officer',
        html: '<p>If you are not happy with how we handled your complaint, write to us using the form or email above and ask for the Grievance Officer. We acknowledge every complaint within 48 hours.</p>',
      },
    ],
  },
  stores: { slug: 'stores', kind: 'system', title: 'Stores you can shop', blocks: [] },
  faqs: {
    slug: 'faqs',
    kind: 'system',
    title: 'Help centre',
    intro: 'Search our answers or send us a support request.',
    blocks: [],
  },
  blog: { slug: 'blog', kind: 'system', title: 'Blog & guides', blocks: [] },
  'prohibited-items': {
    slug: 'prohibited-items',
    kind: 'system',
    title: 'Prohibited & restricted items',
    intro: 'Please check this list before you buy.',
    blocks: [],
  },
  'ship-to': { slug: 'ship-to', kind: 'system', title: 'Countries we ship to', blocks: [] },
};

export function fallbackPage(slug: string): FallbackPage | null {
  if (SYSTEM[slug]) return SYSTEM[slug];
  const policyTitle = POLICY_TITLES[slug];
  if (policyTitle) {
    return {
      slug,
      kind: 'policy',
      title: policyTitle,
      blocks: [
        {
          id: 'fb-policy',
          type: 'richText',
          html: '<p>This page is being updated. Please check back shortly, or contact us if you need a copy today.</p>',
        },
      ],
    };
  }
  return null;
}
