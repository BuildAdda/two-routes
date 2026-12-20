import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { QuoteCalculator } from '../QuoteCalculator';
import { headingId, type BlockProps } from './shared';

export function CalculatorBlock({ block, ctx, meta }: BlockProps<BlockOf<'calculator'>>) {
  const hid = headingId(block.id);
  // A compact calculator right under a hero/banner sits close under it (Minimalism: no floating over the banner card).
  const overlap = block.compact && (meta.prevType === 'bannerSlider' || meta.prevType === 'hero');
  return (
    <section id={block.anchor ?? 'calculator'} data-block={block.id} aria-labelledby={hid} className={cn('scroll-mt-24', overlap ? 'relative bg-gradient-to-b from-surface to-white pb-6 pt-8 sm:pt-10' : block.compact ? 'py-10' : 'section')}>
      <div className="container">
        {/* Floating over a banner, an outside heading would sit on the banner art: put it inside the card. */}
        {!(overlap && block.heading) && (
          <h2 id={hid} className={cn(block.heading ? 'h2-fluid mb-5 text-navy' : 'sr-only')}>
            {block.heading || 'Shipping price calculator'}
          </h2>
        )}
        <QuoteCalculator lanes={ctx.settings.lanes} initialCountry={ctx.country} compact={block.compact} headingId={hid} title={overlap ? block.heading : undefined} />
      </div>
    </section>
  );
}
