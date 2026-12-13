import type { BlockOf } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { CmsImage } from '../CmsImage';
import { CtaLink, headingId, type BlockProps } from './shared';

export function HeroBlock({ block, meta }: BlockProps<BlockOf<'hero'>>) {
  const dark = block.tone !== 'light';
  const H = meta.isH1 ? 'h1' : 'h2';
  const hid = headingId(block.id);
  const hasImage = Boolean(block.image?.url);
  return (
    <section
      id={block.anchor}
      data-block={block.id}
      data-hero={meta.isH1 ? '' : undefined}
      aria-labelledby={hid}
      className={cn('relative overflow-hidden', dark ? 'bg-navy text-white' : 'bg-surface text-ink')}
    >
      <div
        className={cn(
          'container grid items-center gap-8 py-12 sm:py-16 lg:py-20',
          hasImage && 'lg:grid-cols-2',
        )}
      >
        <div className="max-w-2xl">
          {block.eyebrow && <p className={cn('eyebrow', dark && 'text-orange')}>{block.eyebrow}</p>}
          <H id={hid} className={cn('h1-fluid mt-2', dark ? 'text-white' : 'text-navy')}>
            {block.heading}
          </H>
          {block.text && (
            <p className={cn('lead-fluid mt-4', dark ? 'text-navy-100' : 'text-ink-soft')}>{block.text}</p>
          )}
          {(block.primaryCta || block.secondaryCta) && (
            <div className="mt-6 flex flex-col gap-3 xs:flex-row xs:flex-wrap">
              <CtaLink cta={block.primaryCta} variant="accent" />
              <CtaLink cta={block.secondaryCta} variant={dark ? 'outline-light' : 'outline'} />
            </div>
          )}
        </div>
        {hasImage && (
          <>
            {block.imageMobile?.url && (
              <CmsImage
                image={block.imageMobile}
                sizes="100vw"
                priority={meta.isH1}
                className="aspect-[4/3] w-full rounded-2xl md:hidden"
              />
            )}
            <CmsImage
              image={block.image}
              sizes="(min-width: 1024px) 50vw, 100vw"
              priority={meta.isH1 && !block.imageMobile?.url}
              className={cn('aspect-[4/3] w-full rounded-2xl', block.imageMobile?.url && 'hidden md:block')}
            />
          </>
        )}
      </div>
    </section>
  );
}
