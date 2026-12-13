import { StorefrontPageView } from '@/components/StorefrontPageView';
import { QuoteCalculator } from '@/components/QuoteCalculator';
import { hasBlock } from '@/lib/storefront';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('rates', '/rates');

export default async function RatesPage() {
  const { page, settings } = await loadSystemPage('rates');
  // The calculator is the point of this page: keep it even if the CMS page has no calculator block.
  const builtIn = hasBlock(page.blocks, 'calculator') ? null : (
    <section aria-label="Shipping price calculator" id="calculator" className="container scroll-mt-24 py-8 sm:py-12">
      <QuoteCalculator lanes={settings.lanes} />
    </section>
  );
  return (
    <StorefrontPageView page={page} path="/rates" settings={settings} childrenFirst>
      {builtIn}
    </StorefrontPageView>
  );
}
