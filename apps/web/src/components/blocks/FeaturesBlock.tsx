import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { FeatureIcon } from './icons';
import { CtaLink, Section, SectionHeading, headingId, type BlockProps } from './shared';

const COLS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' };

export function FeaturesBlock({ block, meta }: BlockProps<BlockOf<'features'>>) {
  const hid = headingId(block.id);
  const dark = block.tone === 'dark';
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid} tone={block.tone}>
      <SectionHeading id={hid} eyebrow={block.eyebrow} heading={block.heading} intro={block.intro} dark={dark} as={meta.isH1 ? 'h1' : 'h2'} />
      <ul className={cn('mt-8 grid gap-6 sm:mt-10', COLS[block.columns] ?? COLS[4])}>
        {(block.items ?? []).map((f, i) => (
          <li key={`${i}-${f.title}`} className="flex gap-4 sm:flex-col sm:gap-3">
            <span className={cn('inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl', dark ? 'bg-white/10 text-orange' : 'bg-teal-50 text-teal')}>
              <FeatureIcon name={f.icon} className="h-6 w-6 leading-none" />
            </span>
            <div>
              <h3 className={cn('font-semibold', dark ? 'text-white' : 'text-navy')}>{f.title}</h3>
              <p className={cn('mt-1', dark ? 'text-navy-100' : 'text-ink-soft')}>{f.text}</p>
            </div>
          </li>
        ))}
      </ul>
      {block.cta && (
        <div className="mt-10">
          <CtaLink cta={block.cta} variant="accent" />
        </div>
      )}
    </Section>
  );
}
