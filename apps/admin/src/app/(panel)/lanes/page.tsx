'use client';

// Shipping Countries (owner only): which countries parcels ship FROM and TO,
// the price zone of each destination, customer notes and warehouse addresses.

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ISO_COUNTRIES, laneCountrySchema, type LaneCountryInput, type RateCardConfig } from '@tworoutes/shared';
import { Button, PageHeader, cn } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { useStaff } from '@/components/AdminShell';
import { Denied } from '@/components/kit';
import { EmptyState, ErrorState, LoadingState, Modal, useConfirm, useToast } from '@/components/feedback';
import { FieldErrors, NumberField, SelectField, Tabs, TextField, Toggle, zodIssuesToErrors, type Option } from '@/components/form';
import { previewUrl } from '@/lib/site';

type Lane = LaneCountryInput & { id: string };
type Tab = 'from' | 'to';
type Filter = 'all' | 'on' | 'off' | 'nozone';

const NO_ZONE = '';
const PAGE = 60;

function useZones(lanes: Lane[]): Option[] {
  const [rateZones, setRateZones] = useState<string[]>([]);
  const toast = useToast();
  useEffect(() => {
    let alive = true;
    api<{ config: RateCardConfig }>('/admin/rates')
      .then((d) => {
        if (alive) setRateZones([...new Set((d?.config?.rates ?? []).map((r) => r.zone))].sort());
      })
      .catch((err: unknown) => {
        console.error('[admin] could not load zones from the rate card:', errorMessage(err));
        // Zones already used by countries still work; tell the owner the list may be incomplete.
        if (alive) toast.error(`Could not load price zones from the rate card: ${errorMessage(err)}`);
      });
    return () => {
      alive = false;
    };
  }, [toast]);
  return useMemo(() => {
    const all = new Set(rateZones);
    for (const l of lanes) if (l.zone) all.add(l.zone);
    return [{ value: NO_ZONE, label: 'No zone – “contact us”' }, ...[...all].sort().map((z) => ({ value: z, label: `Zone ${z}${rateZones.includes(z) ? '' : ' (not in rate card)'}` }))];
  }, [rateZones, lanes]);
}

// =====================================================================
// Details dialog: note, order, warehouse address, delete
// =====================================================================

type Address = NonNullable<LaneCountryInput['warehouseAddress']>;
const EMPTY_ADDRESS: Address = { line1: '', line2: '', city: '', state: '', postalCode: '', phone: '' };

