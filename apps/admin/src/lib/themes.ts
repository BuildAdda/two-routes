// Festival theme helpers for Admin → Menus, Branding & SEO → Festival theme.
// Dates are edited as plain "YYYY-MM-DD" (the owner's local day): a start date
// begins at 00:00 and an end date lasts until 23:59:59 that day.

import { THEMES, THEME_INFO, resolveActiveTheme, type ActiveTheme, type ThemeKey } from '@tworoutes/shared';

export type FestivalKey = Exclude<ThemeKey, 'default'>;
export const FESTIVAL_KEYS = THEMES.filter((k): k is FestivalKey => k !== 'default');

/** Manual theme as edited in the form. Empty date = no limit. */
export interface ManualThemeForm {
  key: ThemeKey;
  from: string;
  to: string;
  effects: boolean;
  decorateLogo: boolean;
}

/** One row of the yearly plan as edited in the form. */
export interface PlanRow {
  /** Local React key only (never saved). */
  uid: string;
  key: FestivalKey;
  from: string;
  to: string;
  effects: boolean;
  decorateLogo: boolean;
  /** Added from "Suggest dates" and not saved yet. */
  suggested?: boolean;
}

let uidSeq = 0;
export const newUid = () => `t${Date.now().toString(36)}${++uidSeq}`;

const pad = (n: number) => String(n).padStart(2, '0');

/** Date | ISO string → "YYYY-MM-DD" in the browser's time zone ('' when empty/invalid). */
export function toDateInput(v: unknown): string {
  if (v === undefined || v === null || v === '') return '';
  const d = new Date(v as string);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" → ISO string at the start (00:00) or end (23:59:59.999) of that local day. */
export function fromDateInput(v: string, edge: 'start' | 'end'): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (!m) return undefined;
  const d = edge === 'start' ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0) : new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

/** "2027-11-05" → "5 Nov 2027" (year omitted when it is the current year and short=true). */
export function formatDay(v: string | undefined | null, short = false): string {
  if (!v) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(short && sameYear ? {} : { year: 'numeric' }) });
}

export const themeName = (k: ThemeKey | string | undefined) => (k && k in THEME_INFO ? THEME_INFO[k as ThemeKey].name : 'Normal (no festival)');

/** Short name for status lines ("Normal look" instead of "Normal (no festival)"). */
export const shortThemeName = (k: ThemeKey | string | undefined) => (!k || k === 'default' ? 'Normal look' : themeName(k));

// ---------------------------------------------------------------------
// Form ⇄ branding data
// ---------------------------------------------------------------------

interface RawTheme {
  key?: string;
  startAt?: unknown;
  endAt?: unknown;
  effects?: boolean;
  decorateLogo?: boolean;
}

const isThemeKey = (k: unknown): k is ThemeKey => typeof k === 'string' && (THEMES as readonly string[]).includes(k);
const isFestivalKey = (k: unknown): k is FestivalKey => isThemeKey(k) && k !== 'default';

export function manualFromBranding(theme: RawTheme | null | undefined): ManualThemeForm {
  return {
    key: isThemeKey(theme?.key) ? theme.key : 'default',
    from: toDateInput(theme?.startAt),
    to: toDateInput(theme?.endAt),
    effects: theme?.effects ?? true,
    decorateLogo: theme?.decorateLogo ?? true,
  };
}

export function planFromBranding(schedule: RawTheme[] | null | undefined): PlanRow[] {
  return sortPlan(
    (Array.isArray(schedule) ? schedule : [])
      .filter((r) => isFestivalKey(r?.key))
      .map((r) => ({ uid: newUid(), key: r.key as FestivalKey, from: toDateInput(r.startAt), to: toDateInput(r.endAt), effects: r.effects ?? true, decorateLogo: r.decorateLogo ?? true })),
  );
}

/** Values sent to the API (validated with brandingSchema before the PUT). */
export function manualToBranding(m: ManualThemeForm) {
  const isDefault = m.key === 'default';
  return {
    key: m.key,
    startAt: isDefault ? undefined : fromDateInput(m.from, 'start'),
    endAt: isDefault ? undefined : fromDateInput(m.to, 'end'),
    effects: m.effects,
    decorateLogo: m.decorateLogo,
  };
}

export function planToBranding(rows: PlanRow[]) {
  // Missing dates are sent as '' so zod reports "Please pick a date" on that row.
  return rows.map((r) => ({ key: r.key, startAt: fromDateInput(r.from, 'start') ?? '', endAt: fromDateInput(r.to, 'end') ?? '', effects: r.effects, decorateLogo: r.decorateLogo }));
}

/** Sort by start date; rows without a start date go last (stable). */
export function sortPlan(rows: PlanRow[]): PlanRow[] {
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      if (!a.r.from && !b.r.from) return a.i - b.i;
      if (!a.r.from) return 1;
      if (!b.r.from) return -1;
      return a.r.from.localeCompare(b.r.from) || a.r.to.localeCompare(b.r.to) || a.i - b.i;
    })
    .map((x) => x.r);
}

// ---------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------

/** "End must be after start" (checked live, before saving). */
export function rangeError(from: string, to: string): string | undefined {
  if (from && to && to < from) return 'End date must be after the start date';
  return undefined;
}

