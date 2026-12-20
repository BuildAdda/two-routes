import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { SITE_URL } from '@/lib/site';
import { CmsImage } from '../CmsImage';
import { JsonLd } from '../JsonLd';
import { JourneySteps } from './JourneySteps';
import { CtaLink, Section, SectionHeading, headingId, type BlockProps } from './shared';

export function StepsBlock({ block, ctx, meta }: BlockProps<BlockOf<'steps'>>) {
  const hid = headingId(block.id);
  const items = block.items ?? [];
  const howTo =
    block.howToSchema && items.length > 0 ? (
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'HowTo',
          name: block.heading,
          description: block.intro,
          step: items.map((s, i) => ({
            '@type': 'HowToStep',
            position: i + 1,
            name: s.title,
            text: s.text,
            ...(s.image?.url ? { image: s.image.url } : {}),
            url: `${SITE_URL}${ctx.path}#${block.anchor ?? hid}`,
          })),
        }}
      />
    ) : null;

  if (block.layout === 'journey') {
    // Full-width dark band; no overflow-hidden here or the sticky scene stops sticking.
    return (
      <section id={block.anchor} data-block={block.id} aria-labelledby={hid} className="relative scroll-mt-24 bg-mesh-light text-ink">
        <div className="container relative pt-16 sm:pt-24">
          <SectionHeading id={hid} eyebrow={block.eyebrow} heading={block.heading} intro={block.intro} as={meta.isH1 ? 'h1' : 'h2'} />
        </div>
        <JourneySteps items={items} />
        {block.cta && (
          <div className="container relative pb-16 sm:pb-24">
            <CtaLink cta={block.cta} variant="accent" />
          </div>
        )}
        {howTo}
      </section>
    );
  }

  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid}>
      <SectionHeading id={hid} eyebrow={block.eyebrow} heading={block.heading} intro={block.intro} as={meta.isH1 ? 'h1' : 'h2'} />
      {block.layout === 'timeline' ? (
        // Timeline: phone = number, text, picture stacked; desktop = full width rows, text beside a picture that
        // alternates sides (no narrow column with empty space on the right).
        <ol className="mt-8 divide-y divide-line border-y border-line sm:mt-10">
          {items.map((s, i) => {
            const hasImage = Boolean(s.image?.url);
            return (
              <li key={`${i}-${s.title}`} className={cn('grid gap-5 py-8 lg:items-center lg:gap-14 lg:py-12', hasImage && 'lg:grid-cols-2')}>
                <div className={cn('flex gap-4', hasImage && i % 2 === 1 && 'lg:order-2')}>
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-teal text-sm font-semibold text-teal" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div className="max-w-xl">
                    <h3 className="text-xl font-semibold text-navy">
                      <span className="sr-only">Step {i + 1}: </span>
                      {s.title}
                    </h3>
                    <p className="mt-2 leading-7 text-ink-soft">{s.text}</p>
                  </div>
                </div>
                {hasImage && <CmsImage image={s.image} sizes="(min-width: 1024px) 560px, 92vw" className="aspect-[16/10] w-full rounded-xl" />}
              </li>
            );
          })}
        </ol>
      ) : (
        <ol className={cn('mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2', items.length >= 4 ? 'lg:grid-cols-4' : items.length === 3 ? 'lg:grid-cols-3' : '')}>
          {items.map((s, i) => (
            <li key={`${i}-${s.title}`} className="rounded-2xl border border-line bg-white p-5">
              {s.image?.url && <CmsImage image={s.image} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 90vw" className="mb-4 aspect-[16/10] w-full rounded-xl" />}
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 font-bold text-teal" aria-hidden="true">
                {i + 1}
              </span>
              <h3 className="mt-3 text-lg font-semibold text-navy">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
              </h3>
              <p className="mt-1 text-ink-soft">{s.text}</p>
            </li>
          ))}
        </ol>
      )}
      {block.cta && (
        <div className="mt-8">
          <CtaLink cta={block.cta} variant="accent" />
        </div>
      )}
      {howTo}
    </Section>
  );
}
