import 'server-only';
import type { Metadata } from 'next';
import { cmsPageMeta } from './seo';
import { getSiteSettings } from './site';
import { getSystemPage } from './storefront';

/** generateMetadata for a built-in route backed by a CMS system/policy page. */
export function systemPageMetadata(slug: string, path: string) {
  return async function generateMetadata(): Promise<Metadata> {
    const [page, settings] = await Promise.all([getSystemPage(slug), getSiteSettings()]);
    return cmsPageMeta(page, path, settings, page.isFallback ? { noIndex: page.kind === 'policy' } : {});
  };
}

export async function loadSystemPage(slug: string) {
  const [page, settings] = await Promise.all([getSystemPage(slug), getSiteSettings()]);
  return { page, settings };
}
