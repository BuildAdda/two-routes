import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { CookieConsent } from '@/components/CookieConsent';
import { CurrencyProvider } from '@/components/Currency';
import { JsonLd } from '@/components/JsonLd';
import { ThemeBoot } from '@/components/theme/ThemeBoot';
import { absoluteUrl, DEFAULT_OG_PATH } from '@/lib/seo';
import { SITE_URL, getSiteSettings } from '@/lib/site';
import { themeAttributes } from '@/lib/theme';
import { resolveActiveTheme } from '@tworoutes/shared';
import './globals.css';
import './themes.css';

const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' });
// Headings only (see globals.css); body text stays Inter.
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-display' });

export async function generateMetadata(): Promise<Metadata> {
  const { branding, site } = await getSiteSettings();
  const og = branding.ogDefault?.url ? absoluteUrl(branding.ogDefault.url) : absoluteUrl(DEFAULT_OG_PATH);
  const other: Record<string, string> = {};
  if (branding.verification?.bing) other['msvalidate.01'] = branding.verification.bing;
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: branding.defaultTitle, template: branding.titleTemplate },
    description: branding.defaultDescription,
    applicationName: site.companyName,
    keywords: branding.keywords?.length ? branding.keywords : undefined,
    openGraph: { siteName: site.companyName, type: 'website', locale: 'en_IN', images: [{ url: og }] },
    twitter: { card: 'summary_large_image', images: [og] },
    icons: { icon: branding.favicon || '/favicon.svg' },
    formatDetection: { telephone: false },
    verification: { google: branding.verification?.google || undefined, other },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b2545',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { site, branding } = await getSiteSettings();
  const sameAs = Object.values(site.social ?? {}).filter(
    (v) => typeof v === 'string' && /^https?:\/\//.test(v),
  );
  const logo = branding.logo?.url ? absoluteUrl(branding.logo.url) : `${SITE_URL}/favicon.svg`;
  const contactPoint = [
    {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: site.supportEmail,
      ...(site.phone ? { telephone: site.phone } : {}),
      availableLanguage: ['English', 'Hindi'],
    },
  ];
  // Festival theme for first paint (cached with the page); ThemeBoot re-checks with the visitor's clock and handles ?theme= previews.
  const theme = themeAttributes(resolveActiveTheme(branding));
  return (
    <html
      lang="en-IN"
      className={`${inter.variable} ${jakarta.variable}`}
      {...theme}
      suppressHydrationWarning
    >
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-skip focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-navy focus:shadow-pop"
        >
          Skip to content
        </a>
        <CurrencyProvider>{children}</CurrencyProvider>
        <CookieConsent gaMeasurementId={branding.gaMeasurementId} />
        <ThemeBoot theme={branding.theme} themeSchedule={branding.themeSchedule} />
        <JsonLd
          data={[
            {
              '@context': 'https://schema.org',
              '@type': 'Organization',
              '@id': `${SITE_URL}/#organization`,
              name: site.legalName || site.companyName,
              url: SITE_URL,
              logo,
              email: site.contactEmail,
              ...(site.phone ? { telephone: site.phone } : {}),
              ...(sameAs.length > 0 ? { sameAs } : {}),
              contactPoint,
            },
            {
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              '@id': `${SITE_URL}/#website`,
              name: site.companyName,
              url: SITE_URL,
              publisher: { '@id': `${SITE_URL}/#organization` },
            },
          ]}
        />
      </body>
    </html>
  );
}
