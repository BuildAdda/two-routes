'use client';

import { useId, useMemo, useState } from 'react';
import { EmptyState } from '@tworoutes/ui';

export interface FaqItem {
  _id: string;
  question: string;
  answer: string;
  category?: string;
}

/** Searchable FAQ list grouped by category (client-side filter, data rendered on the server). */
export function FaqSearch({ faqs, headingLevel = 'h2' }: { faqs: FaqItem[]; headingLevel?: 'h2' | 'h3' }) {
  const [q, setQ] = useState('');
  // One open answer for the whole list, across every category.
  const [openId, setOpenId] = useState<string | null>(null);
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = faqs ?? [];
    const hits = term ? list.filter((f) => `${f.question ?? ''} ${f.answer ?? ''}`.toLowerCase().includes(term)) : list;
    const map = new Map<string, FaqItem[]>();
    for (const f of hits) {
      const key = f.category || 'General';
      map.set(key, [...(map.get(key) ?? []), f]);
    }
    return [...map.entries()];
  }, [faqs, q]);
  const H = headingLevel;

  return (
    <div>
      <label className="block">
        <span className="sr-only">Search help</span>
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpenId(null);
          }}
          placeholder="Search e.g. customs, storage, rates"
          className="h-12 w-full rounded-xl border border-line px-4 text-base focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/15"
        />
      </label>
      <p className="sr-only" aria-live="polite">
        {groups.reduce((n, [, items]) => n + items.length, 0)} answers found
      </p>
      {groups.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No answer found" text="Try other words, or send us a support request." />
        </div>
      ) : (
        groups.map(([category, items]) => (
          <section key={category} className="mt-8">
            {groups.length > 1 && <H className="text-lg font-bold text-navy">{category}</H>}
            <FaqAccordion items={items} openId={openId} onOpenChange={setOpenId} />
          </section>
        ))
      )}
    </div>
  );
}

interface FaqAccordionProps {
  items: FaqItem[];
  /** Controlled mode: id of the open item (shared across several accordions). */
  openId?: string | null;
  onOpenChange?: (id: string | null) => void;
}

/**
 * Single-open accordion: opening one answer closes the one that was open.
 * Answers stay in the DOM (hidden attribute) so search engines still read them.
 */
export function FaqAccordion({ items, openId, onOpenChange }: FaqAccordionProps) {
  const [localOpen, setLocalOpen] = useState<string | null>(null);
  const isControlled = openId !== undefined;
  const current = isControlled ? openId : localOpen;
  const setOpen = (id: string | null) => (isControlled ? onOpenChange?.(id) : setLocalOpen(id));
  const baseId = useId();

  if (!items?.length) return null;

  return (
    <div className="mt-3 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white shadow-soft">
      {items.map((f) => {
        const isOpen = current === f._id;
        const panelId = `${baseId}-${f._id}`;
        return (
          <div key={f._id}>
            <div>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? null : f._id)}
                className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-navy transition hover:bg-surface"
              >
                {f.question}
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg transition duration-300 ${isOpen ? 'rotate-45 bg-teal text-white' : 'bg-teal-50 text-teal'}`} aria-hidden="true">
                  +
                </span>
              </button>
            </div>
            <div id={panelId} hidden={!isOpen}>
              <p className="whitespace-pre-line px-5 pb-5 leading-7 text-ink-soft">{f.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
