'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Paginated } from '@tworoutes/shared';
import { Alert, Button, Loading, Pagination, cn } from '@tworoutes/ui';
import { useApi } from '@/lib/useApi';

/** Local calendar day (YYYY-MM-DD from a date input) → ISO instant at the start or end of that day. */
function dayBound(day: string, end: boolean): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T${end ? '23:59:59.999' : '00:00:00'}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** List state: page + search + status / type filter + sort + date range → API query string. */
export function useList<T>(endpoint: string, initialStatus = '', extra = '', initialSort = '') {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [type, setTypeState] = useState('');
  const [sort, setSortState] = useState(initialSort);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const fromIso = dayBound(from, false);
  const toIso = dayBound(to, true);
  // An inverted range is shown as an error in the toolbar and not sent.
  const rangeError = fromIso && toIso && fromIso > toIso ? 'The "from" date is after the "to" date.' : null;
  const params = new URLSearchParams({ page: String(page), limit: '25' });
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  if (type) params.set('type', type);
  if (sort) params.set('sort', sort);
  if (!rangeError) {
    if (fromIso) params.set('from', fromIso);
    if (toIso) params.set('to', toIso);
  }
  const sep = endpoint.includes('?') ? '&' : '?';
  const api = useApi<Paginated<T>>(`${endpoint}${sep}${params.toString()}${extra}`);
  const search = useCallback((v: string) => {
    setQ(v);
    setPage(1);
  }, []);
  const filter = useCallback((v: string) => {
    setStatus(v);
    setPage(1);
  }, []);
  const setType = useCallback((v: string) => {
    setTypeState(v);
    setPage(1);
  }, []);
  const setSort = useCallback((v: string) => {
    setSortState(v);
    setPage(1);
  }, []);
  const setRange = useCallback((f: string, t: string) => {
    setFrom(f);
    setTo(t);
    setPage(1);
  }, []);
  const clear = useCallback(() => {
    setQ('');
    setStatus(initialStatus);
    setTypeState('');
    setSortState(initialSort);
    setFrom('');
    setTo('');
    setPage(1);
  }, [initialStatus, initialSort]);
  const active = Boolean(q || status !== initialStatus || type || sort !== initialSort || from || to);
  /** Spread into <Toolbar {...list.toolbar} /> to wire search, filters, sort and dates in one go. */
  const toolbar = {
    onSearch: search,
    status,
    onStatus: filter,
    type,
    onType: setType,
    sort,
    onSort: setSort,
    from,
    to,
    onRange: setRange,
    rangeError,
    onClear: clear,
    active,
  };
  return {
    ...api,
    page,
    setPage,
    q,
    setQ: search,
    status,
    setStatus: filter,
    type,
    setType,
    sort,
    setSort,
    from,
    to,
    setRange,
    clear,
    toolbar,
  };
}

const fieldCls =
  'h-10 rounded-lg border border-line bg-white px-3 text-sm text-ink focus:border-teal focus:outline-none';

