import type { Metadata } from 'next';
import { BlockRenderer } from '@/components/blocks/BlockRenderer';
import { cmsPageMeta } from '@/lib/seo';
import { getSiteSettings } from '@/lib/site';
import { getSystemPage } from '@/lib/storefront';

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const [page, settings] = await Promise.all([getSystemPage('home'), getSiteSettings()]);
  return cmsPageMeta({ ...page, title: page.seo.title || settings.branding.defaultTitle }, '/', settings, {
    absoluteTitle: true,
    description: page.seo.description || settings.branding.defaultDescription,
  });
}

/** Home page = the CMS "home" page's blocks (banner slider, calculator, steps, …). */
export default async function HomePage() {
  const [page, settings] = await Promise.all([getSystemPage('home'), getSiteSettings()]);
  // data-theme-scope: festival theme decorations/effects target the home hero only (display: contents, no box).
  return (
    <div data-theme-scope="home" className="contents">
      <BlockRenderer blocks={page.blocks} ctx={{ settings, path: '/', pageTitle: page.title }} ownsH1 />
    </div>
  );
}
