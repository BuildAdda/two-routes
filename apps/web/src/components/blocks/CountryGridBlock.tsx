import Link from 'next/link';
import type { BlockOf } from '@tworoutes/shared';
import { SITE_URL } from '@/lib/site';
import { sortByName } from '@/lib/format';
import { JsonLd } from '../JsonLd';
import { CtaLink, Section, SectionHeading, headingId, lower, type BlockProps } from './shared';

export function CountryGridBlock({ block, ctx, meta }: BlockProps<BlockOf<'countryGrid'>>) {
  const active = (ctx.settings.lanes?.destinations ?? []).filter((d) => d?.code && d.name);
  const byCode = new Map(active.map((d) => [d.code.toUpperCase(), d]));
  const wanted = (block.countries ?? []).filter(Boolean).map((c) => c.toUpperCase());
  const picked = wanted.length > 0 ? wanted.map((code) => byCode.get(code)).filter((d): d is (typeof active)[number] => Boolean(d)) : sortByName(active);
  const list = picked.slice(0, block.limit);
  if (list.length === 0) return null;
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid} tone="surface">
      <SectionHeading id={hid} eyebrow={block.eyebrow} heading={block.heading} intro={block.intro} as={meta.isH1 ? 'h1' : 'h2'} />
      <ul className="mt-8 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
        {list.map((d) => (
          <li key={d.code}>
            <Link href={`/ship-to/${lower(d.code)}`} className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-line bg-white px-3 py-3 transition duration-300 hover:-translate-y-0.5 hover:border-teal-100 hover:shadow-soft sm:px-4">
              <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-50 to-orange-50 text-sm font-bold text-teal ring-1 ring-teal-100 transition group-hover:from-teal group-hover:to-teal-500 group-hover:text-white xs:inline-flex" aria-hidden="true">
                {d.code}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-navy">{d.name}</span>
                <span className="block text-sm text-ink-mute">{d.quotable ? 'See prices' : 'Quote on request'}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {block.cta && (
        <div className="mt-6">
          <CtaLink cta={block.cta} variant="text" />
        </div>
      )}
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          ...(block.heading ? { name: block.heading } : {}),
          itemListElement: list.map((d, i) => ({ '@type': 'ListItem', position: i + 1, name: d.name, url: `${SITE_URL}/ship-to/${lower(d.code)}` })),
        }}
      />
    </Section>
  );
}
