import type { BlockOf } from '@tworoutes/shared';
import { isExternalHref } from '@/lib/format';
import { isUsableImageUrl } from '@/lib/images';
import { CmsImage } from '../CmsImage';
import { Section, headingId, type BlockProps } from './shared';

export function LogoStripBlock({ block }: BlockProps<BlockOf<'logoStrip'>>) {
  const hid = headingId(block.id);
  // A logo without a usable image would leave an empty cell (or an empty link): skip it.
  const items = (block.items ?? []).filter((item) => isUsableImageUrl(item?.image?.url));
  if (items.length === 0) return null;
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={block.heading ? hid : undefined} label="Partners" compact>
      {block.heading && (
        <h2 id={hid} className="mb-6 text-center text-lg font-semibold text-ink-soft">
          {block.heading}
        </h2>
      )}
      <ul className="grid grid-cols-2 items-center gap-4 xs:grid-cols-3 md:grid-cols-6">
        {items.map((item, i) => {
          const img = <CmsImage image={item.image} sizes="160px" fit="contain" className="h-12 w-full" />;
          const external = isExternalHref(item.href);
          return (
            <li key={`${i}-${item.image.url}`} className="flex justify-center">
              {item.href ? (
                <a
                  href={item.href}
                  className="flex min-h-[44px] w-full items-center"
                  target={external ? '_blank' : undefined}
                  rel="noopener noreferrer"
                  // The image is the only content: make sure the link always has a name.
                  aria-label={item.image.alt ? undefined : `Partner logo ${i + 1}${external ? ' (opens in a new tab)' : ''}`}
                >
                  {img}
                </a>
              ) : (
                img
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
