'use client';

import { useMemo, useState } from 'react';
import { EmptyState, cn } from '@tworoutes/ui';
import { StoreCard, type StoreItem } from './StoreCard';

/** Store directory with search + category filter. */
export function StoreList({ stores }: { stores: StoreItem[] }) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('All');
  const valid = useMemo(() => (stores ?? []).filter((s) => s?._id && s.name), [stores]);
  const categories = useMemo(() => ['All', ...Array.from(new Set(valid.map((s) => s.category).filter((c): c is string => Boolean(c)))).sort()], [valid]);
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return valid.filter((s) => (category === 'All' || s.category === category) && (!term || s.name.toLowerCase().includes(term)));
  }, [valid, q, category]);

  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className="w-full md:max-w-xs">
          <span className="sr-only">Search stores</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a store"
            className="h-11 w-full rounded-xl border border-line px-3.5 text-base focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/15"
          />
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="group" aria-label="Filter by category">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={cn('min-h-[44px] shrink-0 rounded-full border px-4 text-sm', category === c ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink-soft hover:border-navy')}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {filtered.length} stores shown
      </p>
      {filtered.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No store found" text="You can still shop at any online store — just use your TwoRoutes address." />
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((s) => (
            <li key={s._id}>
              <StoreCard store={s} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
