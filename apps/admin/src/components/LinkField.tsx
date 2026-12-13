'use client';

// Link pickers: choose one of the website's pages from a dropdown, or type a
// custom link. Used by buttons in sections, menus and the announcement bar.

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { POLICY_SLUGS, SYSTEM_PAGE_SLUGS, type PageKind } from '@tworoutes/shared';
import { api, errorMessage } from '@tworoutes/ui/api';
import { FormField, TextField, Toggle, controlClass, useFieldError, type Option } from './form';
import { itemsOf, pagePath, previewUrl } from '@/lib/site';
import { isLinkTarget } from '@/lib/validate';
import { cn } from '@tworoutes/ui';

interface PageRow {
  slug: string;
  title: string;
  kind: PageKind;
}

const EXTRA_LINKS: Option[] = [
  { value: '/signup', label: 'Sign up page' },
  { value: '/login', label: 'Log in page' },
  { value: '/account', label: 'Customer account' },
  { value: '/track', label: 'Track a shipment' },
];

const fallbackPages = (): PageRow[] => [
  ...SYSTEM_PAGE_SLUGS.map((slug) => ({ slug, title: slug === 'home' ? 'Home' : slug.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()), kind: 'system' as const })),
  ...POLICY_SLUGS.map((slug) => ({ slug, title: slug.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()), kind: 'policy' as const })),
];

let cache: Promise<PageRow[]> | null = null;

/** Loads the storefront page list once per session (falls back to the built-in list). */
export function loadPages(force = false): Promise<PageRow[]> {
  if (!cache || force) {
    cache = api<PageRow[] | { items: PageRow[] }>('/admin/storefront/pages?limit=100')
      .then((d) => {
        const rows = itemsOf(d);
        return rows.length > 0 ? rows : fallbackPages();
      })
      .catch((err: unknown) => {
        console.error('[admin] could not load page list for link picker:', errorMessage(err));
        cache = null;
        return fallbackPages();
      });
  }
  return cache;
}

export function usePageOptions(): Option[] {
  const [pages, setPages] = useState<PageRow[]>(fallbackPages);
  useEffect(() => {
    let alive = true;
    void loadPages().then((p) => alive && setPages(p));
    return () => {
      alive = false;
    };
  }, []);
  // Memoised: LinkField effects depend on this list, a new array every render re-ran them each time.
  return useMemo(() => {
    const groupLabel = (k: PageKind) => (k === 'policy' ? 'Policy' : k === 'custom' ? 'Your page' : 'Page');
    return [...pages.filter((p) => p?.slug).map((p) => ({ value: pagePath(p.slug), label: `${p.title || p.slug} (${groupLabel(p.kind)})` })), ...EXTRA_LINKS];
  }, [pages]);
}

const CUSTOM = '__custom__';

export function isValidHref(v: string): boolean {
  // Shared rule: site path, #anchor, mailto:/tel: or a full http(s) address ("//host" is rejected).
  return isLinkTarget(v);
}

/** Page dropdown + "Custom link" text box. Value is the href string. */
export function LinkField({ label, help, value, onChange, path, required = false }: { label: string; help?: ReactNode; value: string | undefined; onChange: (v: string) => void; path?: string; required?: boolean }) {
  const id = useId();
  const options = usePageOptions();
  const ctxError = useFieldError(path);
  const v = value ?? '';
  const isKnown = options.some((o) => o.value === v);
  const [custom, setCustom] = useState(!isKnown && v !== '');
  useEffect(() => {
    if (v && !options.some((o) => o.value === v)) setCustom(true);
  }, [v, options]);
  const localError = v && !isValidHref(v) ? 'Use a path like /rates or a full https:// link' : undefined;
  const error = ctxError ?? localError;
  return (
    <FormField label={label} help={help ?? 'Pick a page from your website, or choose “Custom link” to type any web address.'} error={error} htmlFor={id} required={required}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          id={id}
          value={custom ? CUSTOM : v}
          aria-invalid={Boolean(error) || undefined}
          onChange={(e) => {
            if (e.target.value === CUSTOM) {
              setCustom(true);
            } else {
              setCustom(false);
              onChange(e.target.value);
            }
          }}
          className={cn(controlClass(error), 'h-11 pr-8 sm:max-w-xs')}
        >
          <option value="">{required ? 'Choose a page…' : 'No link'}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
          <option value={CUSTOM}>Custom link…</option>
        </select>
        {custom && (
          <input
            aria-label={`${label} – custom web address`}
            value={v}
            placeholder="https://… or /ship-to/us"
            onChange={(e) => onChange(e.target.value.trim())}
            className={cn(controlClass(error), 'h-11 shrink-0 sm:flex-1 sm:shrink')}
          />
        )}
        {v && isValidHref(v) && !v.startsWith('mailto:') && !v.startsWith('tel:') && (
          <a href={v.startsWith('http') ? v : previewUrl(v.startsWith('#') ? `/${v}` : v)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center px-2 text-sm font-medium text-teal underline">
            Open
          </a>
        )}
      </div>
    </FormField>
  );
}

export interface Cta {
  label: string;
  href: string;
}

/** Button = text + link. Optional buttons get a "Show a button" switch. */
export function CtaField({ label, help, value, onChange, optional = true, path }: { label: string; help?: string; value: Cta | undefined; onChange: (v: Cta | undefined) => void; optional?: boolean; path: string }) {
  const on = value !== undefined;
  return (
    <div className="space-y-3 rounded-xl border border-line p-3 sm:p-4">
      {optional ? (
        <Toggle label={label} help={help ?? 'Turn on to show a button.'} checked={on} onChange={(c) => onChange(c ? { label: 'Learn more', href: '/' } : undefined)} />
      ) : (
        <p className="text-[15px] font-medium text-ink">{label}</p>
      )}
      {on && (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_1fr]">
          <TextField label="Button text" help="Short, e.g. “Get a quote”." value={value?.label} onChange={(t) => onChange({ label: t, href: value?.href ?? '' })} path={`${path}.label`} max={40} required />
          <LinkField label="Button goes to" value={value?.href} onChange={(h) => onChange({ label: value?.label ?? '', href: h })} path={`${path}.href`} required />
        </div>
      )}
    </div>
  );
}