function Chips({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn(
            'h-9 rounded-full border px-3.5 text-sm font-medium transition-colors',
            value === v
              ? 'border-navy bg-navy text-white'
              : 'border-line bg-white text-ink-soft hover:border-navy hover:text-navy',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/**
 * Debounced search, status chips and optional extras: a second filter (types), a sort menu (sorts), a date range
 * (dateLabel) and "Clear filters". Pass {...list.toolbar} from useList to wire everything.
 */
export function Toolbar({
  onSearch,
  status,
  onStatus,
  statuses,
  type,
  onType,
  types,
  typeLabel = 'Type',
  sort,
  onSort,
  sorts,
  from = '',
  to = '',
  onRange,
  rangeError,
  dateLabel,
  onClear,
  active = false,
  placeholder = 'Search',
  actions,
}: {
  onSearch: (q: string) => void;
  status?: string;
  onStatus?: (s: string) => void;
  statuses?: [string, string][];
  type?: string;
  onType?: (t: string) => void;
  types?: [string, string][];
  typeLabel?: string;
  sort?: string;
  onSort?: (s: string) => void;
  /** [sort value, label]; "-key" = descending. The first entry should be the default (usually ''). */
  sorts?: [string, string][];
  from?: string;
  to?: string;
  onRange?: (from: string, to: string) => void;
  rangeError?: string | null;
  /** Shows the date range when set, e.g. "Received". */
  dateLabel?: string;
  onClear?: () => void;
  active?: boolean;
  placeholder?: string;
  actions?: ReactNode;
}) {
  const [value, setValue] = useState('');
  const latest = useRef(onSearch);
  latest.current = onSearch;
  useEffect(() => {
    const t = window.setTimeout(() => latest.current(value.trim()), 350);
    return () => window.clearTimeout(t);
  }, [value]);
  const showRange = Boolean(dateLabel && onRange);
  const sortOptions = sorts ?? [];
  // A column-header sort that is not in the menu still shows as selected.
  const sortValue = sort ?? '';
  const sortKnown = sortOptions.some(([v]) => v === sortValue);
  const clearAll = () => {
    setValue('');
    onClear?.();
  };
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-60 sm:max-w-sm">
          <span className="sr-only">{placeholder}</span>
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm focus:border-teal focus:outline-none"
          />
        </label>
        {sortOptions.length > 0 && onSort && (
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <span className="whitespace-nowrap">Sort by</span>
            <select
              value={sortValue}
              onChange={(e) => onSort(e.target.value)}
              className={cn(fieldCls, 'pr-8')}
            >
              {!sortKnown && <option value={sortValue}>Column order</option>}
              {sortOptions.map(([v, text]) => (
                <option key={v} value={v}>
                  {text}
                </option>
              ))}
            </select>
          </label>
        )}
        {onClear && (active || value) && (
          <Button variant="ghost" onClick={clearAll}>
            Clear filters
          </Button>
        )}
        {actions && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
      </div>
      {showRange && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm text-ink-soft">
            <span>{dateLabel} from</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => onRange?.(e.target.value, to)}
              className={fieldCls}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-ink-soft">
            <span>to</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => onRange?.(from, e.target.value)}
              className={fieldCls}
            />
          </label>
          {rangeError && (
            <p role="alert" className="pb-2 text-sm text-red-700">
              {rangeError}
            </p>
          )}
        </div>
      )}
      {statuses && onStatus && (
        <Chips label="Status" value={status ?? ''} options={statuses} onChange={onStatus} />
      )}
      {types && onType && <Chips label={typeLabel} value={type ?? ''} options={types} onChange={onType} />}
    </div>
  );
}

export function ListState<T>({
  list,
  children,
}: {
  list: {
    data: Paginated<T> | null;
    loading: boolean;
    error: string | null;
    page: number;
    setPage: (p: number) => void;
    reload?: () => void;
  };
  children: (items: T[]) => ReactNode;
}) {
  if (list.loading && !list.data) return <Loading />;
  if (list.error)
    return (
      <div className="space-y-3">
        <Alert tone="error">{list.error}</Alert>
        {list.reload && (
          <Button variant="secondary" onClick={list.reload}>
            Try again
          </Button>
        )}
      </div>
    );
  if (!list.data) return null;
  const items = Array.isArray(list.data.items) ? list.data.items : [];
  return (
    <>
      {children(items)}
      <p className="mt-2 text-sm text-ink-mute">{list.data.total ?? items.length} total</p>
      <Pagination page={list.data.page ?? 1} pages={list.data.pages ?? 1} onChange={list.setPage} />
    </>
  );
}

/** Right-side drawer on desktop, full-screen sheet on mobile. */
export function Drawer({
  title,
  open,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="absolute inset-0 bg-navy/40" aria-label="Close" onClick={onClose} />
      <div
        className={cn(
          'absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-pop',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        )}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-semibold text-navy">{title}</h2>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Denied() {
  return <Alert tone="warning">Your role does not have access to this module.</Alert>;
}
