import type { BlockOf } from '@tworoutes/shared';
import { getStores } from '@/lib/content';
import { isExternalHref } from '@/lib/format';
import { SITE_URL } from '@/lib/site';
import { JsonLd } from '../JsonLd';
import { StoreCard } from '../StoreCard';
import { StoreList } from '../StoreList';
import { StoreMarquee } from './StoreMarquee';
import { CtaLink, Section, SectionHeading, headingId, type BlockProps } from './shared';

export async function StoreGridBlock({ block, ctx, meta }: BlockProps<BlockOf<'storeGrid'>>) {
  const all = await getStores();
  if (all.length === 0) return null;
  const stores = block.showFilter ? all : all.slice(0, block.limit);
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid}>
      <SectionHeading
        id={hid}
        eyebrow={block.eyebrow}
        heading={block.heading}
        as={meta.isH1 ? 'h1' : 'h2'}
        action={!block.showFilter && block.cta ? <CtaLink cta={block.cta} variant="text" className="hidden sm:inline-flex" /> : undefined}
      />
      {!block.showFilter && <StoreMarquee stores={all} />}
      <div className="mt-8">
        {block.showFilter ? (
          <StoreList stores={stores} />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {stores.map((s) => (
              <li key={s._id}>
                <StoreCard store={s} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {!block.showFilter && block.cta && (
        <div className="mt-6 sm:hidden">
          <CtaLink cta={block.cta} variant="text" />
        </div>
      )}
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          ...(block.heading ? { name: block.heading } : {}),
          url: `${SITE_URL}${ctx.path}`,
          numberOfItems: stores.length,
          itemListElement: stores.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.name, ...(isExternalHref(s.url) ? { url: s.url } : {}) })),
        }}
      />
    </Section>
  );
}
