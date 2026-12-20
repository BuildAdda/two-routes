import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { FeatureIcon } from './icons';
import { CtaLink, Section, SectionHeading, headingId, type BlockProps } from './shared';

const COLS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' };

/** v2: an open list (no card boxes): small teal icon, title and text, separated by a hairline on top. */
export function FeaturesBlock({ block, meta }: BlockProps<BlockOf<'features'>>) {
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid} tone={block.tone}>
      <SectionHeading id={hid} eyebrow={block.eyebrow} heading={block.heading} intro={block.intro} as={meta.isH1 ? 'h1' : 'h2'} />
      <ul className={cn('mt-10 grid gap-x-10 gap-y-8 sm:mt-14 sm:gap-y-12', COLS[block.columns] ?? COLS[4])}>
        {(block.items ?? []).map((f, i) => (
          <li
            key={`${i}-${f.title}`}
            data-reveal
            data-reveal-delay={String((i % 4) * 80)}
            className="flex gap-4 border-t border-line pt-6 sm:flex-col sm:gap-5"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-lg text-teal">
              <FeatureIcon name={f.icon} className="h-5 w-5 leading-none" />
            </span>
            <div>
              <h3 className="text-lg font-semibold text-navy">{f.title}</h3>
              <p className="mt-1.5 leading-7 text-ink-soft">{f.text}</p>
            </div>
          </li>
        ))}
      </ul>
      {block.cta && (
        <div className="mt-12">
          <CtaLink cta={block.cta} variant="accent" />
        </div>
      )}
    </Section>
  );
}
