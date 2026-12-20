import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { CtaLink, headingId, type BlockProps } from './shared';

// v2 white theme: every tone is a large, light rounded card; the tone only changes the tint of its light.
const CARD = {
  dark: 'bg-mesh-light',
  orange: 'bg-[radial-gradient(60%_80%_at_100%_0%,rgba(254,243,199,0.9),transparent_70%),radial-gradient(50%_70%_at_0%_100%,rgba(204,251,241,0.7),transparent_70%)] bg-white',
  light: 'bg-surface',
} as const;

export function CtaBlock({ block, meta }: BlockProps<BlockOf<'cta'>>) {
  const hid = headingId(block.id);
  const H = meta.isH1 ? 'h1' : 'h2';
  const tone = block.tone && block.tone in CARD ? block.tone : 'orange';
  return (
    <section id={block.anchor} data-block={block.id} aria-labelledby={hid} className="bg-white py-12 sm:py-20">
      <div className="container">
        <div data-reveal className={cn('relative overflow-hidden rounded-[2rem] border border-line px-6 py-12 shadow-soft sm:px-12 sm:py-16', CARD[tone])}>
          <svg aria-hidden="true" viewBox="0 0 800 300" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
            <path d="M-20 290 C 240 290, 520 300, 820 150" fill="none" stroke="#0f766e" strokeOpacity="0.25" strokeWidth="2" strokeDasharray="6 10" />
          </svg>
          <div className="relative flex flex-col items-start gap-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <H id={hid} className="h2-fluid text-navy">
                {block.heading}
              </H>
              {block.text && <p className="lead-fluid mt-3 text-ink-soft">{block.text}</p>}
            </div>
            <div className="flex w-full shrink-0 flex-col gap-3 xs:w-auto xs:flex-row">
              <CtaLink cta={block.primaryCta} variant="accent" />
              <CtaLink cta={block.secondaryCta} variant="outline" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
