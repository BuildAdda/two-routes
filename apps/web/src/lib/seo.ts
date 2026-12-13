import type { Metadata } from 'next';
import type { Branding } from '@tworoutes/shared';
import { SITE_URL, type SiteSettings } from './site';

/** Built-in social image (generated) used when Admin has not set one. */
export const DEFAULT_OG_PATH = '/og-image';

export const absoluteUrl = (pathOrUrl: string) => (/^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${SITE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`);

interface MetaInput {
  title: string;
  description?: string;
  path: string;
  image?: string;
  imageAlt?: string;
  noIndex?: boolean;
  canonical?: string;
  /** Use the title as-is (home page) instead of the branding template. */
  absoluteTitle?: boolean;
  type?: 'website' | 'article';
  publishedTime?: string;
  modifiedTime?: string;
}

export function pageMeta(opts: MetaInput, branding?: Pick<Branding, 'defaultDescription' | 'ogDefault' | 'keywords'>): Metadata {
  const url = opts.canonical || `${SITE_URL}${opts.path}`;
  const description = opts.description || branding?.defaultDescription || '';
  const imageUrl = absoluteUrl(opts.image || branding?.ogDefault?.url || DEFAULT_OG_PATH);
  const images = [{ url: imageUrl, alt: opts.imageAlt || branding?.ogDefault?.alt || opts.title }];
  return {
    title: opts.absoluteTitle ? { absolute: opts.title } : opts.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: opts.title,
      description,
      url,
      type: opts.type ?? 'website',
      locale: 'en_IN',
      images,
      ...(opts.type === 'article' ? { publishedTime: opts.publishedTime, modifiedTime: opts.modifiedTime } : {}),
    },
    twitter: { card: 'summary_large_image', title: opts.title, description, images: [imageUrl] },
    robots: opts.noIndex ? { index: false, follow: false } : undefined,
  };
}

/** Metadata for a CMS-driven page (system, custom, policy). */
export function cmsPageMeta(
  page: { title: string; intro?: string; heroImage?: { url: string; alt?: string }; seo?: { title?: string; description?: string; ogImage?: string; noIndex?: boolean; canonical?: string }; isFallback?: boolean },
  path: string,
  settings: Pick<SiteSettings, 'branding'>,
  extra: Partial<MetaInput> = {},
): Metadata {
  const seo = page.seo ?? {};
  return pageMeta(
    {
      title: seo.title || page.title,
      description: seo.description || page.intro,
      path,
      image: seo.ogImage || page.heroImage?.url,
      imageAlt: page.heroImage?.alt,
      noIndex: Boolean(seo.noIndex),
      canonical: seo.canonical,
      ...extra,
    },
    settings.branding,
  );
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: `${SITE_URL}${item.path}` })),
  };
}

export function organizationRef(companyName: string) {
  return { '@type': 'Organization', name: companyName, url: SITE_URL };
}
