import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { SITE_URL } from '@/lib/site';
import { CmsImage } from '../CmsImage';
import { JsonLd } from '../JsonLd';
import { CtaLink, Section, SectionHeading, headingId, type BlockProps } from './shared';

export function CardsBlock({ block, ctx, meta }: BlockProps<BlockOf<'cards'>>) {
  const hid = headingId(block.id);
  const items = block.items ?? [];
  const company = ctx.settings.site.companyName;
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid} tone={block.tone}>
      <SectionHeading id={hid} eyebrow={block.eyebrow} heading={block.heading} intro={block.intro} as={meta.isH1 ? 'h1' : 'h2'} />
      {/* Columns follow the count so no card is left alone on the last row (4 → 2×2, or 4 in a row on wide screens). */}
      <ul
        className={cn(
          'mt-8 grid gap-5 sm:mt-10',
          items.length === 2 && 'md:grid-cols-2',
          items.length === 4 && 'md:grid-cols-2 2xl:grid-cols-4',
          (items.length === 3 || items.length >= 5) && 'md:grid-cols-2 lg:grid-cols-3',
        )}
      >
        {items.map((c, i) => (
          <li key={c.id ?? `${i}-${c.title}`} id={c.id} className="flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-line bg-white">
            {c.image?.url && <CmsImage image={c.image} sizes={items.length === 4 ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw'} className="aspect-[16/9] w-full" />}
            <div className="flex flex-1 flex-col p-5 sm:p-6">
              <h3 className="text-xl font-semibold text-navy">{c.title}</h3>
              <p className="mt-2 text-ink-soft">{c.text}</p>
              {(c.points ?? []).length > 0 && (
                <ul className="mt-4 space-y-2">
                  {c.points.map((p) => (
                    <li key={p} className="flex gap-2 text-ink-soft">
                      <span className="text-teal" aria-hidden="true">
                        ✓
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
              )}
              {c.link && (
                <div className="mt-auto pt-4">
                  <CtaLink cta={c.link} variant="text" />
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {block.serviceSchema && items.length > 0 && (
        <JsonLd
          data={items.map((c) => ({
            '@context': 'https://schema.org',
            '@type': 'Service',
            name: c.title,
            description: c.text,
            serviceType: c.title,
            provider: { '@type': 'Organization', name: company, url: SITE_URL },
            areaServed: 'Worldwide',
            url: `${SITE_URL}${ctx.path}${c.id ? `#${c.id}` : ''}`,
            ...(c.image?.url ? { image: c.image.url } : {}),
          }))}
        />
      )}
    </Section>
  );
}
