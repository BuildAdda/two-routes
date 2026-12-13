'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState } from '@tworoutes/ui';
import { sortByName } from '@/lib/format';

interface Country {
  code: string;
  name: string;
  quotable: boolean;
}

/** All active destinations grouped A–Z, with instant search. */
export function CountryDirectory({ countries }: { countries: Country[] }) {
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const valid = (countries ?? []).filter((c) => c?.code && c.name);
    const hits = sortByName(valid.filter((c) => !term || c.name.toLowerCase().includes(term) || c.code.toLowerCase() === term));
    const map = new Map<string, Country[]>();
    for (const c of hits) {
      const letter = c.name.charAt(0).toUpperCase();
      map.set(letter, [...(map.get(letter) ?? []), c]);
    }
    return [...map.entries()];
  }, [countries, q]);
  const total = useMemo(() => groups.reduce((n, [, list]) => n + list.length, 0), [groups]);

  return (
    <div>
      <label className="block max-w-md">
        <span className="mb-1.5 block text-sm font-medium text-ink">Find your country</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. Canada"
          className="h-12 w-full rounded-xl border border-line px-4 text-base focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/15"
        />
      </label>
      <p className="sr-only" aria-live="polite">
        {total} countries found
      </p>
      {!q && groups.length > 1 && (
        <nav aria-label="Jump to letter" className="mt-4 flex flex-wrap gap-1">
          {groups.map(([letter]) => (
            <a key={letter} href={`#letter-${letter}`} className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-white font-semibold text-navy hover:border-teal">
              {letter}
            </a>
          ))}
        </nav>
      )}
      {total === 0 ? (
        <div className="mt-6">
          <EmptyState title="No country found" text="Check the spelling, or contact us — we may still be able to help." />
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {groups.map(([letter, list]) => (
            <section key={letter} id={`letter-${letter}`} aria-labelledby={`h-letter-${letter}`} className="scroll-mt-24">
              <h2 id={`h-letter-${letter}`} className="text-xl font-bold text-navy">
                {letter}
              </h2>
              <ul className="mt-3 grid grid-cols-1 gap-2 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {list.map((c) => (
                  <li key={c.code}>
                    <Link href={`/ship-to/${c.code.toLowerCase()}`} className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-2 hover:border-teal">
                      <span className="font-medium text-navy">{c.name}</span>
                      {!c.quotable && <span className="shrink-0 text-sm text-ink-mute">Quote</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
