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
          'mt-10 grid gap-5 sm:mt-14 sm:gap-6',
          items.length === 2 && 'md:grid-cols-2',
          items.length === 4 && 'md:grid-cols-2 2xl:grid-cols-4',
          (items.length === 3 || items.length >= 5) && 'md:grid-cols-2 lg:grid-cols-3',
        )}
      >
        {items.map((c, i) => (
          <li
            key={c.id ?? `${i}-${c.title}`}
            id={c.id}
            data-reveal
            data-reveal-delay={String((i % 2) * 100)}
            className="group card-lift flex scroll-mt-24 flex-col overflow-hidden rounded-3xl border border-line bg-white"
          >
            {c.image?.url && (
              <div className="relative overflow-hidden">
                <CmsImage
                  image={c.image}
                  sizes={items.length === 4 ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw'}
                  className="aspect-[16/9] w-full transition duration-700 group-hover:scale-[1.04]"
                />
                <span className="absolute left-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-sm font-bold text-navy shadow-card backdrop-blur" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
            )}
            <div className="flex flex-1 flex-col p-6 sm:p-7">
              <h3 className="text-xl font-semibold tracking-tight text-navy sm:text-2xl">{c.title}</h3>
              <p className="mt-2 leading-7 text-ink-soft">{c.text}</p>
              {(c.points ?? []).length > 0 && (
                <ul className="mt-4 space-y-2">
                  {c.points.map((p) => (
                    <li key={p} className="flex gap-2 text-ink-soft">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teal-50 text-xs text-teal" aria-hidden="true">
                        ✓
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
              )}
              {c.link && (
                <div className="mt-auto pt-5">
                  <CtaLink cta={c.link} variant="text" className="group-hover:gap-2" />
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
