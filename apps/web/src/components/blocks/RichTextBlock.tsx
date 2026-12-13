import type { BlockOf } from '@tworoutes/shared';
import { RichHtml, headingId, type BlockProps } from './shared';

export function RichTextBlock({ block, meta }: BlockProps<BlockOf<'richText'>>) {
  const hid = headingId(block.id);
  const H = meta.isH1 ? 'h1' : 'h2';
  return (
    <section id={block.anchor} data-block={block.id} aria-labelledby={block.heading ? hid : undefined} className="py-10 sm:py-12">
      {/* With a heading: heading on the left, text on the right on desktop (no half-empty row). */}
      <div className={block.heading ? 'container grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16' : 'container'}>
        {block.heading && (
          <H id={hid} className="h2-fluid text-navy lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:self-start">
            {block.heading}
          </H>
        )}
        <div className="min-w-0 max-w-3xl">
          <RichHtml html={block.html} />
        </div>
      </div>
    </section>
  );
}
