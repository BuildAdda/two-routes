import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Alert } from '@tworoutes/ui';
import { BlockRenderer } from '@/components/blocks/BlockRenderer';
import { FaqListBlock } from '@/components/blocks/FaqListBlock';
import { JsonLd } from '@/components/JsonLd';
import { PageHero } from '@/components/PageHero';
import { QuoteCalculator } from '@/components/QuoteCalculator';
import { cmsPageMeta } from '@/lib/seo';
import { SITE_URL, defaultOrigin, getSiteSettings, type SiteSettings } from '@/lib/site';
import { fetchDestination, getSitemapData, getSystemPage, hasBlock, type DestinationInfo } from '@/lib/storefront';

export const revalidate = 600;
export const dynamicParams = true;

export async function generateStaticParams() {
  const { destinations } = await getSitemapData(true);
  return destinations.filter((d) => typeof d?.code === 'string' && /^[a-z]{2}$/i.test(d.code)).map((d) => ({ code: d.code.toLowerCase() }));
}

/** Active destination from the API; if the API is down, the (cached/fallback) lanes list decides. */
async function loadDestination(code: string, settings: SiteSettings): Promise<DestinationInfo | null> {
  if (!/^[a-z]{2}$/i.test(code)) return null;
  const res = await fetchDestination(code);
  if (res.status === 'ok') return res.data;
  if (res.status === 'not_found') return null;
  return settings.lanes.destinations.find((d) => d.code === code.toUpperCase()) ?? null;
}

/** Template text may use {country} and {origin}, e.g. "Shipping to {country}". */
function fillTemplate<T>(value: T, vars: Record<string, string>): T {
  if (typeof value === 'string') return value.replace(/\{(country|origin)\}/g, (_, k: string) => vars[k] ?? '') as T;
  if (Array.isArray(value)) return value.map((v) => fillTemplate(v, vars)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillTemplate(v, vars)])) as T;
  return value;
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const settings = await getSiteSettings();
  const [dest, template] = await Promise.all([loadDestination(code, settings), getSystemPage('ship-to')]);
  if (!dest) return { title: 'Country not found', robots: { index: false } };
  const origin = defaultOrigin(settings.lanes)?.name ?? 'India';
  const title = `Ship from ${origin} to ${dest.name}`;
  return cmsPageMeta({ title, heroImage: template.heroImage, seo: {} }, `/ship-to/${code.toLowerCase()}`, settings, {
    title: `${title} — prices & delivery times`,
    description: `Send parcels from ${origin} to ${dest.name}: ${dest.quotable ? 'instant prices, ' : ''}delivery times, customs tips and FAQs. Shop any store in ${origin} with your own address.`,
  });
}

export default async function ShipToCountryPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (code !== code.toLowerCase()) permanentRedirect(`/ship-to/${code.toLowerCase()}`);
  const settings = await getSiteSettings();
  const [dest, template] = await Promise.all([loadDestination(code, settings), getSystemPage('ship-to')]);
  if (!dest) notFound();

  const origin = defaultOrigin(settings.lanes)?.name ?? 'India';
  const path = `/ship-to/${code}`;
  const title = `Ship from ${origin} to ${dest.name}`;
  // The country page has its own calculator, so a calculator in the template is skipped.
  const blocks = fillTemplate(template.blocks, { country: dest.name, origin }).filter((b) => (b as { type?: string } | null)?.type !== 'calculator');
  const ctx = { settings, path, pageTitle: title, country: dest.code };

  return (
    <>
      <PageHero
        title={title}
        intro={dest.quotable ? `Get an instant price, choose a delivery speed and track your parcel all the way to ${dest.name}.` : `We deliver to ${dest.name}. Prices are shared on request — contact us for a quote.`}
        crumbs={[
          { name: template.title, path: '/ship-to' },
          { name: dest.name, path },
        ]}
      />

      <section aria-labelledby="calc-title" id="calculator" className="section scroll-mt-24">
        <div className="container">
          <h2 id="calc-title" className="h2-fluid mb-5 text-navy">
            Shipping price to {dest.name}
          </h2>
          <QuoteCalculator lanes={settings.lanes} initialCountry={dest.code} headingId="calc-title" />
          {dest.note && (
            <div className="mt-4 max-w-3xl">
              <Alert tone="info">
                <b>Good to know:</b> {dest.note}
              </Alert>
            </div>
          )}
        </div>
      </section>

      {dest.quotable && settings.services.length > 0 && (
        <section aria-labelledby="services-title" className="section bg-surface">
          <div className="container">
            <h2 id="services-title" className="h2-fluid text-navy">
              Delivery options to {dest.name}
            </h2>
            <ul className="mt-6 grid gap-4 md:grid-cols-3">
              {settings.services.map((s) => (
                <li key={s.code} className="rounded-2xl border border-line bg-white p-5">
                  <h3 className="text-lg font-semibold text-navy">{s.name}</h3>
                  <p className="mt-1 text-ink-soft">
                    Usually <b className="text-ink">{s.etaDays}</b> after dispatch
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-ink-mute">Delivery times are estimates and can change during customs checks or holidays.</p>
          </div>
        </section>
      )}

      <BlockRenderer blocks={blocks} ctx={ctx} />

      {!hasBlock(blocks, 'faqList') && (
        <FaqListBlock
          ctx={ctx}
          meta={{ isH1: false, emitFaqSchema: true, index: 99 }}
          block={{ id: 'ship-to-faq', type: 'faqList', visible: true, heading: `Questions about shipping to ${dest.name}`, categories: [], limit: 6, searchable: false, faqSchema: true }}
        />
      )}

      <section className="py-10">
        <div className="container text-center">
          <Link href="/ship-to" className="inline-flex min-h-[44px] items-center font-semibold text-teal hover:underline">
            ← See all countries we ship to
          </Link>
        </div>
      </section>

      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: title,
          serviceType: 'International parcel shipping',
          description: `Parcel forwarding and shipping from ${origin} to ${dest.name}.`,
          provider: { '@type': 'Organization', name: settings.site.companyName, url: SITE_URL },
          areaServed: { '@type': 'Country', name: dest.name, identifier: dest.code },
          url: `${SITE_URL}${path}`,
        }}
      />
    </>
  );
}
