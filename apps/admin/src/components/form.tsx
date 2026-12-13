'use client';

// Controlled form kit for the admin. Every field has a plain-English label,
// one line of help text under it and an inline error. Tap targets are ≥ 44px
// and text ≥ 14px so the forms work on a phone.

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn } from '@tworoutes/ui';

// =====================================================================
// Field errors (path → message), e.g. "blocks.2.items.0.title"
// =====================================================================

const ErrorsContext = createContext<Record<string, string>>({});
const PrefixContext = createContext<string>('');

export function FieldErrors({ errors, children }: { errors: Record<string, string>; children: ReactNode }) {
  return <ErrorsContext.Provider value={errors}>{children}</ErrorsContext.Provider>;
}

/** Nest field paths: inside <ErrorScope path="blocks.2"> a field with path "heading" reads "blocks.2.heading". */
export function ErrorScope({ path, children }: { path: string | number; children: ReactNode }) {
  const parent = useContext(PrefixContext);
  const full = parent ? `${parent}.${path}` : String(path);
  return <PrefixContext.Provider value={full}>{children}</PrefixContext.Provider>;
}

export function useFieldError(path?: string): string | undefined {
  const errors = useContext(ErrorsContext);
  const prefix = useContext(PrefixContext);
  if (!path) return undefined;
  return errors[prefix ? `${prefix}.${path}` : path];
}

/** True when any error exists under the current scope (+ optional sub path). */
export function useHasErrors(path?: string): boolean {
  const errors = useContext(ErrorsContext);
  const prefix = useContext(PrefixContext);
  const base = [prefix, path].filter(Boolean).join('.');
  if (!base) return Object.keys(errors).length > 0;
  return Object.keys(errors).some((k) => k === base || k.startsWith(`${base}.`));
}

/** Converts zod issues into { "a.b.0.c": "message" } keeping the first message per path. */
export function zodIssuesToErrors(issues: { path: (string | number)[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.join('.') || '_form';
    if (!out[key]) out[key] = friendlyZodMessage(issue.message);
  }
  return out;
}

function friendlyZodMessage(message: string): string {
  if (/at least 1 character/i.test(message) || message === 'Required') return 'Please fill this in';
  const min = /at least (\d+) character/i.exec(message);
  if (min) return `Please enter at least ${min[1]} characters`;
  const max = /at most (\d+) character/i.exec(message);
  if (max) return `Please keep this under ${max[1]} characters`;
  const minItems = /at least (\d+) element/i.exec(message);
  if (minItems) return `Please add at least ${minItems[1]} item${minItems[1] === '1' ? '' : 's'}`;
  const maxItems = /at most (\d+) element/i.exec(message);
  if (maxItems) return `You can add up to ${maxItems[1]} items`;
  if (/Expected number/i.test(message)) return 'Please enter a number';
  if (/Invalid date/i.test(message)) return 'Please pick a date';
  if (/Expected integer/i.test(message)) return 'Please enter a whole number';
  if (/Invalid email/i.test(message)) return 'Please enter a valid email address';
  if (/Invalid url/i.test(message)) return 'Please enter a full web address starting with https://';
  if (/Invalid enum value/i.test(message)) return 'Please choose one of the options';
  if (message === 'Invalid' || message === 'Invalid input') return 'Please check this value';
  return message;
}

// =====================================================================
// Field shell, help text, counter
// =====================================================================

export function HelpText({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} className="text-sm leading-snug text-ink-mute">
      {children}
    </p>
  );
}

export function CharCounter({ value, max, id }: { value: string; max: number; id?: string }) {
  const n = value.length;
  const tone = n > max ? 'text-red-600 font-semibold' : n > max * 0.9 ? 'text-orange-700' : 'text-ink-mute';
  return (
    <span id={id} className={cn('shrink-0 text-sm tabular-nums', tone)} aria-live="polite">
      {n}/{max}
    </span>
  );
}

export function FormField({
  label,
  help,
  error,
  htmlFor,
  required,
  counter,
  children,
  className,
}: {
  label: string;
  help?: ReactNode;
  error?: string;
  htmlFor?: string;
  required?: boolean;
  counter?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-end justify-between gap-2">
        <label htmlFor={htmlFor} className="block text-[15px] font-medium text-ink">
          {label}
          {required && (
            <span className="text-red-600" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </label>
        {counter}
      </div>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      ) : help ? (
        <HelpText id={htmlFor ? `${htmlFor}-help` : undefined}>{help}</HelpText>
      ) : null}
    </div>
  );
}

