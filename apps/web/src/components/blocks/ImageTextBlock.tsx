import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { CmsImage } from '../CmsImage';
import { CtaLink, RichHtml, Section, headingId, type BlockProps } from './shared';

export function ImageTextBlock({ block, meta }: BlockProps<BlockOf<'imageText'>>) {
  const hid = headingId(block.id);
  const H = meta.isH1 ? 'h1' : 'h2';
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid}>
      <div className="grid items-center gap-8 md:grid-cols-2 lg:gap-12">
        <CmsImage image={block.image} sizes="(min-width: 768px) 50vw, 100vw" className={cn('aspect-[4/3] w-full rounded-2xl', block.imageSide === 'left' ? 'md:order-first' : 'md:order-last')} />
        <div>
          {block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
          <H id={hid} className={cn('h2-fluid text-navy', block.eyebrow && 'mt-2')}>
            {block.heading}
          </H>
          <RichHtml html={block.html} className="mt-4" />
          {block.cta && (
            <div className="mt-6">
              <CtaLink cta={block.cta} variant="primary" />
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
