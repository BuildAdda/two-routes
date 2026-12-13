import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RESERVED_SLUGS } from '@tworoutes/shared';
import { EmptyState } from '@tworoutes/ui';
import { StorefrontPageView } from '@/components/StorefrontPageView';
import { cmsPageMeta } from '@/lib/seo';
import { getSiteSettings } from '@/lib/site';
import { fetchPage, getSitemapData } from '@/lib/storefront';

export const revalidate = 300;
export const dynamicParams = true;

const RESERVED = new Set<string>(RESERVED_SLUGS);
const SLUG_RX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Only admin-created "custom" pages are served here; system/policy pages have their own routes. */
async function loadCustom(slug: string) {
  if (!SLUG_RX.test(slug) || slug.length > 80 || RESERVED.has(slug)) return { status: 'not_found' as const };
  const res = await fetchPage(slug);
  if (res.status === 'ok' && res.page.kind !== 'custom') return { status: 'not_found' as const };
  return res;
}

export async function generateStaticParams() {
  const { pages } = await getSitemapData(true);
  return pages.filter((p) => p.kind === 'custom' && SLUG_RX.test(p.slug) && !RESERVED.has(p.slug)).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [res, settings] = await Promise.all([loadCustom(slug), getSiteSettings()]);
  if (res.status === 'ok') return cmsPageMeta(res.page, `/${slug}`, settings);
  return { title: res.status === 'not_found' ? 'Page not found' : 'Temporarily unavailable', robots: { index: false, follow: false } };
}

export default async function CustomPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [res, settings] = await Promise.all([loadCustom(slug), getSiteSettings()]);
  if (res.status === 'not_found') notFound();
  if (res.status === 'error') {
    // API unreachable: show a calm message instead of a 404 or a crash.
    return (
      <div className="container py-16">
        <EmptyState title="This page is temporarily unavailable" text="Please try again in a few minutes." />
      </div>
    );
  }
  if (res.status !== 'ok' || !res.page) notFound();
  return <StorefrontPageView page={res.page} path={`/${slug}`} settings={settings} />;
}