function DetailsDialog({ lane, zones, onClose, onSaved, onDeleted }: { lane: Lane | null; zones: Option[]; onClose: () => void; onSaved: (l: Lane) => void; onDeleted: (id: string) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [note, setNote] = useState('');
  const [zone, setZone] = useState('');
  const [order, setOrder] = useState(0);
  const [address, setAddress] = useState<Address>(EMPTY_ADDRESS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    if (!lane) return;
    setNote(lane.note ?? '');
    setZone(lane.zone ?? '');
    setOrder(lane.order ?? 0);
    setAddress({ ...EMPTY_ADDRESS, ...(lane.warehouseAddress ?? {}) });
    setErrors({});
  }, [lane]);
  if (!lane) return null;

  const hasAddress = Object.values(address).some((v) => (v ?? '').trim() !== '');
  async function save() {
    if (!lane || saving || removing) return;
    // Send only what changed: fewer surprises and no needless "clear" of empty fields.
    const body: Partial<LaneCountryInput> = {};
    if (note.trim() !== (lane.note ?? '')) body.note = note.trim();
    if (zone !== (lane.zone ?? '')) body.zone = zone;
    if (order !== (lane.order ?? 0)) body.order = order;
    if (lane.isOrigin && hasAddress && JSON.stringify({ ...EMPTY_ADDRESS, ...(lane.warehouseAddress ?? {}) }) !== JSON.stringify(address)) body.warehouseAddress = address;
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    const parsed = laneCountrySchema.partial().safeParse(body);
    if (!parsed.success) {
      setErrors(zodIssuesToErrors(parsed.error.issues));
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      const saved = await api<Lane>(`/admin/lanes/${lane.id}`, { method: 'PUT', body });
      toast.success(`${lane.name} saved`);
      onSaved({ ...lane, ...body, ...(saved ?? {}), id: lane.id });
    } catch (err) {
      console.error('[admin] lane save failed', { code: lane.code }, err);
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  async function remove() {
    if (!lane || saving || removing) return;
    const ok = await confirm({
      title: `Remove ${lane.name}?`,
      message: 'The country is taken out of the list completely. To stop shipping there for now, turn it off instead.',
      confirmLabel: 'Remove country',
    });
    if (!ok) return;
    setRemoving(true);
    try {
      await api(`/admin/lanes/${lane.id}`, { method: 'DELETE' });
      toast.success(`${lane.name} removed`);
      onDeleted(lane.id);
    } catch (err) {
      console.error('[admin] lane delete failed', { code: lane.code }, err);
      toast.error(errorMessage(err));
    } finally {
      setRemoving(false);
    }
  }
  const setA = (k: keyof Address) => (v: string) => setAddress((a) => ({ ...a, [k]: v }));

  return (
    <Modal
      open
      onClose={onClose}
      title={`${lane.name} (${lane.code})`}
      size="lg"
      footer={
        <>
          <Button variant="danger" className="sm:mr-auto" loading={removing} disabled={saving} onClick={() => void remove()}>
            Remove country
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving} disabled={removing}>
            Save
          </Button>
        </>
      }
    >
      <FieldErrors errors={errors}>
        <div className="space-y-4">
          {lane.isDestination && <SelectField label="Price zone" help="Which row of the rate card prices this country. No zone = customers are asked to contact you." value={zone} onChange={setZone} options={zones} path="zone" />}
          <TextField label="Note for customers (optional)" help="Shown on the country page and in the calculator, e.g. a customs tip." value={note} onChange={setNote} multiline rows={3} max={500} counter path="note" />
          <NumberField label="Sort order" help="Lower numbers are listed first. Leave 0 for alphabetical." value={order} onChange={(v) => setOrder(v ?? 0)} min={0} max={9999} step={1} path="order" />
          {lane.isOrigin ? (
            <fieldset className="min-w-0 space-y-3 rounded-xl border border-line p-4">
              <legend className="px-1 text-[15px] font-semibold text-navy">Warehouse address in {lane.name}</legend>
              <p className="text-sm text-ink-mute">Customers send their shopping to this address. It is shown in their account with their Suite ID.</p>
              <TextField label="Address line 1" value={address.line1} onChange={setA('line1')} path="warehouseAddress.line1" required help="Building, street." />
              <TextField label="Address line 2 (optional)" value={address.line2} onChange={setA('line2')} path="warehouseAddress.line2" help="Area, landmark." />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="City" value={address.city} onChange={setA('city')} path="warehouseAddress.city" required />
                <TextField label="State" value={address.state} onChange={setA('state')} path="warehouseAddress.state" required />
                <TextField label="PIN / postal code" value={address.postalCode} onChange={setA('postalCode')} path="warehouseAddress.postalCode" required inputMode="numeric" />
                <TextField label="Warehouse phone" value={address.phone} onChange={setA('phone')} path="warehouseAddress.phone" required type="tel" />
              </div>
            </fieldset>
          ) : (
            <p className="rounded-xl bg-surface px-4 py-3 text-sm text-ink-mute">Turn on “Ship from” for this country to add a warehouse address.</p>
          )}
        </div>
      </FieldErrors>
    </Modal>
  );
}

// =====================================================================
// Add country dialog
// =====================================================================

function AddDialog({ open, existing, zones, defaultRole, onClose, onAdded }: { open: boolean; existing: Set<string>; zones: Option[]; defaultRole: Tab; onClose: () => void; onAdded: (l: Lane) => void }) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [isDestination, setDest] = useState(true);
  const [isOrigin, setOrigin] = useState(false);
  const [zone, setZone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (open) {
      setCode('');
      setDest(defaultRole === 'to');
      setOrigin(defaultRole === 'from');
      setZone('');
      setError(undefined);
    }
  }, [open, defaultRole]);
  const options = useMemo(() => ISO_COUNTRIES.filter((c) => !existing.has(c.code)).map((c) => ({ value: c.code, label: `${c.name} (${c.code})` })), [existing]);

  async function add() {
    if (saving) return;
    const iso = ISO_COUNTRIES.find((c) => c.code === code);
    if (!iso) {
      setError('Please choose a country');
      return;
    }
    const body: LaneCountryInput = { code: iso.code, name: iso.name, isDestination, isOrigin, zone: zone || undefined, active: true, order: 0 };
    setSaving(true);
    try {
      const saved = await api<Partial<Lane> & { _id?: string }>('/admin/lanes', { body });
      toast.success(`${iso.name} added`);
      onAdded({ ...body, ...saved, id: String(saved?.id ?? saved?._id ?? '') } as Lane);
    } catch (err) {
      console.error('[admin] lane add failed', { code }, err);
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a country"
      description="Countries missing from the list can be added here."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void add()} loading={saving}>
            Add country
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {options.length === 0 ? (
          <p className="text-[15px] text-ink-mute">Every country is already in the list. Use the switches to turn them on or off.</p>
        ) : (
          <SelectField label="Country" help="Every country in the world (ISO list)." value={code} onChange={setCode} options={options} placeholder="Choose a country…" error={error} required />
        )}
        <Toggle label="Ship to this country" help="Customers can send parcels here." checked={isDestination} onChange={setDest} />
        <Toggle label="Ship from this country" help="You have a warehouse here and parcels can start here." checked={isOrigin} onChange={setOrigin} />
        {isDestination && <SelectField label="Price zone" help="Which row of the rate card prices this country." value={zone} onChange={setZone} options={zones} />}
      </div>
    </Modal>
  );
}

