import type { StoreItem } from '../StoreCard';

/** Endless ticker of every store name (decorative: the real, linked list is the grid below). Pauses on hover,
 *  stops for reduced motion. Two rows run in opposite directions. */
export function StoreMarquee({ stores }: { stores: StoreItem[] }) {
  const names = stores.map((s) => s.name).filter(Boolean);
  if (names.length < 6) return null;
  const half = Math.ceil(names.length / 2);
  const rows = [names.slice(0, half), names.slice(half)];
  return (
    <div aria-hidden="true" className="group relative mt-10 space-y-3 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]">
      {rows.map((row, r) => (
        <div
          key={r}
          className="flex w-max animate-marquee gap-3 group-hover:[animation-play-state:paused] motion-reduce:animate-none"
          style={r === 1 ? { animationDirection: 'reverse', animationDuration: '55s' } : undefined}
        >
          {[...row, ...row].map((n, i) => (
            <span
              key={`${n}-${i}`}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-navy shadow-sm"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-teal to-orange" />
              {n}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