export const controlClass = (error?: string) =>
  cn(
    'block w-full rounded-xl border bg-white px-3.5 text-[15px] text-ink placeholder:text-ink-mute/70 transition focus:outline-none focus:ring-4 disabled:bg-surface disabled:text-ink-mute',
    error ? 'border-red-400 focus:ring-red-100' : 'border-line focus:border-teal focus:ring-teal/15',
  );

// =====================================================================
// Text / number / textarea
// =====================================================================

export function TextField({
  label,
  help,
  value,
  onChange,
  path,
  error: errorProp,
  max,
  counter = false,
  required,
  multiline = false,
  rows = 3,
  type = 'text',
  placeholder,
  disabled,
  className,
  inputMode,
  onBlur,
}: {
  label: string;
  help?: ReactNode;
  value: string | undefined | null;
  onChange: (v: string) => void;
  path?: string;
  error?: string;
  max?: number;
  counter?: boolean;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
  type?: 'text' | 'email' | 'url' | 'tel' | 'date' | 'datetime-local' | 'color';
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'email' | 'url' | 'tel';
  onBlur?: () => void;
}) {
  const id = useId();
  const ctxError = useFieldError(path);
  const error = errorProp ?? ctxError;
  const v = value ?? '';
  const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
  return (
    <FormField label={label} help={help} error={error} htmlFor={id} required={required} className={className} counter={counter && max ? <CharCounter value={v} max={max} /> : undefined}>
      {multiline ? (
        <textarea
          id={id}
          value={v}
          rows={rows}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className={cn(controlClass(error), 'py-2.5')}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={v}
          disabled={disabled}
          placeholder={placeholder}
          inputMode={inputMode}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className={cn(controlClass(error), 'h-11')}
        />
      )}
    </FormField>
  );
}

export function NumberField({
  label,
  help,
  value,
  onChange,
  path,
  error: errorProp,
  min,
  max,
  step = 'any',
  suffix,
  prefix,
  required,
  optional = false,
  className,
}: {
  label: string;
  help?: ReactNode;
  value: number | undefined | null;
  onChange: (v: number | undefined) => void;
  path?: string;
  error?: string;
  min?: number;
  max?: number;
  step?: number | 'any';
  suffix?: string;
  prefix?: string;
  required?: boolean;
  /** When true an empty box means "not set" (undefined) instead of 0. */
  optional?: boolean;
  className?: string;
}) {
  const id = useId();
  const ctxError = useFieldError(path);
  const error = errorProp ?? ctxError;
  const [text, setText] = useState(value === undefined || value === null ? '' : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value === undefined || value === null ? '' : String(value));
    }
  }, [value]);
  return (
    <FormField label={label} help={help} error={error} htmlFor={id} required={required} className={className}>
      <div className="relative flex items-center">
        {prefix && <span className="pointer-events-none absolute left-3.5 text-[15px] text-ink-mute">{prefix}</span>}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={text}
          min={min}
          max={max}
          step={step}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? `${id}-error` : help ? `${id}-help` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const raw = e.target.value.trim();
            const next = raw === '' ? (optional ? undefined : 0) : Number(raw);
            if (next === undefined || !Number.isNaN(next)) {
              last.current = next;
              onChange(next);
            }
          }}
          className={cn(controlClass(error), 'h-11', prefix && 'pl-8', suffix && 'pr-14')}
        />
        {suffix && <span className="pointer-events-none absolute right-3.5 text-sm text-ink-mute">{suffix}</span>}
      </div>
    </FormField>
  );
}

// =====================================================================
// Toggle (switch)
// =====================================================================

