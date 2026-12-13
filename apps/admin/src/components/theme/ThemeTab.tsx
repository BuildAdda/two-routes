'use client';

// Menus, Branding & SEO → Festival theme.
// 1) "Live now" status, 2) pick a theme by hand (picture cards, optional dates,
// effects / logo toggles, preview, back to normal), 3) a yearly plan that
// switches themes on and off by date. Saved into branding.theme and
// branding.themeSchedule (whole branding document, validated with brandingSchema).

import { useEffect, useMemo, useState } from 'react';
import { THEMES, THEME_INFO, brandingSchema, type ThemeKey } from '@tworoutes/shared';
import { Button, cn } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { ErrorState, LoadingState, Modal, useConfirm, useToast } from '@/components/feedback';
import { FieldErrors, FormSection, HelpText, IconButton, Icons, SaveBar, SelectField, TextField, Toggle, zodIssuesToErrors } from '@/components/form';
import { WEB_URL, stripMeta } from '@/lib/site';
import {
  FESTIVAL_KEYS,
  describeLive,
  findOverlaps,
  formatDay,
  liveStatus,
  manualFromBranding,
  manualToBranding,
  newUid,
  planFromBranding,
  planToBranding,
  rangeError,
  rowStatus,
  shortThemeName,
  sortPlan,
  suggestionYear,
  suggestionsFor,
  themeName,
  type FestivalKey,
  type ManualThemeForm,
  type PlanRow,
  type Suggestion,
} from '@/lib/themes';
import { ThemeArt } from './ThemeArt';

const MAX_PLAN = 20;

const themePreviewUrl = (key: ThemeKey) => `${WEB_URL}/?theme=${encodeURIComponent(key)}`;

interface Saved {
  manual: ManualThemeForm;
  plan: Omit<PlanRow, 'uid' | 'suggested'>[];
}
const plainRow = (r: PlanRow): Saved['plan'][number] => ({ key: r.key, from: r.from, to: r.to, effects: r.effects, decorateLogo: r.decorateLogo });
const serialise = (manual: ManualThemeForm, plan: PlanRow[]): string => JSON.stringify({ manual, plan: plan.map(plainRow) } satisfies Saved);