/** For each row index, the indexes of other rows whose dates overlap it. */
export function findOverlaps(rows: PlanRow[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  rows.forEach((a, i) => {
    if (!a.from || !a.to || a.to < a.from) return;
    rows.forEach((b, j) => {
      if (i === j || !b.from || !b.to || b.to < b.from) return;
      if (a.from <= b.to && b.from <= a.to) out.set(i, [...(out.get(i) ?? []), j]);
    });
  });
  return out;
}

export type RowStatus = 'live' | 'upcoming' | 'past' | 'incomplete';
export function rowStatus(r: { from: string; to: string }, today = toDateInput(new Date())): RowStatus {
  if (!r.from || !r.to) return 'incomplete';
  if (r.to < today) return 'past';
  if (r.from > today) return 'upcoming';
  return 'live';
}

// ---------------------------------------------------------------------
// "Live now" status line
// ---------------------------------------------------------------------

export interface LiveStatus {
  active: ActiveTheme;
  /** "until 5 Nov" / "no end date" / '' */
  until: string;
  /** Next planned festival after today, if any. */
  next?: { key: FestivalKey; from: string };
}

/** What the website shows now for the given (saved or edited) theme + plan. */
export function liveStatus(manual: ManualThemeForm, plan: PlanRow[], now = new Date()): LiveStatus {
  const asDate = (iso: string | undefined) => (iso ? new Date(iso) : undefined);
  const m = manualToBranding(manual);
  const theme = { ...m, startAt: asDate(m.startAt), endAt: asDate(m.endAt) };
  const schedule = sortPlan(plan)
    .filter((r) => r.from && r.to && r.to >= r.from)
    .map((r) => ({ key: r.key, startAt: asDate(fromDateInput(r.from, 'start')), endAt: asDate(fromDateInput(r.to, 'end')), effects: r.effects, decorateLogo: r.decorateLogo }));
  // Same order as the saved data (sorted), so "first match wins" agrees with the website.
  const active = resolveActiveTheme({ theme, themeSchedule: schedule }, now);
  let until = '';
  if (active.source === 'manual') until = manual.to ? `until ${formatDay(manual.to, true)}` : 'no end date';
  if (active.source === 'schedule') {
    const today = toDateInput(now);
    const row = plan.find((r) => r.key === active.key && r.from && r.to && r.from <= today && today <= r.to);
    if (row) until = `until ${formatDay(row.to, true)}`;
  }
  const today = toDateInput(now);
  const upcoming = sortPlan(plan).find((r) => r.from && r.to && r.from > today && r.to >= r.from);
  return { active, until, next: upcoming ? { key: upcoming.key, from: upcoming.from } : undefined };
}

export function describeLive(s: LiveStatus): string {
  const name = shortThemeName(s.active.key);
  if (s.active.source === 'default') return `${name} (no festival theme)`;
  const src = s.active.source === 'manual' ? 'chosen by hand' : 'from the yearly plan';
  return `${name} (${src}${s.until ? `, ${s.until}` : ''})`;
}

// ---------------------------------------------------------------------
// "Suggest dates" helper — typical Indian festival windows.
// Festival days move every year (lunar calendar): always check them.
// ---------------------------------------------------------------------

export interface Suggestion {
  key: FestivalKey;
  from: string;
  to: string;
  note: string;
  /** Pre-ticked in the dialog. */
  checked: boolean;
}

const SUGGESTIONS: Record<number, Suggestion[]> = {
  2027: [
    { key: 'holi', from: '2027-03-18', to: '2027-03-23', note: 'Holi is expected on 22 Mar 2027', checked: true },
    { key: 'rakhi', from: '2027-08-13', to: '2027-08-18', note: 'Raksha Bandhan is expected on 17 Aug 2027', checked: true },
    { key: 'diwali', from: '2027-10-22', to: '2027-11-02', note: 'Diwali is expected on 29 Oct 2027 (till Bhai Dooj)', checked: true },
    { key: 'halloween', from: '2027-10-29', to: '2027-11-01', note: 'Clashes with Diwali in 2027 — not ticked', checked: false },
    { key: 'winter', from: '2027-12-01', to: '2027-12-14', note: 'Early winter, before Christmas', checked: true },
    { key: 'christmas', from: '2027-12-15', to: '2028-01-01', note: 'Christmas and New Year', checked: true },
  ],
  2028: [
    { key: 'holi', from: '2028-03-07', to: '2028-03-12', note: 'Holi is expected on 11 Mar 2028', checked: true },
    { key: 'rakhi', from: '2028-08-01', to: '2028-08-06', note: 'Raksha Bandhan is expected on 5 Aug 2028', checked: true },
    { key: 'diwali', from: '2028-10-11', to: '2028-10-21', note: 'Diwali is expected on 17 Oct 2028', checked: true },
    { key: 'halloween', from: '2028-10-27', to: '2028-11-01', note: 'Halloween is 31 Oct', checked: true },
    { key: 'winter', from: '2028-12-01', to: '2028-12-14', note: 'Early winter, before Christmas', checked: true },
    { key: 'christmas', from: '2028-12-15', to: '2029-01-01', note: 'Christmas and New Year', checked: true },
  ],
};

/** The plan year to suggest: next year from October on, else this year (limited to years we have). */
export function suggestionYear(now = new Date()): number {
  const years = Object.keys(SUGGESTIONS).map(Number).sort();
  const wanted = now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
  return years.find((y) => y >= wanted) ?? years.at(-1) ?? wanted;
}

export function suggestionsFor(year: number): Suggestion[] {
  return (SUGGESTIONS[year] ?? []).map((s) => ({ ...s }));
}
