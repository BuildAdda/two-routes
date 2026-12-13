'use client';

// Rate cards & currency. Plain-English form grouped into Weight, Services,
// Zones & prices, Fees, Tax & markup, Duty estimates and Extra charges.
// No JSON anywhere: every value has its own box.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  PRICE_RULE_TYPES,
  SERVICE_CODES,
  priceRuleSchema,
  type FxInfo,
  type PriceRule,
  type RateCardConfig,
  type ServiceRate,
  type WeightSlab,
} from '@tworoutes/shared';
import { Button, PageHeader, cn, formatDate } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { ErrorState, LoadingState, useConfirm, useToast, useUnsavedChanges } from '@/components/feedback';
import {
  FieldErrors,
  FormSection,
  IconButton,
  Icons,
  MultiSelect,
  NumberField,
  RepeatableList,
  SaveBar,
  SelectField,
  Tabs,
  TagInput,
  TextField,
  Toggle,
  zodIssuesToErrors,
} from '@/components/form';
import { useDestinationOptions } from '@/lib/options';
import { previewUrl } from '@/lib/site';
import { useApi } from '@/lib/useApi';

interface RatesData {
  config: RateCardConfig;
  fx: FxInfo;
  fxSettings: { markupPct: number; manualRate: number; lockMinutes: number };
  history: { _id: string; name: string; active: boolean; updatedAt: string }[];
}

const SERVICE_LABEL: Record<string, string> = {
  express: 'Express',
  standard: 'Standard',
  economy: 'Economy',
};
const RULE_TYPE: Record<(typeof PRICE_RULE_TYPES)[number], { label: string; help: string; unit: string }> = {
  fixed: {
    label: 'Fixed amount',
    help: 'The same rupee amount on every parcel, e.g. ₹150 packaging.',
    unit: '₹',
  },
  per_kg: {
    label: 'Amount per kg',
    help: 'Rupees for each chargeable kg, e.g. ₹20 × 3 kg = ₹60.',
    unit: '₹/kg',
  },
  pct_freight: {
    label: '% of shipping charge',
    help: 'A percentage of the basic shipping (freight) price only.',
    unit: '%',
  },
  pct_subtotal: {
    label: '% of total before tax',
    help: 'A percentage of all charges added so far, before markup and GST.',
    unit: '%',
  },
};

type RatesTab = 'prices' | 'weight' | 'fees' | 'extras' | 'currency' | 'versions';
const TAB_LABEL: Record<RatesTab, string> = {
  prices: 'Zone prices',
  weight: 'Weight & services',
  fees: 'Fees & tax',
  extras: 'Duty & extra charges',
  currency: 'Dollar rate',
  versions: 'Versions',
};
const TAB_ORDER: RatesTab[] = ['prices', 'weight', 'fees', 'extras', 'currency', 'versions'];
/** Which tab shows the field an error key belongs to (so publish can jump there). */
function tabOfError(key: string): RatesTab | null {
  if (key === 'name') return null;
  if (key.startsWith('rates')) return 'prices';
  if (key.startsWith('dutyEstimates') || key.startsWith('priceRules')) return 'extras';
  if (
    [
      'volumetricDivisor',
      'roundingStepKg',
      'minChargeableKg',
      'maxWeightKg',
      'maxLengthCm',
      '_form',
    ].includes(key) ||
    key.startsWith('services')
  )
    return 'weight';
  return 'fees';
}

const ruleKey = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'extra_charge';

function Group({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <FormSection title={title} description={description}>
      {children}
    </FormSection>
  );
}

/** Compact number box for table cells: keeps what is typed (e.g. "12.") and reports a number, or undefined when empty. */
function CellNumber({
  value,
  onChange,
  label,
  step = 'any',
  prefix,
  invalid = false,
}: {
  value: number;
  onChange: (v: number | undefined) => void;
  label: string;
  step?: number | 'any';
  prefix?: string;
  invalid?: boolean;
}) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : '');
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(Number.isFinite(value) ? String(value) : '');
    }
  }, [value]);
  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-ink-mute">
          {prefix}
        </span>
      )}
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={text}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          const n = t.trim() === '' ? undefined : Number(t);
          const next = n !== undefined && Number.isFinite(n) ? n : undefined;
          last.current = next ?? Number.NaN;
          onChange(next);
        }}
        className={cn(
          'h-10 w-full rounded-lg border bg-white pr-2 text-[15px] tabular-nums focus:border-teal focus:outline-none',
          prefix ? 'pl-7' : 'pl-2.5',
          invalid ? 'border-red-400 bg-red-50' : 'border-line',
        )}
      />
    </div>
  );
}

const money = (n: number) => (Number.isFinite(n) ? `₹${Math.round(n).toLocaleString('en-IN')}` : '-');