export function Toggle({
  checked,
  onChange,
  label,
  help,
  disabled,
  srOnlyLabel = false,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  help?: ReactNode;
  disabled?: boolean;
  srOnlyLabel?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={srOnlyLabel ? label : undefined}
        aria-describedby={help ? `${id}-help` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="group -m-1.5 flex h-11 min-w-[56px] shrink-0 items-center justify-center rounded-full p-1.5 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className={cn('relative inline-flex h-7 w-12 items-center rounded-full transition group-focus-visible:ring-4 group-focus-visible:ring-teal/25', checked ? 'bg-teal' : 'bg-gray-300')}>
          <span className={cn('inline-block h-5 w-5 rounded-full bg-white shadow transition', checked ? 'translate-x-6' : 'translate-x-1')} />
        </span>
      </button>
      {!srOnlyLabel && (
        <div className="min-w-0 pt-1.5">
          <label htmlFor={id} className="block cursor-pointer text-[15px] font-medium text-ink">
            {label}
          </label>
          {help && <HelpText id={`${id}-help`}>{help}</HelpText>}
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Select
// =====================================================================

export interface Option {
  value: string;
  label: string;
  hint?: string;
}

export function SelectField({
  label,
  help,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  path,
  error: errorProp,
  required,
  className,
  srOnlyLabel = false,
}: {
  label: string;
  help?: ReactNode;
  value: string | undefined;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  path?: string;
  error?: string;
  required?: boolean;
  className?: string;
  srOnlyLabel?: boolean;
}) {
  const id = useId();
  const ctxError = useFieldError(path);
  const error = errorProp ?? ctxError;
  const select = (
    <select
      id={id}
      value={value ?? ''}
      disabled={disabled}
      aria-label={srOnlyLabel ? label : undefined}
      aria-invalid={Boolean(error) || undefined}
      onChange={(e) => onChange(e.target.value)}
      className={cn(controlClass(error), 'h-11 pr-8')}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
  if (srOnlyLabel) return <div className={className}>{select}</div>;
  return (
    <FormField label={label} help={help} error={error} htmlFor={id} required={required} className={className}>
      {select}
    </FormField>
  );
}

// =====================================================================
// MultiSelect (searchable)
// =====================================================================

export function MultiSelect({
  label,
  help,
  value: valueProp,
  onChange,
  options,
  placeholder = 'Type to search…',
  emptyLabel = 'None selected',
  path,
  max,
}: {
  label: string;
  help?: ReactNode;
  value: string[] | undefined;
  onChange: (v: string[]) => void;
  options: Option[];
  placeholder?: string;
  emptyLabel?: string;
  path?: string;
  max?: number;
}) {
  const id = useId();
  const error = useFieldError(path);
  const value = valueProp ?? [];
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const byValue = useMemo(() => new Map(options.map((o) => [o.value, o])), [options]);
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return options.filter((o) => !term || o.label.toLowerCase().includes(term) || o.value.toLowerCase() === term).slice(0, 60);
  }, [options, q]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const toggle = (v: string) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = filtered[active];
      if (open && o) toggle(o.value);
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Backspace' && !q && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <FormField label={label} help={help} error={error} htmlFor={id}>
      <div ref={wrap} className="relative">
        <div className={cn(controlClass(error), 'flex min-h-11 flex-wrap items-center gap-1.5 px-2 py-0')}>
          {value.length === 0 && !q && <span className="sr-only">{emptyLabel}</span>}
          {value.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-lg bg-navy-50 py-1 pl-2.5 pr-1 text-sm text-navy">
              {byValue.get(v)?.label ?? v}
              <button type="button" className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-navy-100" aria-label={`Remove ${byValue.get(v)?.label ?? v}`} onClick={() => toggle(v)}>
                ×
              </button>
            </span>
          ))}
          <input
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            value={q}
            placeholder={value.length === 0 ? placeholder : 'Add more…'}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onKeyDown={onKey}
            className="h-11 min-w-[8rem] flex-1 border-0 bg-transparent px-1 text-[15px] focus:outline-none focus:ring-0"
          />
        </div>
        {open && (
          <ul id={`${id}-list`} role="listbox" aria-multiselectable="true" className="absolute z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-pop">
            {filtered.length === 0 && <li className="px-3 py-3 text-sm text-ink-mute">No matches</li>}
            {filtered.map((o, i) => {
              const selected = value.includes(o.value);
              return (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => toggle(o.value)}
                  onMouseEnter={() => setActive(i)}
                  className={cn('flex min-h-11 cursor-pointer items-center gap-3 px-3 text-[15px]', i === active && 'bg-surface')}
                >
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded border text-sm', selected ? 'border-teal bg-teal text-white' : 'border-line')} aria-hidden="true">
                    {selected ? '✓' : ''}
                  </span>
                  <span className="flex-1">{o.label}</span>
                  {o.hint && <span className="text-sm text-ink-mute">{o.hint}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </FormField>
  );
}

// =====================================================================
// Tag input (free text chips: keywords, bullet points)
// =====================================================================

export function TagInput({ label, help, value: valueProp, onChange, path, max, placeholder = 'Type and press Enter' }: { label: string; help?: ReactNode; value: string[] | undefined; onChange: (v: string[]) => void; path?: string; max?: number; placeholder?: string }) {
  const id = useId();
  const error = useFieldError(path);
  const [q, setQ] = useState('');
  const value = valueProp ?? [];
  /** Adds one or more comma separated tags (typing "a," or pasting "a, b, c"). */
  const add = (text: string = q) => {
    const parts = text
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const next = [...value];
      for (const t of parts) if (!next.includes(t) && (!max || next.length < max)) next.push(t);
      if (next.length !== value.length) onChange(next);
    }
    setQ('');
  };
  return (
    <FormField label={label} help={help} error={error} htmlFor={id}>
      <div className={cn(controlClass(error), 'flex min-h-11 flex-wrap items-center gap-1.5 px-2 py-0')}>
        {value.map((v, i) => (
          <span key={`${v}-${i}`} className="inline-flex items-center gap-1 rounded-lg bg-navy-50 py-1 pl-2.5 pr-1 text-sm text-navy">
            {v}
            <button type="button" className="-my-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-lg hover:bg-navy-100" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={q}
          placeholder={placeholder}
          // Previously a deferred add() read the old text, so a pasted "tag," was dropped.
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setQ(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            } else if (e.key === 'Backspace' && !q && value.length > 0) onChange(value.slice(0, -1));
          }}
          onBlur={() => add()}
          className="h-11 min-w-[8rem] flex-1 border-0 bg-transparent px-1 text-[15px] focus:outline-none focus:ring-0"
        />
      </div>
    </FormField>
  );
}

// =====================================================================
// Sortable list (drag handle + up/down buttons for keyboard / phone)
// =====================================================================

function SortableRow({ id, children }: { id: string; children: (handle: ReactNode, dragging: boolean) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label="Drag to reorder"
      className="flex h-11 w-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-ink-mute hover:bg-surface active:cursor-grabbing"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="9" cy="6" r="1.6" />
        <circle cx="15" cy="6" r="1.6" />
        <circle cx="9" cy="12" r="1.6" />
        <circle cx="15" cy="12" r="1.6" />
        <circle cx="9" cy="18" r="1.6" />
        <circle cx="15" cy="18" r="1.6" />
      </svg>
    </button>
  );
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined, position: 'relative' }}>
      {children(handle, isDragging)}
    </li>
  );
}

export function SortableList({ ids, onMove, renderItem, className }: { ids: string[]; onMove: (from: number, to: number) => void; renderItem: (index: number, handle: ReactNode, dragging: boolean) => ReactNode; className?: string }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = ids.indexOf(String(e.active.id));
    const to = ids.indexOf(String(e.over.id));
    if (from >= 0 && to >= 0) onMove(from, to);
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className={cn('space-y-3', className)}>
          {ids.map((id, i) => (
            <SortableRow key={id} id={id}>
              {(handle, dragging) => renderItem(i, handle, dragging)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

export { arrayMove };

export function IconButton({ label, onClick, disabled, children, tone = 'default' }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; tone?: 'default' | 'danger' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-lg disabled:opacity-30', tone === 'danger' ? 'text-red-600 hover:bg-red-50' : 'text-ink-soft hover:bg-surface')}
    >
      {children}
    </button>
  );
}

export const Icons = {
  up: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M6 15l6-6 6 6" />
    </svg>
  ),
  down: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  ),
  trash: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  ),
  copy: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </svg>
  ),
  eye: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  eyeOff: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  ),
  chevron: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  ),
  external: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  ),
};

// =====================================================================
// Repeatable list: add / remove / reorder items of any shape
// =====================================================================

let keySeq = 0;
const newKey = () => `k${++keySeq}`;

export function RepeatableList<T>({
  label,
  help,
  items,
  onChange,
  newItem,
  renderItem,
  itemTitle,
  addLabel = 'Add item',
  min = 0,
  max,
  path,
}: {
  label: string;
  help?: ReactNode;
  items: T[];
  onChange: (items: T[]) => void;
  newItem: () => T;
  renderItem: (item: T, update: (next: T) => void, index: number) => ReactNode;
  itemTitle?: (item: T, index: number) => string;
  addLabel?: string;
  min?: number;
  max?: number;
  /** Error path of the array, e.g. "items" (errors like "items.0.title" are shown by the item fields). */
  path?: string;
}) {
  const keys = useRef<string[]>([]);
  if (keys.current.length !== items.length) {
    keys.current = items.map((_, i) => keys.current[i] ?? newKey());
  }
  const listError = useFieldError(path);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    keys.current = arrayMove(keys.current, from, to);
    onChange(arrayMove(items, from, to));
  };
  const remove = (i: number) => {
    keys.current = keys.current.filter((_, j) => j !== i);
    onChange(items.filter((_, j) => j !== i));
  };
  const add = () => {
    keys.current = [...keys.current, newKey()];
    onChange([...items, newItem()]);
  };
  const canAdd = !max || items.length < max;
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-[15px] font-medium text-ink">{label}</legend>
      {help && <HelpText>{help}</HelpText>}
      {listError && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {listError}
        </p>
      )}
      {items.length > 0 && (
        <SortableList
          ids={keys.current}
          onMove={move}
          renderItem={(i, handle, dragging) => {
            const item = items[i];
            if (item === undefined) return null;
            return (
              <div className={cn('rounded-xl border border-line bg-surface/60', dragging && 'shadow-pop')}>
                <div className="flex items-center gap-1 border-b border-line px-1.5 py-0.5">
                  {handle}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy">{itemTitle?.(item, i) || `Item ${i + 1}`}</span>
                  <IconButton label="Move up" onClick={() => move(i, i - 1)} disabled={i === 0}>
                    {Icons.up}
                  </IconButton>
                  <IconButton label="Move down" onClick={() => move(i, i + 1)} disabled={i === items.length - 1}>
                    {Icons.down}
                  </IconButton>
                  <IconButton label="Remove" tone="danger" onClick={() => remove(i)} disabled={items.length <= min}>
                    {Icons.trash}
                  </IconButton>
                </div>
                <div className="space-y-4 p-3 sm:p-4">
                  <ErrorScope path={path ? `${path}.${i}` : i}>{renderItem(item, (next) => onChange(items.map((x, j) => (j === i ? next : x))), i)}</ErrorScope>
                </div>
              </div>
            );
          }}
        />
      )}
      {items.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-4 text-center text-sm text-ink-mute">Nothing added yet.</p>}
      {canAdd && (
        <button type="button" onClick={add} className="inline-flex h-11 items-center gap-2 rounded-xl border border-dashed border-teal px-4 text-[15px] font-semibold text-teal hover:bg-teal-50">
          + {addLabel}
        </button>
      )}
      {!canAdd && <HelpText>Maximum of {max} reached.</HelpText>}
    </fieldset>
  );
}

