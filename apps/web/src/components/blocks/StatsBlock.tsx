import type { BlockOf } from '@tworoutes/shared';
import { CountUp } from './CountUp';
import { headingId, type BlockProps } from './shared';

/** Key numbers: large ink figures on white, separated by hairlines; they count up when seen. */
export function StatsBlock({ block }: BlockProps<BlockOf<'stats'>>) {
  const hid = headingId(block.id);
  const items = block.items ?? [];
  return (
    <section
      id={block.anchor}
      data-block={block.id}
      aria-labelledby={block.heading ? hid : undefined}
      aria-label={block.heading ? undefined : 'Key numbers'}
      className="bg-white py-16 sm:py-24"
    >
      <div className="container">
        {block.heading && (
          <h2 id={hid} data-reveal className="h2-fluid mb-10 max-w-2xl text-navy sm:mb-14">
            {block.heading}
          </h2>
        )}
        <dl className="grid grid-cols-2 gap-y-10 border-y border-line py-10 md:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] md:divide-x md:divide-line">
          {items.map((s, i) => (
            <div key={`${i}-${s.label}`} data-reveal data-reveal-delay={String(i * 90)} className="flex flex-col-reverse justify-end px-4 text-center sm:px-6">
              <dt className="mt-2 text-sm text-ink-soft sm:text-base">{s.label}</dt>
              <dd className="text-3xl font-semibold tracking-tight sm:text-4xl xl:text-5xl">
                <CountUp value={s.value} className="text-navy" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