export function ThemeTab({ onDirty }: { onDirty: (d: boolean) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [base, setBase] = useState<Record<string, unknown> | null>(null);
  const [manual, setManual] = useState<ManualThemeForm | null>(null);
  const [plan, setPlan] = useState<PlanRow[]>([]);
  const [snapshot, setSnapshot] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    setLoadError(null);
    api<Record<string, unknown> | null>('/admin/storefront/branding', { signal: c.signal })
      .then((raw) => {
        const b = stripMeta((raw ?? {}) as Record<string, unknown>) as Record<string, unknown>;
        const m = manualFromBranding(b.theme as Parameters<typeof manualFromBranding>[0]);
        const p = planFromBranding(b.themeSchedule as Parameters<typeof planFromBranding>[0]);
        setBase(b);
        setManual(m);
        setPlan(p);
        setSnapshot(serialise(m, p));
      })
      .catch((err: unknown) => {
        if ((err as Error).name === 'AbortError') return;
        console.error('[admin] load branding (theme) failed', err);
        setLoadError(errorMessage(err));
      });
    return () => c.abort();
  }, [tick]);

  const dirty = manual !== null && serialise(manual, plan) !== snapshot;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const overlaps = useMemo(() => findOverlaps(plan), [plan]);
  const saved = useMemo(() => {
    if (!snapshot) return null;
    const s = JSON.parse(snapshot) as Saved;
    return liveStatus(s.manual, s.plan.map((r) => ({ ...r, uid: '' })));
  }, [snapshot]);
  const edited = useMemo(() => (manual ? liveStatus(manual, plan) : null), [manual, plan]);

  if (loadError) return <ErrorState message={loadError} onRetry={() => setTick((t) => t + 1)} />;
  if (!manual || !base || !saved || !edited) return <LoadingState />;

  // Narrowed copy for the handlers below (no non-null assertions needed).
  const current: ManualThemeForm = manual;
  const setM = (patch: Partial<ManualThemeForm>) => setManual({ ...current, ...patch });
  const updateRow = (uid: string, patch: Partial<PlanRow>) => setPlan(plan.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));

  async function save(manualToSave: ManualThemeForm = current, successText = 'Festival theme saved. The website updates in a few seconds.') {
    if (saving) return false;
    const rows = sortPlan(plan);
    setPlan(rows);
    const live: Record<string, string> = {};
    const manualRange = manualToSave.key !== 'default' ? rangeError(manualToSave.from, manualToSave.to) : undefined;
    if (manualRange) live['theme.endAt'] = manualRange;
    const body = { ...base, theme: manualToBranding(manualToSave), themeSchedule: planToBranding(rows) };
    const parsed = brandingSchema.safeParse(body);
    const zodErrors = parsed.success ? {} : zodIssuesToErrors(parsed.error.issues);
    const all = { ...zodErrors, ...live };
    if (Object.keys(all).length > 0 || !parsed.success) {
      setErrors(all);
      const otherTab = Object.keys(all).some((k) => !k.startsWith('theme'));
      toast.error(otherTab ? 'Some settings on the “Branding & SEO” tab are not valid. Please fix them there first.' : 'Please fix the dates marked in red.');
      return false;
    }
    setSaving(true);
    setErrors({});
    try {
      await api('/admin/storefront/branding', { method: 'PUT', body: parsed.data as unknown as Record<string, unknown> });
      setManual(manualToSave);
      setPlan(rows.map((r) => ({ ...r, suggested: false })));
      setSnapshot(serialise(manualToSave, rows));
      toast.success(successText);
      return true;
    } catch (err) {
      console.error('[admin] save festival theme failed', err);
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function backToNormal() {
    // What the website would show once the hand-picked theme is off (the yearly plan may still apply).
    const after = liveStatus({ ...current, key: 'default', from: '', to: '' }, plan);
    const scheduleLive = after.active.source === 'schedule';
    const ok = await confirm({
      title: 'Back to the normal look?',
      message: (
        <>
          <p>The theme chosen by hand is switched off and saved straight away{dirty ? ', together with your other changes on this tab' : ''}.</p>
          {scheduleLive && (
            <p className="mt-2 font-medium text-orange-800">
              Note: the yearly plan will still show {shortThemeName(after.active.key)} ({after.until}). Remove or change that row if you want the normal look now.
            </p>
          )}
        </>
      ),
      confirmLabel: 'Yes, back to normal',
      tone: 'primary',
    });
    if (!ok) return;
    await save({ ...current, key: 'default', from: '', to: '' }, 'Back to the normal look. The website updates in a few seconds.');
  }

  async function removeRow(row: PlanRow) {
    const ok = await confirm({
      title: 'Remove this festival from the plan?',
      message: `${themeName(row.key)}${row.from ? `, ${formatDay(row.from)} – ${formatDay(row.to)}` : ''}. Nothing changes on the website until you save.`,
      confirmLabel: 'Remove',
    });
    if (ok) setPlan(plan.filter((r) => r.uid !== row.uid));
  }

  function addRow() {
    const used = new Set(plan.map((r) => r.key));
    const key = FESTIVAL_KEYS.find((k) => !used.has(k)) ?? 'diwali';
    setPlan([...plan, { uid: newUid(), key, from: '', to: '', effects: true, decorateLogo: true }]);
  }

  function addSuggestions(list: Suggestion[]) {
    const rows = list.map((s) => ({ uid: newUid(), key: s.key, from: s.from, to: s.to, effects: true, decorateLogo: true, suggested: true }));
    setPlan(sortPlan([...plan, ...rows]).slice(0, MAX_PLAN));
    toast.info(`Added ${rows.length} suggested date${rows.length === 1 ? '' : 's'}. Check each date, then press “Save festival theme”.`);
  }

  const year = suggestionYear();
  const isManual = manual.key !== 'default';
  const liveTone = saved.active.source === 'default' ? 'bg-gray-400' : 'bg-teal';
  const afterSave = describeLive(edited);

  return (
    <FieldErrors errors={errors}>
      <div className="space-y-6">
        {/* ---------- Status ---------- */}
        <section aria-labelledby="theme-live" className="rounded-2xl border border-line bg-white p-4 shadow-card sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <ThemeArt theme={saved.active.key} className="h-20 w-32 shrink-0 rounded-xl border border-line" />
            <div className="min-w-0 flex-1 space-y-1">
              <h2 id="theme-live" className="flex items-center gap-2 text-lg font-semibold text-navy">
                <span className={cn('inline-block h-2.5 w-2.5 shrink-0 rounded-full', liveTone)} aria-hidden="true" />
                Live now: {describeLive(saved)}
              </h2>
              {saved.next && (
                <p className="text-[15px] text-ink-soft">
                  Next in the plan: {themeName(saved.next.key)} from {formatDay(saved.next.from, true)}
                </p>
              )}
              {dirty && afterSave !== describeLive(saved) && <p className="text-[15px] font-medium text-orange-800">After you save: {afterSave}</p>}
              <HelpText>A theme chosen by hand wins. Otherwise the yearly plan decides. Visitors who prefer less motion always see still decorations.</HelpText>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <a href={themePreviewUrl(saved.active.key)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-navy hover:bg-surface">
              See the website now {Icons.external}
            </a>
            {(saved.active.source === 'manual' || isManual) && (
              <Button variant="secondary" onClick={() => void backToNormal()} disabled={saving} className="text-[15px]">
                Back to normal
              </Button>
            )}
          </div>
        </section>

        {/* ---------- Manual theme ---------- */}
        <FormSection title="Choose a theme by hand" description="Tap a picture. “Normal” means no festival theme (the yearly plan below can still switch one on).">
          <fieldset className="min-w-0">
            <legend className="sr-only">Festival theme</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {THEMES.map((k) => {
                const selected = manual.key === k;
                return (
                  <label
                    key={k}
                    className={cn(
                      'relative flex min-h-11 cursor-pointer flex-col overflow-hidden rounded-xl border bg-white transition focus-within:ring-4 focus-within:ring-teal/25',
                      selected ? 'border-navy ring-2 ring-navy' : 'border-line hover:border-navy/40',
                    )}
                  >
                    <input type="radio" name="festival-theme" value={k} checked={selected} onChange={() => setM({ key: k })} className="sr-only" />
                    <ThemeArt theme={k} className="aspect-[5/3] w-full" />
                    <span className="flex flex-1 flex-col gap-0.5 p-2.5 sm:p-3">
                      <span className="text-[15px] font-semibold leading-tight text-navy">{THEME_INFO[k].name}</span>
                      <span className="text-sm leading-snug text-ink-mute">{THEME_INFO[k].description}</span>
                    </span>
                    {selected && (
                      <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-navy text-sm font-bold text-white shadow" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>

          {isManual && (
            <div className="space-y-4 rounded-xl border border-line bg-surface/60 p-3 sm:p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="From (optional)" help="Empty = starts as soon as you save." type="date" value={manual.from} onChange={(from) => setM({ from })} path="theme.startAt" />
                <TextField label="To (optional)" help="Empty = stays on until you change it." type="date" value={manual.to} onChange={(to) => setM({ to })} path="theme.endAt" error={rangeError(manual.from, manual.to)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Toggle label="Moving effects (snow, fireworks)" help="Off = still decorations only." checked={manual.effects} onChange={(effects) => setM({ effects })} />
                <Toggle label="Decorate the logo" help="A small Santa hat, diya or flower on the logo." checked={manual.decorateLogo} onChange={(decorateLogo) => setM({ decorateLogo })} />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <a href={themePreviewUrl(manual.key)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-teal px-4 text-[15px] font-semibold text-white hover:bg-teal-700">
              Preview “{shortThemeName(manual.key)}” on website {Icons.external}
            </a>
          </div>
          <HelpText>The preview only changes what you see — visitors keep seeing the live theme until you save.</HelpText>
        </FormSection>

        {/* ---------- Yearly plan ---------- */}
        <FormSection
          title="Yearly plan"
          description="Festival looks that switch on and off by themselves on these dates. Used when no theme is chosen by hand."
          actions={
            <Button variant="secondary" onClick={() => setSuggestOpen(true)} disabled={plan.length >= MAX_PLAN} className="whitespace-nowrap text-[15px]">
              Suggest dates for {year}
            </Button>
          }
        >
          {plan.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-[15px] text-ink-mute">No festivals planned yet. Add one, or use “Suggest dates for {year}”.</p>}
          <ul className="space-y-3">
            {plan.map((row, i) => {
              const status = rowStatus(row);
              const clash = overlaps.get(i);
              const rowRange = rangeError(row.from, row.to);
              return (
                <li key={row.uid} className={cn('rounded-xl border bg-white p-3 sm:p-4', row.suggested ? 'border-orange border-dashed' : 'border-line', status === 'past' && 'opacity-75')}>
                  <div className="flex items-start gap-3">
                    <ThemeArt theme={row.key} className="hidden h-11 w-[72px] shrink-0 rounded-lg border border-line sm:block" />
                    <div className="min-w-0 flex-1">
                      <SelectField label={`Festival ${i + 1}`} srOnlyLabel value={row.key} onChange={(v) => updateRow(row.uid, { key: v as FestivalKey })} options={FESTIVAL_KEYS.map((k) => ({ value: k, label: THEME_INFO[k].name }))} />
                    </div>
                    <IconButton label={`Remove ${themeName(row.key)}`} tone="danger" onClick={() => removeRow(row)}>
                      {Icons.trash}
                    </IconButton>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <StatusChip status={status} overridden={status === 'live' && edited.active.source === 'manual'} />
                    {row.suggested && <span className="inline-flex items-center rounded-full bg-orange-50 px-2.5 py-1 text-sm font-medium text-orange-800">Suggested — check the dates</span>}
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
                    <TextField label="Start date" type="date" value={row.from} onChange={(from) => updateRow(row.uid, { from })} path={`themeSchedule.${i}.startAt`} required />
                    <TextField label="End date" type="date" value={row.to} onChange={(to) => updateRow(row.uid, { to })} path={`themeSchedule.${i}.endAt`} error={rowRange} required />
                    <Toggle label="Moving effects" checked={row.effects} onChange={(effects) => updateRow(row.uid, { effects })} className="lg:pt-7" />
                    <Toggle label="Decorate the logo" checked={row.decorateLogo} onChange={(decorateLogo) => updateRow(row.uid, { decorateLogo })} className="lg:pt-7" />
                  </div>
                  {clash && clash.length > 0 && (
                    <p role="status" className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-sm font-medium text-orange-800">
                      Dates overlap with {clash.map((j) => themeName(plan[j]?.key)).join(', ')}. On overlapping days the one that starts first is shown.
                    </p>
                  )}
                  <a href={themePreviewUrl(row.key)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex h-11 items-center gap-1.5 text-[15px] font-semibold text-teal underline-offset-2 hover:underline">
                    Preview {themeName(row.key)} {Icons.external}
                  </a>
                </li>
              );
            })}
          </ul>
          {plan.length < MAX_PLAN ? (
            <button type="button" onClick={addRow} className="inline-flex h-11 items-center gap-2 rounded-xl border border-dashed border-teal px-4 text-[15px] font-semibold text-teal hover:bg-teal-50">
              + Add festival
            </button>
          ) : (
            <HelpText>Maximum of {MAX_PLAN} festivals reached.</HelpText>
          )}
          <HelpText>The list is sorted by start date when you save. Festival days change every year — check the dates each year.</HelpText>
        </FormSection>
      </div>

      <SuggestDialog open={suggestOpen} year={year} plan={plan} room={MAX_PLAN - plan.length} onClose={() => setSuggestOpen(false)} onAdd={(list) => {
          addSuggestions(list);
          setSuggestOpen(false);
        }} />

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={() => void save()}
        onReset={() => {
          const s = JSON.parse(snapshot) as Saved;
          setManual(s.manual);
          setPlan(s.plan.map((r) => ({ ...r, uid: newUid() })));
          setErrors({});
        }}
        saveLabel="Save festival theme"
      />
    </FieldErrors>
  );
}

function StatusChip({ status, overridden }: { status: ReturnType<typeof rowStatus>; overridden?: boolean }) {
  const map = {
    live: ['Live now', 'bg-teal-50 text-teal-700'],
    upcoming: ['Coming up', 'bg-navy-50 text-navy'],
    past: ['Finished', 'bg-gray-100 text-ink-soft'],
    incomplete: ['Pick both dates', 'bg-gray-100 text-ink-soft'],
  } as const;
  const [text, tone] = overridden ? (['On these dates now — the theme chosen by hand wins', 'bg-gray-100 text-ink-soft'] as const) : map[status];
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-sm font-medium', tone)}>{text}</span>;
}

function SuggestDialog({ open, year, plan, room, onClose, onAdd }: { open: boolean; year: number; plan: PlanRow[]; room: number; onClose: () => void; onAdd: (list: Suggestion[]) => void }) {
  const [items, setItems] = useState<Suggestion[]>([]);
  useEffect(() => {
    if (open) setItems(suggestionsFor(year));
  }, [open, year]);
  const already = (s: Suggestion) => plan.some((r) => r.key === s.key && r.from && r.to && r.from <= s.to && s.from <= r.to);
  const chosen = items.filter((s) => s.checked && !already(s));
  const tooMany = chosen.length > room;
  return (
    <Modal
      open={open}
      title={`Suggested festival dates for ${year}`}
      description="Typical windows around each festival. Nothing is saved until you press “Save festival theme”."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onAdd(chosen)} disabled={chosen.length === 0 || tooMany}>
            Add {chosen.length} to the plan
          </Button>
        </>
      }
    >
      <p className="mb-3 rounded-lg bg-orange-50 px-3 py-2 text-sm font-medium text-orange-800">Festival dates follow the Hindu calendar and move every year. Please check the exact dates before saving — you can change them after adding.</p>
      {items.length === 0 && <p className="text-[15px] text-ink-mute">No suggestions for {year} yet. Add the festivals by hand.</p>}
      <ul className="divide-y divide-line">
        {items.map((s, i) => {
          const dup = already(s);
          return (
            <li key={s.key}>
              <label className={cn('flex min-h-11 items-start gap-3 py-3', dup ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}>
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0 rounded border-line text-teal focus:ring-teal/30"
                  checked={s.checked && !dup}
                  disabled={dup}
                  onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, checked: e.target.checked } : x)))}
                />
                <ThemeArt theme={s.key} className="h-10 w-16 shrink-0 rounded-md border border-line" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-navy">{themeName(s.key)}</span>
                  <span className="block text-[15px] text-ink-soft">
                    {formatDay(s.from)} – {formatDay(s.to)}
                  </span>
                  <span className="block text-sm text-ink-mute">{dup ? 'Already in your plan' : s.note}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {tooMany && <p className="mt-2 text-sm font-medium text-red-600">The plan can hold {MAX_PLAN} festivals. Untick {chosen.length - room} to continue.</p>}
    </Modal>
  );
}