// =====================================================================
// Layout helpers
// =====================================================================

export function FormSection({ title, description, children, actions, id }: { title: string; description?: ReactNode; children: ReactNode; actions?: ReactNode; id?: string }) {
  return (
    <section id={id} className="rounded-2xl border border-line bg-white p-4 shadow-card sm:p-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-navy">{title}</h2>
          {description && <p className="mt-0.5 text-[15px] text-ink-mute">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function Tabs<K extends string>({ tabs, value, onChange, label }: { tabs: [K, string][]; value: K; onChange: (k: K) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    if (next >= 0) {
      e.preventDefault();
      const tab = tabs[next];
      if (tab) onChange(tab[0]);
      refs.current[next]?.focus();
    }
  };
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card">
      {tabs.map(([key, text], i) => (
        <button
          key={key}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          type="button"
          aria-selected={value === key}
          tabIndex={value === key ? 0 : -1}
          onKeyDown={(e) => onKey(e, i)}
          onClick={() => onChange(key)}
          className={cn('h-11 shrink-0 rounded-lg px-4 text-[15px] font-semibold', value === key ? 'bg-navy text-white' : 'text-ink-soft hover:bg-surface')}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Sticky save bar shown at the bottom of long forms. */
export function SaveBar({ dirty, saving, onSave, onReset, saveLabel = 'Save changes', extra }: { dirty: boolean; saving: boolean; onSave: () => void; onReset?: () => void; saveLabel?: string; extra?: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-3 mt-6 flex flex-col gap-2 border-t border-line bg-white/95 px-3 py-3 backdrop-blur sm:-mx-5 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:-mx-8 lg:px-8">
      <p className="text-sm text-ink-mute" aria-live="polite">
        {dirty ? 'You have unsaved changes.' : 'All changes saved.'}
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {extra}
        {onReset && dirty && (
          <button type="button" onClick={onReset} className="h-11 rounded-xl border border-line px-5 text-[15px] font-semibold text-navy hover:bg-surface">
            Undo changes
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          aria-busy={saving || undefined}
          className="h-11 rounded-xl bg-navy px-6 text-[15px] font-semibold text-white hover:bg-navy-600 disabled:opacity-60"
        >
          {saving ? 'Saving…' : saveLabel}
        </button>
      </div>
    </div>
  );
}
