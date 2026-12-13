// Minimal UI kit (UI Style Guide v2.2 "Minimalism"): black pill = main action, outline pill = secondary,
// inputs 8px radius with hairline borders. Mobile-first: full-width controls on small screens, 44px touch targets.
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

// ---------- Button ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-navy text-white hover:bg-navy-600 focus-visible:ring-navy/40',
  // v2.1 called the orange button "accent"; Minimalism has one black main button, so accent = primary.
  accent: 'bg-navy text-white hover:bg-navy-600 focus-visible:ring-navy/40',
  secondary: 'bg-white text-navy border border-line hover:border-navy focus-visible:ring-navy/20',
  ghost: 'text-navy hover:bg-navy-50 focus-visible:ring-navy/20',
  danger: 'bg-danger text-white hover:bg-red-700 focus-visible:ring-red-300',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    block = false,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  const sizes = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-5 text-sm', lg: 'h-12 px-6 text-base' };
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
});

// ---------- Form fields ----------
interface FieldShell {
  label?: string;
  hint?: string;
  error?: string;
  id: string;
  children: ReactNode;
  className?: string;
}

export function Field({ label, hint, error, id, children, className }: FieldShell) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-ink-mute">{hint}</p>
      ) : null}
    </div>
  );
}

const control =
  'block w-full rounded-lg border bg-white px-3.5 text-[15px] text-ink placeholder:text-ink-mute/70 transition focus:outline-none focus:ring-4 disabled:bg-surface';
const controlState = (error?: string) =>
  error ? 'border-red-400 focus:ring-red-100' : 'border-line focus:border-teal focus:ring-teal/15';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  name: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, id, name, className, ...rest },
  ref,
) {
  const fieldId = id ?? name;
  return (
    <Field label={label} hint={hint} error={error} id={fieldId} className={className}>
      <input
        ref={ref}
        id={fieldId}
        name={name}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={cn(control, 'h-11', controlState(error))}
        {...rest}
      />
    </Field>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  name: string;
  /** Defaults to no options (only the placeholder, if any). */
  options?: { value: string; label: string }[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, id, name, options = [], placeholder, className, ...rest },
  ref,
) {
  const fieldId = id ?? name;
  return (
    <Field label={label} hint={hint} error={error} id={fieldId} className={className}>
      <select
        ref={ref}
        id={fieldId}
        name={name}
        aria-invalid={Boolean(error) || undefined}
        className={cn(control, 'h-11 pr-8', controlState(error))}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  name: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, id, name, className, rows = 4, ...rest },
  ref,
) {
  const fieldId = id ?? name;
  return (
    <Field label={label} hint={hint} error={error} id={fieldId} className={className}>
      <textarea
        ref={ref}
        id={fieldId}
        name={name}
        rows={rows}
        aria-invalid={Boolean(error) || undefined}
        className={cn(control, 'py-2.5', controlState(error))}
        {...rest}
      />
    </Field>
  );
});

export function Checkbox({
  label,
  name,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; name: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 text-sm text-ink-soft', className)}>
      <input
        type="checkbox"
        name={name}
        className="mt-0.5 h-5 w-5 shrink-0 rounded border-line text-teal focus:ring-teal/30"
        {...rest}
      />
      <span>{label}</span>
    </label>
  );
}

// ---------- Layout bits ----------
export function Card({
  className,
  children,
  as: Tag = 'div',
}: {
  className?: string;
  children: ReactNode;
  as?: 'div' | 'section' | 'article';
}) {
  return (
    <Tag className={cn('rounded-2xl border border-line bg-white p-4 shadow-card sm:p-6', className)}>
      {children}
    </Tag>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-bold text-navy sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn('animate-spin', className ?? 'h-5 w-5')}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-ink-mute">
      <Spinner /> {label}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center">
      <p className="font-semibold text-navy">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-md text-sm text-ink-mute">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Alert({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'success' | 'warning' | 'error';
  children: ReactNode;
}) {
  const tones = {
    info: 'bg-navy-50 text-navy border-navy-100',
    success: 'bg-teal-50 text-teal-700 border-teal-100',
    warning: 'bg-orange-50 text-orange-700 border-orange-100',
    error: 'bg-red-50 text-red-700 border-red-100',
  };
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-xl border px-4 py-3 text-sm', tones[tone])}
    >
      {children}
    </div>
  );
}