// =====================================================================
// Page
// =====================================================================

export default function LanesPage() {
  const { can, user } = useStaff();
  const toast = useToast();
  const [lanes, setLanes] = useState<Lane[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('to');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [details, setDetails] = useState<Lane | null>(null);
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [bulkZone, setBulkZone] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const zones = useZones(lanes);
  const confirm = useConfirm();
  const existingCodes = useMemo(() => new Set(lanes.map((l) => l.code)), [lanes]);
  // Filtering ~250 rows on every key press is cheap, but deferring keeps typing smooth on slow phones.
  const deferredQ = useDeferredValue(q);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api<Lane[] | { items: Lane[] }>('/admin/lanes');
      const list = Array.isArray(rows) ? rows : (rows?.items ?? []);
      setLanes(list.map((l) => ({ ...l, id: String(l.id ?? (l as { _id?: string })._id ?? '') })));
    } catch (err) {
      console.error('[admin] lanes load failed', err);
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    setSelected(new Set());
    setShown(PAGE);
  }, [tab, filter, deferredQ]);

  const { origins, destinations, noZone } = useMemo(() => {
    const o = lanes.filter((l) => l.active !== false && l.isOrigin);
    const d = lanes.filter((l) => l.active !== false && l.isDestination);
    return { origins: o, destinations: d, noZone: d.filter((l) => !l.zone) };
  }, [lanes]);

  const rows = useMemo(() => {
    const term = deferredQ.trim().toLowerCase();
    const key = tab === 'to' ? 'isDestination' : 'isOrigin';
    return lanes
      .filter((l) => !term || (l.name ?? '').toLowerCase().includes(term) || (l.code ?? '').toLowerCase() === term || (l.zone ?? '').toLowerCase() === term)
      .filter((l) => {
        if (tab === 'from' && filter === 'all') return true;
        if (filter === 'on') return l[key] && l.active !== false;
        if (filter === 'off') return !l[key] || l.active === false;
        if (filter === 'nozone') return l.isDestination && !l.zone;
        return true;
      })
      .sort((a, b) => Number(b[key]) - Number(a[key]) || (a.order ?? 0) - (b.order ?? 0) || (a.name ?? '').localeCompare(b.name ?? ''));
  }, [lanes, deferredQ, filter, tab]);

  if (!can('lanes') || user.role !== 'owner') return <Denied />;

  async function patch(lane: Lane, change: Partial<LaneCountryInput>, label: string) {
    if (busy.has(lane.id)) return;
    setLanes((all) => all.map((l) => (l.id === lane.id ? { ...l, ...change } : l)));
    setBusy((b) => new Set(b).add(lane.id));
    try {
      await api(`/admin/lanes/${lane.id}`, { method: 'PUT', body: change });
      toast.success(`${lane.name}: ${label}`);
    } catch (err) {
      console.error('[admin] lane update failed', { code: lane.code, change }, err);
      // Undo only this country (restoring the whole list used to also undo other rows changed meanwhile).
      setLanes((all) => all.map((l) => (l.id === lane.id ? lane : l)));
      toast.error(errorMessage(err));
    } finally {
      setBusy((b) => {
        const n = new Set(b);
        n.delete(lane.id);
        return n;
      });
    }
  }

  async function bulk(set: { isDestination?: boolean; isOrigin?: boolean; active?: boolean; zone?: string }, label: string) {
    if (bulkBusy) return;
    const codes = lanes.filter((l) => selected.has(l.id)).map((l) => l.code);
    if (codes.length === 0) return;
    const turningOff = set.isDestination === false || set.isOrigin === false || set.active === false;
    if (
      turningOff &&
      !(await confirm({
        title: `Turn off ${codes.length} countr${codes.length === 1 ? 'y' : 'ies'}?`,
        message: tab === 'to' ? 'Customers will no longer be able to ship to them.' : 'Parcels will no longer ship from them.',
        confirmLabel: 'Turn off',
      }))
    )
      return;
    setBulkBusy(true);
    try {
      await api('/admin/lanes/bulk', { body: { codes, set } });
      setLanes((all) => all.map((l) => (selected.has(l.id) ? { ...l, ...set, zone: set.zone !== undefined ? set.zone || undefined : l.zone } : l)));
      toast.success(`${codes.length} countr${codes.length === 1 ? 'y' : 'ies'}: ${label}`);
      setSelected(new Set());
    } catch (err) {
      console.error('[admin] lanes bulk update failed', { codes, set }, err);
      toast.error(errorMessage(err));
    } finally {
      setBulkBusy(false);
    }
  }

  const visible = rows.slice(0, shown);
  const allVisibleSelected = visible.length > 0 && visible.every((l) => selected.has(l.id));
  const roleKey = tab === 'to' ? 'isDestination' : 'isOrigin';

  return (
    <>
      <PageHeader
        title="Shipping countries"
        subtitle="Choose where parcels ship from and where they can go. Customers only ever see what you set here."
        actions={
          <a href={previewUrl('/rates')} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-navy hover:bg-surface">
            Preview on website
          </a>
        }
      />

      {loading && lanes.length === 0 ? (
        <LoadingState label="Loading countries…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <section aria-label="Summary" className="mb-5 rounded-2xl bg-navy p-5 text-white shadow-card">
            <p className="text-lg font-semibold leading-relaxed sm:text-xl">
              Parcels ship <span className="text-orange">FROM</span>: {origins.length ? origins.map((o) => o.name).join(', ') : <span className="text-red-200">no country yet</span>}{' '}
              <span aria-hidden="true">→</span> <span className="text-orange">TO</span>: {destinations.length} {destinations.length === 1 ? 'country' : 'countries'}
            </p>
            {noZone.length > 0 && (
              <p className="mt-1 text-[15px] text-navy-100">
                {noZone.length} of them have no price zone, so customers see “contact us for a quote”.{' '}
                <button type="button" className="inline-flex min-h-11 items-center font-semibold text-white underline" onClick={() => (setTab('to'), setFilter('nozone'))}>
                  Show them
                </button>
              </p>
            )}
          </section>

          <Tabs
            label="Ship from or to"
            tabs={[
              ['from', `Ship from (${origins.length})`],
              ['to', `Ship to (${destinations.length})`],
            ]}
            value={tab}
            onChange={(t) => {
              setTab(t);
              setFilter(t === 'from' ? 'on' : 'all');
            }}
          />

          <p className="mb-3 text-[15px] text-ink-soft">
            {tab === 'from'
              ? 'Countries with a warehouse where parcels start. At least one must stay on. Tap “Details” to set the warehouse address.'
              : 'Countries customers can ship to. Pick a price zone for each one; without a zone customers are asked to contact you.'}
          </p>

          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="sm:w-80">
              <span className="sr-only">Search countries</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search country, code or zone" className="h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/15" />
            </label>
            <Button variant="secondary" onClick={() => setAdding(true)}>
              + Add a country
            </Button>
          </div>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter">
            {(
              [
                ['all', 'All countries'],
                ['on', tab === 'to' ? 'Shipping here' : 'Ship from'],
                ['off', 'Turned off'],
                ...(tab === 'to' ? ([['nozone', 'No price zone']] as const) : []),
              ] as [Filter, string][]
            ).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className={cn('h-11 shrink-0 rounded-full border px-4 text-sm font-medium', filter === v ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink-soft')}>
                {label}
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <EmptyState title="No countries match" text="Try a different search or filter." />
          ) : (
            <div className="rounded-2xl border border-line bg-white">
              <div className="hidden grid-cols-[44px_minmax(0,1.4fr)_repeat(3,90px)_minmax(0,1fr)_90px] items-center gap-2 border-b border-line bg-surface px-3 py-2 text-sm font-medium text-ink-mute md:grid">
                <label className="flex h-11 w-11 items-center justify-center">
                  <span className="sr-only">Select all shown</span>
                  <input type="checkbox" className="h-5 w-5" checked={allVisibleSelected} onChange={(e) => setSelected(e.target.checked ? new Set(visible.map((l) => l.id)) : new Set())} />
                </label>
                <span>Country</span>
                <span title="Switch off to hide this country everywhere">On</span>
                <span title="Parcels can start here">Ship from</span>
                <span title="Customers can ship here">Ship to</span>
                <span>Price zone</span>
                <span className="sr-only">Details</span>
              </div>
              <ul className="divide-y divide-line">
                {visible.map((l) => {
                  const isBusy = busy.has(l.id);
                  return (
                    <li key={l.id} className={cn('grid grid-cols-[44px_minmax(0,1fr)] gap-x-2 gap-y-1 px-3 py-2 md:grid-cols-[44px_minmax(0,1.4fr)_repeat(3,90px)_minmax(0,1fr)_90px] md:items-center', l.active === false && 'bg-surface/70')}>
                      <label className="row-span-2 flex h-11 w-11 items-center justify-center md:row-span-1">
                        <span className="sr-only">Select {l.name}</span>
                        <input
                          type="checkbox"
                          className="h-5 w-5"
                          checked={selected.has(l.id)}
                          onChange={(e) =>
                            setSelected((s) => {
                              const n = new Set(s);
                              if (e.target.checked) n.add(l.id);
                              else n.delete(l.id);
                              return n;
                            })
                          }
                        />
                      </label>
                      <div className="min-w-0 py-2">
                        <p className="truncate text-[15px] font-semibold text-navy">
                          {l.name} <span className="font-normal text-ink-mute">{l.code}</span>
                        </p>
                        {l.note && <p className="truncate text-sm text-ink-mute">{l.note}</p>}
                        {tab === 'from' && l.isOrigin && (
                          <p className={cn('truncate text-sm', l.warehouseAddress ? 'text-ink-mute' : 'text-orange-700')}>
                            {l.warehouseAddress ? [l.warehouseAddress.line1, l.warehouseAddress.city].filter(Boolean).join(', ') || 'Address incomplete' : 'No warehouse address yet'}
                          </p>
                        )}
                      </div>
                      <div className="col-start-2 grid grid-cols-3 gap-2 md:contents">
                        <div className="flex flex-col items-start md:block">
                          <span className="text-sm text-ink-mute md:hidden">On</span>
                          <Toggle srOnlyLabel label={`${l.name} switched on`} checked={l.active !== false} disabled={isBusy} onChange={(v) => void patch(l, { active: v }, v ? 'switched on' : 'switched off')} />
                        </div>
                        <div className="flex flex-col items-start md:block">
                          <span className="text-sm text-ink-mute md:hidden">Ship from</span>
                          <Toggle srOnlyLabel label={`Ship from ${l.name}`} checked={Boolean(l.isOrigin)} disabled={isBusy} onChange={(v) => void patch(l, { isOrigin: v }, v ? 'parcels can ship from here' : 'no longer a ship-from country')} />
                        </div>
                        <div className="flex flex-col items-start md:block">
                          <span className="text-sm text-ink-mute md:hidden">Ship to</span>
                          <Toggle srOnlyLabel label={`Ship to ${l.name}`} checked={Boolean(l.isDestination)} disabled={isBusy} onChange={(v) => void patch(l, { isDestination: v }, v ? 'customers can ship here' : 'no longer a destination')} />
                        </div>
                      </div>
                      <div className="col-start-2 flex items-center gap-2 md:contents">
                        <SelectField
                          srOnlyLabel
                          label={`Price zone for ${l.name}`}
                          className="flex-1"
                          value={l.zone ?? ''}
                          disabled={isBusy || !l.isDestination}
                          onChange={(z) => void patch(l, { zone: z }, z ? `zone ${z}` : 'no zone (contact us)')}
                          options={zones}
                        />
                        <button type="button" onClick={() => setDetails(l)} className="h-11 shrink-0 rounded-xl border border-line px-3 text-sm font-semibold text-navy hover:bg-surface">
                          Details
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {rows.length > shown && (
                <div className="border-t border-line p-3 text-center">
                  <Button variant="secondary" onClick={() => setShown((s) => s + 200)}>
                    Show more ({rows.length - shown} more)
                  </Button>
                </div>
              )}
            </div>
          )}

          {selected.size > 0 && (
            <div className="sticky bottom-0 z-20 -mx-3 mt-4 border-t border-line bg-white/95 px-3 py-3 shadow-pop backdrop-blur sm:-mx-5 sm:px-5 lg:-mx-8 lg:px-8" role="region" aria-label="Bulk actions">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                <p className="text-[15px] font-semibold text-navy">
                  {selected.size} selected{' '}
                  <button type="button" className="ml-2 h-11 px-2 text-sm font-medium text-teal underline" onClick={() => setSelected(new Set())}>
                    Clear
                  </button>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button loading={bulkBusy} onClick={() => void bulk({ [roleKey]: true, active: true }, tab === 'to' ? 'customers can ship here' : 'parcels can ship from here')}>
                    Turn on
                  </Button>
                  <Button variant="secondary" loading={bulkBusy} onClick={() => void bulk({ [roleKey]: false }, tab === 'to' ? 'shipping turned off' : 'ship-from turned off')}>
                    Turn off
                  </Button>
                  {tab === 'to' && (
                    <div className="flex items-center gap-2">
                      <SelectField srOnlyLabel label="Zone for selected countries" value={bulkZone} onChange={setBulkZone} options={zones} />
                      <Button variant="secondary" loading={bulkBusy} onClick={() => void bulk({ zone: bulkZone }, bulkZone ? `zone ${bulkZone}` : 'zone cleared')}>
                        Set zone
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              <p className="mt-1 text-sm text-ink-mute">
                {tab === 'to' ? '“Turn on” lets customers ship to the selected countries; “Turn off” stops it.' : '“Turn on” makes the selected countries places parcels can ship from.'}
              </p>
            </div>
          )}
        </>
      )}

      <DetailsDialog
        lane={details}
        zones={zones}
        onClose={() => setDetails(null)}
        onSaved={(l) => {
          setLanes((all) => all.map((x) => (x.id === l.id ? l : x)));
          setDetails(null);
        }}
        onDeleted={(id) => {
          setLanes((all) => all.filter((x) => x.id !== id));
          setDetails(null);
        }}
      />
      <AddDialog
        open={adding}
        existing={existingCodes}
        zones={zones}
        defaultRole={tab}
        onClose={() => setAdding(false)}
        onAdded={(l) => {
          setAdding(false);
          if (l.id) setLanes((all) => [...all, l]);
          else void load();
        }}
      />
    </>
  );
}