/** Fills a weight range in one go: rows from → to (kg) every `step` kg, price rising by `add` per row. */
function BulkAdd({ last, onAdd }: { last: WeightSlab | undefined; onAdd: (rows: WeightSlab[]) => void }) {
  const [open, setOpen] = useState(false);
  const start = (last?.uptoKg ?? 0) + 0.5;
  const [form, setForm] = useState({
    from: start,
    to: start + 4.5,
    step: 0.5,
    price: last?.priceINR ?? 0,
    add: 0,
  });
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <Button
        variant="secondary"
        onClick={() => {
          setForm({ from: start, to: start + 4.5, step: 0.5, price: last?.priceINR ?? 0, add: 0 });
          setError(null);
          setOpen(true);
        }}
      >
        Add many rows…
      </Button>
    );
  const count =
    form.step > 0 && form.to >= form.from ? Math.floor((form.to - form.from) / form.step + 1e-9) + 1 : 0;
  const apply = () => {
    if (!(form.from > 0) || !(form.step > 0) || !(form.to >= form.from))
      return setError('“From” must be more than 0, “to” at least “from”, and the step more than 0.');
    if (count > 200) return setError(`That makes ${count} rows. Please keep it to 200 or fewer.`);
    if (form.price < 0) return setError('The first price cannot be below 0.');
    const rows: WeightSlab[] = [];
    for (let i = 0; i < count; i += 1)
      rows.push({
        uptoKg: Math.round((form.from + i * form.step) * 1000) / 1000,
        priceINR: Math.max(0, Math.round((form.price + i * form.add) * 100) / 100),
      });
    onAdd(rows);
    setOpen(false);
  };
  const box = (key: keyof typeof form, label: string, unit: string) => (
    <label className="flex flex-col gap-1 text-sm text-ink-soft">
      <span>
        {label} <span className="text-ink-mute">({unit})</span>
      </span>
      <CellNumber
        label={label}
        value={form[key]}
        onChange={(v) => setForm((f) => ({ ...f, [key]: v ?? 0 }))}
      />
    </label>
  );
  return (
    <div className="space-y-3 rounded-xl border border-teal-100 bg-teal-50/40 p-3">
      <p className="text-[15px] font-semibold text-navy">Add many rows at once</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {box('from', 'From', 'kg')}
        {box('to', 'To', 'kg')}
        {box('step', 'Every', 'kg')}
        {box('price', 'First price', '₹')}
        {box('add', 'Add per row', '₹')}
      </div>
      <p className="text-sm text-ink-mute">
        {count > 0
          ? `Makes ${count} rows: ${form.from} kg = ${money(form.price)} … ${Math.round((form.from + (count - 1) * form.step) * 1000) / 1000} kg = ${money(form.price + (count - 1) * form.add)}. Rows with the same weight are replaced.`
          : 'Fill in the boxes to see the rows.'}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={apply}>Add rows</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

const byWeight = (a: WeightSlab, b: WeightSlab) => a.uptoKg - b.uptoKg;

/** One zone + service price list as a compact table (scrolls inside itself) instead of one card per row. */
function SlabTable({
  rate,
  onChange,
  copySources,
  onCopy,
}: {
  rate: ServiceRate;
  onChange: (r: ServiceRate) => void;
  copySources: { key: string; label: string }[];
  onCopy: (key: string) => void;
}) {
  const slabs = rate.slabs ?? [];
  const [findKg, setFindKg] = useState('');
  const setSlabs = (next: WeightSlab[]) => onChange({ ...rate, slabs: next });
  const outOfOrder = slabs.some((s, i) => i > 0 && !(s.uptoKg > (slabs[i - 1]?.uptoKg ?? 0)));
  const target = Number(findKg);
  // "Which row prices a 7.3 kg parcel?" – the first row whose weight covers it.
  const matchIdx =
    findKg.trim() && target > 0
      ? [...slabs]
          .map((s, i) => ({ s, i }))
          .sort((a, b) => byWeight(a.s, b.s))
          .find(({ s }) => s.uptoKg >= target)?.i
      : undefined;
  const merge = (rows: WeightSlab[]) => {
    const map = new Map<number, WeightSlab>();
    for (const s of slabs) map.set(s.uptoKg, s);
    for (const r of rows) map.set(r.uptoKg, r);
    setSlabs([...map.values()].sort(byWeight));
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm text-ink-soft">
          <span>Check a weight</span>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={findKg}
            onChange={(e) => setFindKg(e.target.value)}
            placeholder="e.g. 7.3"
            className="h-10 w-32 rounded-lg border border-line bg-white px-2.5 text-[15px] focus:border-teal focus:outline-none"
          />
        </label>
        {findKg.trim() && target > 0 && (
          <p className="pb-2 text-sm text-ink">
            {matchIdx !== undefined && slabs[matchIdx] ? (
              <>
                {target} kg costs <b>{money(slabs[matchIdx]?.priceINR ?? 0)}</b> (row up to{' '}
                {slabs[matchIdx]?.uptoKg} kg)
              </>
            ) : (
              <>
                {target} kg is above the last row: last price + {money(rate.perKgAboveINR)} per extra kg
              </>
            )}
          </p>
        )}
        {copySources.length > 0 && (
          <label className="ml-auto flex flex-col gap-1 text-sm text-ink-soft">
            <span>Copy prices from</span>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) onCopy(e.target.value);
              }}
              className="h-10 rounded-lg border border-line bg-white px-2.5 text-[15px] focus:border-teal focus:outline-none"
            >
              <option value="">Choose…</option>
              {copySources.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {outOfOrder && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-800"
        >
          <span>Some rows are not in order from light to heavy (marked in red).</span>
          <Button variant="secondary" onClick={() => setSlabs([...slabs].sort(byWeight))}>
            Sort light → heavy
          </Button>
        </div>
      )}

      <div className="max-h-[28rem] overflow-auto rounded-xl border border-line">
        <table className="w-full text-left text-[15px]">
          <thead className="sticky top-0 z-10 bg-surface text-xs uppercase tracking-wide text-ink-mute">
            <tr>
              <th scope="col" className="w-12 px-3 py-2.5 font-semibold">
                #
              </th>
              <th scope="col" className="px-2 py-2.5 font-semibold">
                Up to (kg)
              </th>
              <th scope="col" className="px-2 py-2.5 font-semibold">
                Price (₹)
              </th>
              <th scope="col" className="hidden px-2 py-2.5 font-semibold sm:table-cell">
                Per kg
              </th>
              <th scope="col" className="w-12 px-2 py-2.5">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {slabs.map((s, i) => {
              const bad = !(s.uptoKg > 0) || (i > 0 && !(s.uptoKg > (slabs[i - 1]?.uptoKg ?? 0)));
              return (
                <tr key={i} className={cn(i === matchIdx && 'bg-teal-50')}>
                  <td className="px-3 py-1.5 text-sm text-ink-mute tabular-nums">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    <CellNumber
                      label={`Row ${i + 1} up to kg`}
                      value={s.uptoKg}
                      step={0.1}
                      invalid={bad}
                      onChange={(v) =>
                        setSlabs(slabs.map((x, j) => (j === i ? { ...x, uptoKg: v ?? 0 } : x)))
                      }
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <CellNumber
                      label={`Row ${i + 1} price`}
                      value={s.priceINR}
                      step={1}
                      prefix="₹"
                      invalid={s.priceINR < 0}
                      onChange={(v) =>
                        setSlabs(slabs.map((x, j) => (j === i ? { ...x, priceINR: v ?? 0 } : x)))
                      }
                    />
                  </td>
                  <td className="hidden px-2 py-1.5 text-sm text-ink-mute tabular-nums sm:table-cell">
                    {s.uptoKg > 0 ? money(s.priceINR / s.uptoKg) : '-'}
                  </td>
                  <td className="px-1 py-1.5">
                    <IconButton
                      label={`Remove row ${i + 1}`}
                      tone="danger"
                      disabled={slabs.length <= 1}
                      onClick={() => setSlabs(slabs.filter((_, j) => j !== i))}
                    >
                      {Icons.trash}
                    </IconButton>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-ink-mute">
        {slabs.length} rows · {slabs[0]?.uptoKg ?? 0}–{slabs.at(-1)?.uptoKg ?? 0} kg
      </p>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            const last = [...slabs].sort(byWeight).at(-1);
            setSlabs([
              ...slabs,
              {
                uptoKg: Math.round(((last?.uptoKg ?? 0) + 0.5) * 1000) / 1000,
                priceINR: last?.priceINR ?? 0,
              },
            ]);
          }}
        >
          + Add one row
        </Button>
      </div>
      <BulkAdd last={[...slabs].sort(byWeight).at(-1)} onAdd={merge} />
      <NumberField
        label="Each extra kg above the last row"
        help="Charged per started kg above the heaviest row."
        value={rate.perKgAboveINR}
        onChange={(v) => onChange({ ...rate, perKgAboveINR: v ?? 0 })}
        min={0}
        prefix="₹"
      />
    </div>
  );
}

function Pill({
  active,
  onClick,
  children,
  warn = false,
  muted = false,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  warn?: boolean;
  muted?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[15px] font-medium transition-colors',
        active
          ? 'border-navy bg-navy text-white'
          : 'border-line bg-white text-ink-soft hover:border-navy hover:text-navy',
        muted && !active && 'text-ink-mute',
      )}
    >
      {children}
      {warn && <span className="h-2 w-2 rounded-full bg-red-500" aria-label="has problems" />}
    </button>
  );
}

