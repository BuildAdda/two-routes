import type { BlockOf } from '@tworoutes/shared';
import { Section, headingId, type BlockProps } from './shared';

export function StatsBlock({ block }: BlockProps<BlockOf<'stats'>>) {
  const hid = headingId(block.id);
  return (
    <Section id={block.id} anchor={block.anchor} labelledBy={block.heading ? hid : undefined} label="Key numbers" tone="surface" compact>
      {block.heading && (
        <h2 id={hid} className="h2-fluid mb-6 text-center text-navy">
          {block.heading}
        </h2>
      )}
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {(block.items ?? []).map((s, i) => (
          <div key={`${i}-${s.label}`} className="flex flex-col-reverse items-center rounded-2xl bg-white p-4 text-center shadow-card">
            <dt className="mt-1 text-sm text-ink-soft">{s.label}</dt>
            <dd className="text-2xl font-extrabold text-navy sm:text-3xl">{s.value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