// ---------- Status ----------
const STATUS_TONE: Record<string, string> = {
  // shipments / payments / parcels / tickets
  draft: 'bg-gray-100 text-gray-700',
  awaiting_payment: 'bg-orange-50 text-orange-700',
  created: 'bg-gray-100 text-gray-700',
  expected: 'bg-gray-100 text-gray-700',
  paid: 'bg-teal-50 text-teal-700',
  packing: 'bg-navy-50 text-navy',
  ready: 'bg-navy-50 text-navy',
  in_locker: 'bg-teal-50 text-teal-700',
  shipped: 'bg-navy-50 text-navy',
  in_transit: 'bg-navy-50 text-navy',
  out_for_delivery: 'bg-navy-50 text-navy',
  delivered: 'bg-teal-50 text-teal-700',
  cancelled: 'bg-red-50 text-red-700',
  failed: 'bg-red-50 text-red-700',
  refunded: 'bg-gray-100 text-gray-700',
  partially_refunded: 'bg-orange-50 text-orange-700',
  unidentified: 'bg-orange-50 text-orange-700',
  open: 'bg-orange-50 text-orange-700',
  pending: 'bg-navy-50 text-navy',
  resolved: 'bg-teal-50 text-teal-700',
  closed: 'bg-gray-100 text-gray-700',
  new: 'bg-orange-50 text-orange-700',
  contacted: 'bg-navy-50 text-navy',
  converted: 'bg-teal-50 text-teal-700',
  active: 'bg-teal-50 text-teal-700',
  blocked: 'bg-red-50 text-red-700',
  verified: 'bg-teal-50 text-teal-700',
  rejected: 'bg-red-50 text-red-700',
  bot: 'bg-teal-50 text-teal-700',
  agent: 'bg-orange-50 text-orange-700',
};

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const value = status ?? '';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium capitalize',
        STATUS_TONE[value] ?? 'bg-gray-100 text-gray-700',
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {value ? value.replace(/_/g, ' ') : '-'}
    </span>
  );
}

// ---------- Pagination ----------
export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (!Number.isFinite(pages) || pages <= 1) return null;
  const current = Number.isFinite(page) ? Math.min(Math.max(page, 1), pages) : 1;
  return (
    <nav className="mt-4 flex items-center justify-between gap-2 text-sm" aria-label="Pagination">
      <Button variant="secondary" disabled={current <= 1} onClick={() => onChange(current - 1)}>
        ← Previous
      </Button>
      <span className="text-ink-mute">
        Page {current} of {pages}
      </span>
      <Button variant="secondary" disabled={current >= pages} onClick={() => onChange(current + 1)}>
        Next →
      </Button>
    </nav>
  );
}

// ---------- Simple responsive table: cards on mobile, table on md+ ----------
export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  className?: string;
  /** Sort key the list API accepts; makes the header clickable when DataTable gets onSort. */
  sort?: string;
  /** First click sorts high→low / newest first (dates, amounts). */
  sortDesc?: boolean;
}

/** Next sort value when a header is clicked: first direction, then the other one. */
export function nextSort(current: string | undefined, key: string, desc = false): string {
  if (current === key) return `-${key}`;
  if (current === `-${key}`) return key;
  return desc ? `-${key}` : key;
}

export function DataTable<T extends { id?: string; _id?: string }>({
  rows,
  columns,
  onRowClick,
  empty = 'Nothing here yet',
  sort,
  onSort,
}: {
  rows: T[] | null | undefined;
  columns: Column<T>[];
  onRowClick?: (row: T) => void;
  empty?: string;
  /** Current sort value ("key" or "-key"). */
  sort?: string;
  onSort?: (sort: string) => void;
}) {
  if (!rows || rows.length === 0) return <EmptyState title={empty} />;
  const keyOf = (row: T, i: number) => row.id ?? row._id ?? String(i);
  return (
    <>
      <ul className="space-y-3 md:hidden">
        {rows.map((row, i) => (
          <li key={keyOf(row, i)}>
            <div
              role={onRowClick ? 'button' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(row) : undefined}
              className={cn(
                'rounded-xl border border-line bg-white p-4',
                onRowClick && 'cursor-pointer active:bg-surface',
              )}
            >
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                {columns.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-sm text-ink-mute">{c.label}</dt>
                    <dd className="truncate text-ink">{c.render(row)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-xl border border-line bg-white shadow-card md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-surface text-xs uppercase tracking-wide text-ink-mute">
            <tr>
              {columns.map((c) => {
                const dir =
                  c.sort && sort === c.sort
                    ? 'ascending'
                    : c.sort && sort === `-${c.sort}`
                      ? 'descending'
                      : undefined;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={c.sort && onSort ? (dir ?? 'none') : undefined}
                    className={cn('whitespace-nowrap px-4 py-3 font-semibold', c.className)}
                  >
                    {c.sort && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort(nextSort(sort, c.sort ?? '', c.sortDesc))}
                        className={cn(
                          '-mx-1 inline-flex items-center gap-1 rounded px-1 uppercase tracking-wide hover:text-navy',
                          dir && 'text-navy',
                        )}
                      >
                        {c.label}
                        <span aria-hidden="true" className={cn('text-[10px]', !dir && 'opacity-40')}>
                          {dir === 'ascending' ? '▲' : dir === 'descending' ? '▼' : '↕'}
                        </span>
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row, i) => (
              <tr
                key={keyOf(row, i)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'transition-colors hover:bg-surface/60',
                  onRowClick && 'cursor-pointer hover:bg-surface',
                )}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 align-middle text-ink', c.className)}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = 'navy',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: 'navy' | 'teal' | 'orange';
}) {
  const tones = { navy: 'text-navy', teal: 'text-teal', orange: 'text-orange-700' };
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <p className="text-sm font-medium text-ink-mute">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold', tones[tone])}>{value}</p>
      {hint && <p className="mt-0.5 text-sm text-ink-mute">{hint}</p>}
    </div>
  );
}
