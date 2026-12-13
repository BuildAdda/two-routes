import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { CtaLink, headingId, type BlockProps } from './shared';

const TONE = { dark: 'bg-navy text-white', orange: 'bg-orange text-navy-900', light: 'bg-surface text-ink' } as const;

export function CtaBlock({ block, meta }: BlockProps<BlockOf<'cta'>>) {
  const hid = headingId(block.id);
  const H = meta.isH1 ? 'h1' : 'h2';
  const tone = block.tone && block.tone in TONE ? block.tone : 'dark';
  return (
    <section id={block.anchor} data-block={block.id} aria-labelledby={hid} className={cn('py-12 sm:py-16', TONE[tone])}>
      <div className="container flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <H id={hid} className={cn('h2-fluid', tone === 'dark' ? 'text-white' : 'text-navy')}>
            {block.heading}
          </H>
          {block.text && <p className={cn('lead-fluid mt-2', tone === 'dark' ? 'text-navy-100' : tone === 'orange' ? 'text-navy' : 'text-ink-soft')}>{block.text}</p>}
        </div>
        <div className="flex w-full flex-col gap-3 xs:w-auto xs:flex-row">
          <CtaLink cta={block.primaryCta} variant={tone === 'orange' ? 'primary' : 'accent'} />
          <CtaLink cta={block.secondaryCta} variant={tone === 'dark' ? 'outline-light' : 'outline'} />
        </div>
      </div>
    </section>
  );
}
