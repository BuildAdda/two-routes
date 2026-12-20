import type { BlockOf } from '@tworoutes/shared';
import { CmsImage } from '../CmsImage';
import { Stars } from './icons';
import { Section, SectionHeading, headingId, type BlockProps } from './shared';

export function TestimonialsBlock({ block }: BlockProps<BlockOf<'testimonials'>>) {
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={hid} tone="surface">
      <SectionHeading id={hid} heading={block.heading} />
      <ul className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {(block.items ?? []).map((t, i) => (
          <li key={`${i}-${t.name}`} data-reveal data-reveal-delay={String((i % 3) * 90)}>
            <figure className="card-lift relative flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-white p-6 sm:p-7">
              <span aria-hidden="true" className="absolute -right-2 -top-6 font-display text-[7rem] font-extrabold leading-none text-teal-50">
                “
              </span>
              {t.rating ? <Stars rating={t.rating} /> : null}
              <blockquote className="relative mt-4 flex-1 text-lg leading-8 text-navy">“{t.quote}”</blockquote>
              <figcaption className="mt-6 flex items-center gap-3 border-t border-line pt-5">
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