/** Zones & prices: pick a zone, then a service; only that one price table is shown. */
function ZonePrices({
  rates,
  zones,
  countriesByZone,
  errorZones,
  onChange,
  onRemoveZone,
  onAddZone,
}: {
  rates: ServiceRate[];
  zones: string[];
  countriesByZone: Record<string, string[]>;
  errorZones: Set<string>;
  onChange: (r: ServiceRate[]) => void;
  onRemoveZone: (z: string) => void;
  onAddZone: (z: string) => void;
}) {
  const [zone, setZone] = useState(zones[0] ?? '');
  const [svc, setSvc] = useState<ServiceRate['service']>(SERVICE_CODES[0]);
  const [newZone, setNewZone] = useState('');
  const current = zones.includes(zone) ? zone : (zones[0] ?? '');
  const idx = rates.findIndex((r) => r.zone === current && r.service === svc);
  const rate = idx >= 0 ? (rates[idx] ?? null) : null;
  const countries = countriesByZone[current] ?? [];
  const update = (next: ServiceRate | null) => {
    if (next === null) onChange(rates.filter((_, i) => i !== idx));
    else if (idx >= 0) onChange(rates.map((r, i) => (i === idx ? next : r)));
    else onChange([...rates, next]);
  };
  const copySources = rates
    .filter((r) => !(r.zone === current && r.service === svc))
    .map((r) => ({
      key: `${r.zone}|${r.service}`,
      label: `Zone ${r.zone} · ${SERVICE_LABEL[r.service] ?? r.service} (${r.slabs?.length ?? 0} rows)`,
    }));

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-mute">1 · Zone</p>
        <div className="flex flex-wrap gap-2">
          {zones.map((z) => (
            <Pill key={z} active={z === current} warn={errorZones.has(z)} onClick={() => setZone(z)}>
              {z}
              <span className={cn('text-sm', z === current ? 'text-white/70' : 'text-ink-mute')}>
                {countriesByZone[z]?.length ?? 0} countries
              </span>
            </Pill>
          ))}
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newZone || zones.includes(newZone)) return;
              onAddZone(newZone);
              setZone(newZone);
              setSvc('standard');
              setNewZone('');
            }}
          >
            <input
              aria-label="New zone name"
              placeholder="New zone, e.g. Z4"
              value={newZone}
              onChange={(e) =>
                setNewZone(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9_-]/g, '')
                    .slice(0, 20),
                )
              }
              className="h-10 w-40 rounded-full border border-dashed border-line bg-white px-4 text-[15px] focus:border-teal focus:outline-none"
            />
            <Button type="submit" variant="secondary" disabled={!newZone || zones.includes(newZone)}>
              + Add
            </Button>
          </form>
        </div>
      </div>

      {current ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-surface px-4 py-3">
            <p className="min-w-0 text-sm text-ink-soft">
              <b className="text-navy">Zone {current}</b> ·{' '}
              {countries.length
                ? `${countries.length} countries: ${countries.slice(0, 12).join(', ')}${countries.length > 12 ? '…' : ''}`
                : 'No countries use this zone yet (set them in “Shipping Countries”).'}
            </p>
            <Button variant="ghost" className="text-red-700" onClick={() => onRemoveZone(current)}>
              Remove zone
            </Button>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-mute">2 · Service</p>
            <div className="flex flex-wrap gap-2">
              {SERVICE_CODES.map((s) => {
                const r = rates.find((x) => x.zone === current && x.service === s);
                return (
                  <Pill key={s} active={s === svc} muted={!r} onClick={() => setSvc(s)}>
                    {SERVICE_LABEL[s] ?? s}
                    <span className={cn('text-sm', s === svc ? 'text-white/70' : 'text-ink-mute')}>
                      {r ? `${r.slabs?.length ?? 0} rows` : 'off'}
                    </span>
                  </Pill>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-line p-4">
            <Toggle
              label={`${SERVICE_LABEL[svc] ?? svc} to zone ${current}`}
              help={
                rate
                  ? 'Offered. Prices are below; turn off if this service is not offered to this zone.'
                  : 'Not offered. Turn on to add prices.'
              }
              checked={Boolean(rate)}
              onChange={(on) =>
                update(
                  on
                    ? { zone: current, service: svc, slabs: [{ uptoKg: 0.5, priceINR: 0 }], perKgAboveINR: 0 }
                    : null,
                )
              }
            />
            {rate && (
              <SlabTable
                key={`${current}|${svc}`}
                rate={rate}
                onChange={update}
                copySources={copySources}
                onCopy={(key) => {
                  const [z, s] = key.split('|');
                  const src = rates.find((r) => r.zone === z && r.service === s);
                  if (src)
                    update({
                      ...rate,
                      slabs: (src.slabs ?? []).map((x) => ({ ...x })),
                      perKgAboveINR: src.perKgAboveINR,
                    });
                }}
              />
            )}
          </div>
        </>
      ) : (
        <p className="text-[15px] text-ink-mute">No zones yet. Type a zone name above and press “+ Add”.</p>
      )}
    </div>
  );
}

function PriceRuleItem({
  rule,
  update,
  countryOptions,
}: {
  rule: PriceRule;
  update: (r: PriceRule) => void;
  countryOptions: { value: string; label: string }[];
}) {
  const t = RULE_TYPE[rule.type];
  return (
    <>
      <TextField
        label="Name shown on the bill"
        help="e.g. “Peak season surcharge” or “Packaging”."
        value={rule.label}
        onChange={(label) => update({ ...rule, label, key: ruleKey(label) })}
        path="label"
        max={80}
        required
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="How it is charged"
          help={t.help}
          value={rule.type}
          onChange={(v) => update({ ...rule, type: v as PriceRule['type'] })}
          options={PRICE_RULE_TYPES.map((k) => ({ value: k, label: RULE_TYPE[k].label }))}
          path="type"
        />
        <NumberField
          label={rule.type.startsWith('pct') ? 'Percentage' : 'Amount'}
          help="Use a minus number for a discount."
          value={rule.value}
          onChange={(v) => update({ ...rule, value: v ?? 0 })}
          path="value"
          prefix={t.unit.startsWith('₹') ? '₹' : undefined}
          suffix={t.unit === '%' ? '%' : t.unit === '₹/kg' ? 'per kg' : undefined}
        />
      </div>
      <MultiSelect
        label="Only for these countries"
        help="Leave empty to apply to every country."
        value={rule.countries}
        onChange={(countries) => update({ ...rule, countries })}
        options={countryOptions}
        path="countries"
      />
      <MultiSelect
        label="Only for these services"
        help="Leave empty to apply to every service."
        value={rule.services}
        onChange={(s) => update({ ...rule, services: s as PriceRule['services'] })}
        options={SERVICE_CODES.map((c) => ({ value: c, label: SERVICE_LABEL[c] ?? c }))}
        path="services"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField
          label="From weight (optional)"
          help="Only parcels at least this heavy."
          value={rule.minChargeableKg}
          onChange={(v) => update({ ...rule, minChargeableKg: v })}
          optional
          min={0}
          suffix="kg"
          path="minChargeableKg"
        />
        <NumberField
          label="Up to weight (optional)"
          help="Only parcels up to this weight."
          value={rule.maxChargeableKg}
          onChange={(v) => update({ ...rule, maxChargeableKg: v })}
          optional
          min={0}
          suffix="kg"
          path="maxChargeableKg"
        />
      </div>
      <Toggle
        label="Charge is on"
        help="Turn off to pause it without deleting."
        checked={rule.active}
        onChange={(active) => update({ ...rule, active })}
      />
    </>
  );
}

function FxCard({ data, onSaved }: { data: RatesData; onSaved: () => void }) {
  const toast = useToast();
  const [fx, setFx] = useState(data.fxSettings ?? { markupPct: 0, manualRate: 0, lockMinutes: 30 });
  const [saving, setSaving] = useState(false);
  const [fxErrors, setFxErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (data.fxSettings) setFx(data.fxSettings);
  }, [data.fxSettings]);
  async function save() {
    if (saving) return;
    // Same limits the API enforces, shown next to the box instead of as a generic error.
    const found: Record<string, string> = {};
    if (!(fx.markupPct >= 0 && fx.markupPct <= 20)) found.markupPct = 'Between 0 and 20%';
    if (!(fx.manualRate >= 0 && fx.manualRate <= 1000))
      found.manualRate = 'Between ₹0 and ₹1000 (0 = live rate)';
    if (!(Number.isInteger(fx.lockMinutes) && fx.lockMinutes >= 5 && fx.lockMinutes <= 240))
      found.lockMinutes = 'A whole number of minutes between 5 and 240';
    setFxErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error('Please fix the currency fields marked in red.');
      return;
    }
    setSaving(true);
    try {
      await api('/admin/fx', { method: 'PUT', body: fx });
      toast.success('Currency settings saved');
      onSaved();
    } catch (err) {
      console.error('[admin] save fx failed', err);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  return (
    <FormSection title="Dollar exchange rate" description="Used to show prices in US dollars.">
      <p className="text-2xl font-bold text-navy">1 USD = ₹{(data.fx?.inrPerUsd ?? 0).toFixed(2)}</p>
      <p className="text-sm text-ink-mute">
        Source: {data.fx?.source ?? '-'} · {formatDate(data.fx?.updatedAt, true)}
      </p>
      <NumberField
        label="Exchange margin"
        help="Added on top of the live rate."
        value={fx.markupPct}
        onChange={(v) => setFx({ ...fx, markupPct: v ?? 0 })}
        suffix="%"
        min={0}
        max={20}
        error={fxErrors.markupPct}
      />
      <NumberField
        label="Fixed rate (optional)"
        help="0 = use the live rate."
        value={fx.manualRate}
        onChange={(v) => setFx({ ...fx, manualRate: v ?? 0 })}
        prefix="₹"
        min={0}
        error={fxErrors.manualRate}
      />
      <NumberField
        label="Keep the rate at checkout for"
        help="Minutes the price stays fixed while the customer pays."
        value={fx.lockMinutes}
        onChange={(v) => setFx({ ...fx, lockMinutes: v ?? 0 })}
        suffix="min"
        step={1}
        min={5}
        max={240}
        error={fxErrors.lockMinutes}
      />
      <Button variant="secondary" onClick={() => void save()} loading={saving}>
        Save currency settings
      </Button>
    </FormSection>
  );
}

export default function RatesPage() {
  const { can } = useStaff();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<RatesData>('/admin/rates');
  const countryOptions = useDestinationOptions();
  const [cfg, setCfg] = useState<RateCardConfig | null>(null);
  const [snapshot, setSnapshot] = useState('');
  const [name, setName] = useState('');
  const [tab, setTab] = useState<RatesTab>('prices');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    if (!data?.config) return;
    const c: RateCardConfig = {
      ...data.config,
      priceRules: data.config.priceRules ?? [],
      remoteArea: data.config.remoteArea ?? [],
      dutyEstimates: data.config.dutyEstimates ?? [],
      services: data.config.services ?? [],
      rates: data.config.rates ?? [],
    };
    setCfg(c);
    setSnapshot(JSON.stringify(c));
    setName(`Rate card ${new Date().toLocaleDateString('en-IN')}`);
  }, [data]);

  const dirty = useMemo(() => cfg !== null && JSON.stringify(cfg) !== snapshot, [cfg, snapshot]);
  useUnsavedChanges(dirty);

  const zones = useMemo(() => [...new Set((cfg?.rates ?? []).map((r) => r.zone))].sort(), [cfg?.rates]);
  const countriesByZone = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const [code, z] of Object.entries(cfg?.countryZones ?? {})) (m[z] ??= []).push(code);
    return m;
  }, [cfg?.countryZones]);

  if (!can('rates')) return <Denied />;
  if (loading && !data) return <LoadingState label="Loading rate card…" />;
  if (error || !data)
    return <ErrorState message={error ?? 'Could not load the rate card'} onRetry={reload} />;
  if (!cfg) return <LoadingState />;

  const set = (patch: Partial<RateCardConfig>) => setCfg((c) => (c ? { ...c, ...patch } : c));
  const num = (
    key: keyof RateCardConfig,
    label: string,
    help: string,
    unit?: { prefix?: string; suffix?: string; step?: number },
  ) => (
    <NumberField
      label={label}
      help={help}
      value={cfg[key] as number}
      onChange={(v) => set({ [key]: v ?? 0 } as Partial<RateCardConfig>)}
      min={0}
      path={key}
      prefix={unit?.prefix}
      suffix={unit?.suffix}
      step={unit?.step}
    />
  );

  async function publish() {
    if (!cfg || saving) return;
    const errs: Record<string, string> = {};
    // Mirrors the API's rate card validation so problems show next to the right box.
    if (name.trim().length < 2) errs.name = 'Please give this version a name (at least 2 characters)';
    const positive: [keyof RateCardConfig, string][] = [
      ['volumetricDivisor', 'Must be more than 0'],
      ['roundingStepKg', 'Must be more than 0'],
      ['maxWeightKg', 'Must be more than 0'],
      ['maxLengthCm', 'Must be more than 0'],
    ];
    for (const [k, m] of positive) if (!((cfg[k] as number) > 0)) errs[k] = m;
    const capped: [keyof RateCardConfig, number][] = [
      ['fuelPct', 100],
      ['gstPct', 100],
      ['insurancePct', 100],
      ['markupPct', 500],
      ['fxMarkupPct', 20],
    ];
    for (const [k, max] of capped) if ((cfg[k] as number) > max) errs[k] = `Must be ${max}% or less`;
    if (!(cfg.services ?? []).length) errs._form = 'At least one service is needed.';
    if (!(cfg.rates ?? []).length) errs['rates.0'] = 'Add at least one zone with prices before publishing';
    (cfg.remoteArea ?? []).forEach((r, i) => {
      if (!r.country) errs[`remoteArea.${i}.country`] = 'Please choose a country';
    });
    (cfg.dutyEstimates ?? []).forEach((d, i) => {
      if (!d.country) errs[`dutyEstimates.${i}.country`] = 'Please choose a country';
    });
    (cfg.priceRules ?? []).forEach((r, i) => {
      const p = priceRuleSchema.safeParse(r);
      if (!p.success)
        Object.assign(
          errs,
          zodIssuesToErrors(p.error.issues.map((x) => ({ ...x, path: ['priceRules', i, ...x.path] }))),
        );
      if (
        r.minChargeableKg !== undefined &&
        r.maxChargeableKg !== undefined &&
        r.minChargeableKg > r.maxChargeableKg
      )
        errs[`priceRules.${i}.maxChargeableKg`] = 'Must be more than the “from” weight';
    });
    const keys = (cfg.priceRules ?? []).map((r) => r.key);
    keys.forEach((k, i) => {
      if (keys.indexOf(k) !== i) errs[`priceRules.${i}.label`] = 'Two extra charges have the same name';
    });
    (cfg.rates ?? []).forEach((r, i) => {
      const slabs = r.slabs ?? [];
      const label = `Zone ${r.zone} ${SERVICE_LABEL[r.service] ?? r.service}`;
      const sorted = slabs.every((s, j) => j === 0 || s.uptoKg > (slabs[j - 1]?.uptoKg ?? 0));
      if (slabs.length === 0) errs[`rates.${i}`] = `${label}: add at least one weight step`;
      else if (slabs.some((s) => !(s.uptoKg > 0)))
        errs[`rates.${i}`] = `${label}: every weight step must be more than 0 kg`;
      else if (slabs.some((s) => s.priceINR < 0) || r.perKgAboveINR < 0)
        errs[`rates.${i}`] = `${label}: prices cannot be below 0`;
      else if (!sorted) errs[`rates.${i}`] = `${label}: weights must go from light to heavy`;
    });
    if (Object.keys(errs).length) {
      setErrors(errs);
      const firstTab = TAB_ORDER.find((t) => Object.keys(errs).some((k) => tabOfError(k) === t));
      if (firstTab) setTab(firstTab);
      toast.error(
        errs._form ??
          Object.values(errs).find((m) => m.startsWith('Zone') || m.startsWith('Add at least')) ??
          'Please fix the fields marked in red.',
      );
      return;
    }
    const ok = await confirm({
      title: 'Publish new prices?',
      message: 'Customers see the new prices straight away. The old version is kept and can be restored.',
      confirmLabel: 'Publish',
      tone: 'primary',
    });
    if (!ok) return;
    setSaving(true);
    setErrors({});
    try {
      const config = {
        ...cfg,
        rates: (cfg.rates ?? []).map((r) => ({
          ...r,
          slabs: [...(r.slabs ?? [])].sort((a, b) => a.uptoKg - b.uptoKg),
        })),
      };
      await api('/admin/rates', {
        method: 'PUT',
        body: { name: name.trim() || 'Rate card', config: config as unknown as Record<string, unknown> },
      });
      setSnapshot(JSON.stringify(cfg));
      toast.success('New rate card published. Prices update on the website within a minute.');
      reload();
    } catch (err) {
      console.error('[admin] publish rate card failed', err);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function activate(id: string) {
    if (activating) return;
    const ok = await confirm(
      dirty
        ? {
            title: 'Discard your changes?',
            message: 'Restoring an old version throws away the unsaved changes on this page.',
            confirmLabel: 'Restore old version',
          }
        : {
            title: 'Restore this version?',
            message: 'Customers see these prices straight away.',
            confirmLabel: 'Restore',
            tone: 'primary',
          },
    );
    if (!ok) return;
    setActivating(true);
    try {
      await api(`/admin/rates/${id}/activate`, { method: 'POST' });
      toast.success('Old version restored');
      reload();
    } catch (err) {
      console.error('[admin] activate rate card failed', { id }, err);
      toast.error(errorMessage(err));
    } finally {
      setActivating(false);
    }
  }

  const rateErrors = Object.entries(errors).filter(([k]) => /^rates\.\d+$/.test(k));
  const errorZones = new Set(
    rateErrors.map(([k]) => cfg.rates[Number(k.split('.')[1])]?.zone).filter((z): z is string => Boolean(z)),
  );
  const tabErrors: Partial<Record<RatesTab, number>> = {};
  for (const k of Object.keys(errors)) {
    const t = tabOfError(k);
    if (t) tabErrors[t] = (tabErrors[t] ?? 0) + 1;
  }

  return (
    <FieldErrors errors={errors}>
      <PageHeader
        title="Rate cards & currency"
        subtitle="Change prices without a developer. Every publish keeps the old version so you can go back."
        actions={
          <a
            href={previewUrl('/rates')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-navy hover:bg-surface"
          >
            Preview on website
          </a>
        }
      />
      <FormSection
        title="Version name"
        description="Saved with every publish so you can find and restore this version later (see the “Versions” tab)."
      >
        <TextField
          label="Name"
          help="e.g. “Diwali 2026 prices”."
          value={name}
          onChange={setName}
          max={80}
          path="name"
          required
        />
      </FormSection>
      <div className="mt-6">
        <Tabs<RatesTab>
          label="Rate card sections"
          value={tab}
          onChange={setTab}
          tabs={TAB_ORDER.map((t) => [
            t,
            tabErrors[t] ? `${TAB_LABEL[t]} (${tabErrors[t]} to fix)` : TAB_LABEL[t],
          ])}
        />
      </div>
      {/* All panels stay mounted so nothing typed is lost when switching tabs. */}
      <div hidden={tab !== 'prices'} className="max-w-4xl space-y-6">
        <Group
          title="Zones & prices"
          description="Pick a zone, then a service, to see and edit its prices. Which country is in which zone is set in “Shipping Countries”."
        >
          {rateErrors.map(([k, m]) => (
            <p key={k} role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {m}
            </p>
          ))}
          <ZonePrices
            rates={cfg.rates}
            zones={zones}
            countriesByZone={countriesByZone}
            errorZones={errorZones}
            onChange={(rates) => set({ rates })}
            onAddZone={(z) =>
              set({
                rates: [
                  ...cfg.rates,
                  { zone: z, service: 'standard', slabs: [{ uptoKg: 0.5, priceINR: 0 }], perKgAboveINR: 0 },
                ],
              })
            }
            onRemoveZone={async (z) => {
              const n = countriesByZone[z]?.length ?? 0;
              const ok = await confirm({
                title: `Remove zone ${z}?`,
                message: n
                  ? `${n} countries use this zone. They will show “contact us for a quote” until you give them another zone.`
                  : 'All its prices are removed when you publish.',
                confirmLabel: 'Remove zone',
              });
              if (ok) set({ rates: cfg.rates.filter((r) => r.zone !== z) });
            }}
          />
        </Group>
      </div>
      <div hidden={tab !== 'weight'} className="max-w-4xl space-y-6">
        <Group title="Weight" description="How the chargeable weight of a parcel is worked out.">
          <div className="grid gap-4 sm:grid-cols-2">
            {num(
              'volumetricDivisor',
              'Volume divisor',
              'Length × width × height (cm) ÷ this number = volume weight. Couriers use 5000.',
              { step: 1 },
            )}
            {num('roundingStepKg', 'Round weight up to', 'e.g. 0.5 rounds 1.2 kg up to 1.5 kg.', {
              suffix: 'kg',
              step: 0.1,
            })}
            {num('minChargeableKg', 'Minimum weight charged', 'Light parcels are charged at least this.', {
              suffix: 'kg',
              step: 0.1,
            })}
            {num('maxWeightKg', 'Heaviest parcel allowed', 'Heavier parcels are asked to contact you.', {
              suffix: 'kg',
            })}
            {num('maxLengthCm', 'Longest side allowed', 'Longer parcels are asked to contact you.', {
              suffix: 'cm',
            })}
          </div>
        </Group>

        <Group title="Services" description="The delivery options customers can choose.">
          {(cfg.services ?? []).map((s, i) => (
            <div
              key={s.code}
              className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
            >
              <TextField
                label={`${SERVICE_LABEL[s.code] ?? s.code} – name shown`}
                value={s.name}
                onChange={(v) =>
                  set({ services: cfg.services.map((x, j) => (j === i ? { ...x, name: v } : x)) })
                }
                help="e.g. “Express (DHL)”."
              />
              <TextField
                label="Delivery time"
                value={s.etaDays}
                onChange={(v) =>
                  set({ services: cfg.services.map((x, j) => (j === i ? { ...x, etaDays: v } : x)) })
                }
                help="e.g. “3–5 working days”."
              />
              <Toggle
                label="Offered"
                checked={s.active}
                onChange={(v) =>
                  set({ services: cfg.services.map((x, j) => (j === i ? { ...x, active: v } : x)) })
                }
              />
            </div>
          ))}
        </Group>
      </div>
      <div hidden={tab !== 'fees'} className="max-w-4xl space-y-6">
        <Group title="Fees" description="Extra charges that apply to every parcel when relevant.">
          <div className="grid gap-4 sm:grid-cols-2">
            {num('fuelPct', 'Fuel surcharge', 'Percent of the shipping price, set by the courier.', {
              suffix: '%',
            })}
            {num('handlingFeeINR', 'Handling fee', 'Per shipment.', { prefix: '₹' })}
            {num(
              'consolidationFeePerParcelINR',
              'Combining parcels',
              'For each extra parcel packed into one box.',
              { prefix: '₹' },
            )}
            {num('repackFeeINR', 'Repacking', 'When the customer asks us to repack.', { prefix: '₹' })}
            {num('photoFeeINR', 'Extra photo', 'For each extra photo of the items.', { prefix: '₹' })}
            {num('storageFreeDays', 'Free storage', 'Days a parcel can wait for free.', {
              suffix: 'days',
              step: 1,
            })}
            {num('storageFeePerDayINR', 'Storage after free days', 'Per day.', { prefix: '₹' })}
            {num('insurancePct', 'Insurance', 'Percent of the declared value.', { suffix: '%' })}
            {num('insuranceMinINR', 'Minimum insurance', 'Smallest insurance charge.', { prefix: '₹' })}
          </div>
          <fieldset className="grid min-w-0 gap-3 rounded-xl border border-line p-3 sm:grid-cols-3">
            <legend className="px-1 text-[15px] font-semibold text-navy">Oversize fee</legend>
            <NumberField
              label="Longer than"
              help="Longest side."
              value={cfg.oversize?.lengthCm}
              onChange={(v) => set({ oversize: { ...cfg.oversize, lengthCm: v ?? 0 } })}
              suffix="cm"
            />
            <NumberField
              label="Or heavier than"
              value={cfg.oversize?.weightKg}
              onChange={(v) => set({ oversize: { ...cfg.oversize, weightKg: v ?? 0 } })}
              suffix="kg"
              help="Actual weight."
            />
            <NumberField
              label="Fee"
              value={cfg.oversize?.feeINR}
              onChange={(v) => set({ oversize: { ...cfg.oversize, feeINR: v ?? 0 } })}
              prefix="₹"
              help="Added once."
            />
          </fieldset>
          <RepeatableList
            label="Remote area fees"
            help="Extra fee for remote postcodes in a country (e.g. Scottish Highlands)."
            path="remoteArea"
            items={cfg.remoteArea ?? []}
            addLabel="Add remote area"
            itemTitle={(r) => `${r.country || '?'} – ₹${r.feeINR}`}
            newItem={() => ({ country: '', postalPrefixes: [], feeINR: 0 })}
            onChange={(remoteArea) => set({ remoteArea })}
            renderItem={(r, upd) => (
              <>
                <SelectField
                  label="Country"
                  value={r.country}
                  onChange={(country) => upd({ ...r, country })}
                  options={countryOptions}
                  placeholder="Choose a country…"
                  path="country"
                  required
                />
                <TagInput
                  label="Postcodes starting with"
                  help="Type the start of the postcode and press Enter, e.g. IV, HS, KW."
                  value={r.postalPrefixes ?? []}
                  onChange={(postalPrefixes) =>
                    upd({ ...r, postalPrefixes: postalPrefixes.map((p) => p.toUpperCase()) })
                  }
                />
                <NumberField
                  label="Fee"
                  value={r.feeINR}
                  onChange={(v) => upd({ ...r, feeINR: v ?? 0 })}
                  prefix="₹"
                />
              </>
            )}
          />
        </Group>

        <Group title="Tax & markup" description="Applied at the end, after all charges.">
          <div className="grid gap-4 sm:grid-cols-3">
            {num('markupPct', 'Your markup', 'Your margin on top of costs.', { suffix: '%' })}
            {num('gstPct', 'GST', 'Usually 18%.', { suffix: '%' })}
            {num('fxMarkupPct', 'Dollar price margin', 'Extra % when showing prices in USD.', {
              suffix: '%',
            })}
          </div>
        </Group>
      </div>
      <div hidden={tab !== 'extras'} className="max-w-4xl space-y-6">
        <Group
          title="Customs duty estimates"
          description="Rough duty the customer may pay on arrival. Shown as a guide only, not charged."
        >
          <RepeatableList
            label="Duty estimates"
            path="dutyEstimates"
            items={cfg.dutyEstimates ?? []}
            addLabel="Add estimate"
            itemTitle={(d) => `${d.country || '?'} · ${d.category || 'all'} · ${d.pct}%`}
            newItem={() => ({ country: '', category: 'general', pct: 0 })}
            onChange={(dutyEstimates) => set({ dutyEstimates })}
            renderItem={(d, upd) => (
              <div className="grid gap-3 sm:grid-cols-3">
                <SelectField
                  label="Country"
                  value={d.country}
                  onChange={(country) => upd({ ...d, country })}
                  options={countryOptions}
                  placeholder="Choose…"
                  path="country"
                  required
                />
                <TextField
                  label="Item type"
                  help="e.g. clothes, food, general."
                  value={d.category}
                  onChange={(category) => upd({ ...d, category })}
                />
                <NumberField
                  label="Duty"
                  value={d.pct}
                  onChange={(v) => upd({ ...d, pct: v ?? 0 })}
                  suffix="%"
                />
              </div>
            )}
          />
        </Group>

        <section
          id="price-rules"
          className={cn('rounded-2xl border-2 border-orange-100 bg-white p-4 shadow-card sm:p-6')}
        >
          <h2 className="text-lg font-semibold text-navy">Extra charges (price rules)</h2>
          <p className="mb-4 mt-0.5 text-[15px] text-ink-mute">
            Add your own lines to the bill, e.g. a peak-season surcharge for the USA or a discount for heavy
            parcels. They are added after the fees above and before markup and GST.
          </p>
          <RepeatableList
            label="Extra charges"
            path="priceRules"
            items={cfg.priceRules ?? []}
            max={50}
            addLabel="Add extra charge"
            itemTitle={(r) => `${r.label}${r.active ? '' : ' (off)'}`}
            newItem={(): PriceRule => ({
              key: `extra_charge_${(cfg.priceRules?.length ?? 0) + 1}`,
              label: `Extra charge ${(cfg.priceRules?.length ?? 0) + 1}`,
              type: 'fixed',
              value: 0,
              countries: [],
              services: [],
              active: true,
            })}
            onChange={(priceRules) => set({ priceRules })}
            renderItem={(r, upd) => <PriceRuleItem rule={r} update={upd} countryOptions={countryOptions} />}
          />
        </section>
      </div>
      <div hidden={tab !== 'currency'} className="max-w-4xl space-y-6">
        <FxCard data={data} onSaved={reload} />
      </div>
      <div hidden={tab !== 'versions'} className="max-w-4xl space-y-6">
        <FormSection title="Versions" description="Every published rate card. Restore an old one if needed.">
          <ul className="space-y-1 text-[15px]">
            {(data.history ?? []).map((h) => (
              <li key={h._id} className="flex min-h-11 items-center justify-between gap-2">
                <span className="min-w-0 truncate">
                  {h.name}
                  <span className="block text-sm text-ink-mute">{formatDate(h.updatedAt, true)}</span>
                </span>
                {h.active ? (
                  <span className="text-sm font-semibold text-teal">Live</span>
                ) : (
                  <button
                    type="button"
                    disabled={activating}
                    className="h-11 px-2 text-sm font-semibold text-navy underline disabled:opacity-50"
                    onClick={() => void activate(h._id)}
                  >
                    Restore
                  </button>
                )}
              </li>
            ))}
          </ul>
        </FormSection>
      </div>
      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={() => void publish()}
        onReset={() => {
          setCfg(JSON.parse(snapshot) as RateCardConfig);
          setErrors({});
        }}
        saveLabel="Publish new rate card"
      />
    </FieldErrors>
  );
}
