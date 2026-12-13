import type { BlockOf } from '@tworoutes/shared';
import { CmsImage } from '../CmsImage';
import { Stars } from './icons';
import { Section, SectionHeading, headingId, type BlockProps } from './shared';

export function TestimonialsBlock({ block }: BlockProps<BlockOf<'testimonials'>>) {
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid} tone="surface">
      <SectionHeading id={hid} heading={block.heading} />
      <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {(block.items ?? []).map((t, i) => (
          <li key={`${i}-${t.name}`}>
            <figure className="flex h-full flex-col rounded-2xl border border-line bg-white p-5 sm:p-6">
              {t.rating ? <Stars rating={t.rating} /> : null}
              <blockquote className="mt-3 flex-1 text-ink">“{t.quote}”</blockquote>
              <figcaption className="mt-4 flex items-center gap-3">
                {t.image?.url && <CmsImage image={t.image} alt="" sizes="48px" className="h-12 w-12 shrink-0 rounded-full" />}
                <span>
                  <span className="block font-semibold text-navy">{t.name}</span>
                  {t.place && <span className="block text-sm text-ink-mute">{t.place}</span>}
                </span>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </Section>
  );
}
