import { StorefrontPageView } from '@/components/StorefrontPageView';
import { StoreList } from '@/components/StoreList';
import { JsonLd } from '@/components/JsonLd';
import { getStores } from '@/lib/content';
import { SITE_URL } from '@/lib/site';
import { hasBlock } from '@/lib/storefront';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 600;
export const generateMetadata = systemPageMetadata('stores', '/stores');

export default async function StoresPage() {
  const { page, settings } = await loadSystemPage('stores');
  const hasDirectory = hasBlock(page.blocks, 'storeGrid', (b) => b.showFilter === true);
  const stores = hasDirectory ? [] : await getStores();
  return (
    <StorefrontPageView page={page} path="/stores" settings={settings} childrenFirst>
      {!hasDirectory && (
        <section aria-label="Store directory" className="container py-8 sm:py-12">
          <StoreList stores={stores} />
          {stores.length > 0 && (
            <JsonLd
              data={{
                '@context': 'https://schema.org',
                '@type': 'ItemList',
                name: page.title,
                url: `${SITE_URL}/stores`,
                numberOfItems: stores.length,
                itemListElement: stores.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, ...(/^https?:\/\//.test(s.url) ? { url: s.url } : {}) })),
              }}
            />
          )}
        </section>
      )}
    </StorefrontPageView>
  );
}
