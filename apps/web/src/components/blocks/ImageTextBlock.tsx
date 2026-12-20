import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { CmsImage } from '../CmsImage';
import { CtaLink, RichHtml, Section, headingId, type BlockProps } from './shared';

export function ImageTextBlock({ block, meta }: BlockProps<BlockOf<'imageText'>>) {
  const hid = headingId(block.id);
  const H = meta.isH1 ? 'h1' : 'h2';
  const left = block.imageSide === 'left';
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid}>
      <div className="grid items-center gap-10 md:grid-cols-2 lg:gap-16">
        <div data-reveal className={cn('relative', left ? 'md:order-first' : 'md:order-last')}>
          {/* Soft glow behind the picture */}
          <div aria-hidden="true" className="absolute -inset-4 rounded-[2.25rem] bg-gradient-to-br from-teal-100 via-white to-orange-100 opacity-80 blur-2xl" />
          <CmsImage image={block.image} sizes="(min-width: 768px) 50vw, 100vw" className="relative aspect-[4/3] w-full rounded-3xl shadow-float ring-1 ring-black/5" />
        </div>
        <div data-reveal data-reveal-delay="120">
          {block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
          <H id={hid} className={cn('h2-fluid text-navy', block.eyebrow && 'mt-3')}>
            {block.heading}
          </H>
          <RichHtml html={block.html} className="mt-5 [&_li]:marker:text-teal" />
          {block.cta && (
            <div className="mt-8">
              <CtaLink cta={block.cta} variant="accent" />
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
