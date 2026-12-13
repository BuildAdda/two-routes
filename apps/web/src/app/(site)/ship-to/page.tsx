import { CountryDirectory } from '@/components/CountryDirectory';
import { JsonLd } from '@/components/JsonLd';
import { PageHero } from '@/components/PageHero';
import { cmsPageMeta } from '@/lib/seo';
import { SITE_URL, defaultOrigin, getSiteSettings } from '@/lib/site';
import { getSystemPage } from '@/lib/storefront';

export const revalidate = 600;

export async function generateMetadata() {
  const [page, settings] = await Promise.all([getSystemPage('ship-to'), getSiteSettings()]);
  const origin = defaultOrigin(settings.lanes)?.name ?? 'India';
  const n = settings.lanes.destinations.length;
  return cmsPageMeta(page, '/ship-to', settings, {
    title: page.seo.title || page.title,
    description: page.seo.description || page.intro || `We ship parcels from ${origin} to ${n} countries. Find your country to see prices, delivery times and customs tips.`,
  });
}

/** Directory of every active destination. The CMS "ship-to" page gives the title/intro; its blocks are the template for each country page. */
export default async function ShipToIndex() {
  const [page, settings] = await Promise.all([getSystemPage('ship-to'), getSiteSettings()]);
  const countries = settings.lanes.destinations;
  const origin = defaultOrigin(settings.lanes)?.name ?? 'India';
  return (
    <>
      <PageHero
        title={page.title}
        intro={page.intro || `We ship from ${origin} to ${countries.length} countries. Pick yours to see prices and delivery times.`}
        image={page.heroImage}
        crumbs={[{ name: page.title, path: '/ship-to' }]}
      />
      <div className="container py-10">
        <CountryDirectory countries={countries.map((c) => ({ code: c.code, name: c.name, quotable: c.quotable }))} />
      </div>
      {countries.length > 0 && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: page.title,
            numberOfItems: countries.length,
            itemListElement: countries.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: `${SITE_URL}/ship-to/${c.code.toLowerCase()}` })),
          }}
        />
      )}
    </>
  );
}
