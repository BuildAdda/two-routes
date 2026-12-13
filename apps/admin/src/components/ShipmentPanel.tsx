'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { SHIPMENT_TRANSITIONS, packSchema, type ShipmentStatus } from '@tworoutes/shared';
import { Alert, Button, Input, Loading, StatusBadge, formatDate, inr } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { useApi } from '@/lib/useApi';
import { useBusy } from '@/lib/useBusy';
import { FIX_FIELDS_MSG, validateWith } from '@/lib/validate';

const HIDDEN_NEXT = ['paid', 'awaiting_payment', 'draft', 'ready', 'packing'];

interface ShipmentDetail {
  _id: string;
  code: string;
  status: ShipmentStatus;
  service: string;
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  chargeableKg?: number;
  carrier?: string;
  trackingNumber?: string;
  user?: { name: string; email: string; phone: string; suiteId: string };
  address?: Record<string, string>;
  parcels?: { _id: string; trackingNumber: string; description: string; weightKg?: number; shelf?: string; photos?: string[] }[];
  price?: { totalINR: number; paidINR?: number; balanceDueINR?: number; finalised?: boolean; lines?: { key: string; label: string; amountINR: number }[] };
  customs?: { purpose?: string; declaredValueINR?: number; items?: { description: string; category: string; quantity: number; valueINR: number }[]; flagged?: { name: string; level: string }[] };
  events?: { status: string; note?: string; at: string }[];
}

/** Shipment detail used by Packing and Shipments: pack, ship (AWB), update tracking. */
export function ShipmentPanel({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { data: s, loading, error, reload } = useApi<ShipmentDetail>(`/admin/shipments/${id}`);
  const { busy, run: guard } = useBusy();
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const events = useMemo(() => (Array.isArray(s?.events) ? [...s.events].reverse() : []), [s]);
  const parcels = s?.parcels ?? [];

  async function run(path: string, body?: Record<string, unknown>) {
    if (busy) return;
    setMsg(null);
    setErrors({});
    try {
      await guard(() => api(`/admin/shipments/${id}/${path}`, { body: body ?? {} }));
      setMsg({ tone: 'success', text: 'Saved' });
      reload();
      onChanged();
    } catch (err) {
      console.error('[admin] shipment action failed', { id, path }, err);
      setMsg({ tone: 'error', text: errorMessage(err) });
    }
  }

  const num = (v: FormDataEntryValue | null) => {
    const t = String(v ?? '').trim();
    return t === '' ? Number.NaN : Number(t);
  };
  const text = (v: FormDataEntryValue | null) => String(v ?? '').trim() || undefined;
  const fail = (found: Record<string, string>) => {
    setErrors(found);
    setMsg({ tone: 'error', text: FIX_FIELDS_MSG });
  };

  function onPack(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = { weightKg: num(fd.get('weightKg')), lengthCm: num(fd.get('lengthCm')), widthCm: num(fd.get('widthCm')), heightCm: num(fd.get('heightCm')) };
    const found = validateWith(packSchema, body);
    if (found) return fail(found);
    void run('pack', body);
  }

  function onStatus(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = { status: String(fd.get('status') ?? ''), carrier: text(fd.get('carrier')), trackingNumber: text(fd.get('trackingNumber')), note: text(fd.get('note')) };
    const found: Record<string, string> = {};
    if (!body.status) found.status = 'Please choose a status';
    if (s?.status === 'ready') {
      if (!body.carrier) found.carrier = 'Please enter the courier';
      if (!body.trackingNumber) found.trackingNumber = 'Please enter the AWB number';
    }
    if ((body.carrier?.length ?? 0) > 60) found.carrier = 'Please keep this under 60 characters';
    if ((body.trackingNumber?.length ?? 0) > 60) found.trackingNumber = 'Please keep this under 60 characters';
    if ((body.note?.length ?? 0) > 300) found.note = 'Please keep this under 300 characters';
    if (Object.keys(found).length > 0) return fail(found);
    void run('status', body);
  }

  if (loading && !s) return <Loading />;
  if (error || !s)
    return (
      <div className="space-y-3">
        <Alert tone="error">{error ?? 'Not found'}</Alert>
        <Button variant="secondary" onClick={reload}>
          Try again
        </Button>
      </div>
    );

  const next = (SHIPMENT_TRANSITIONS[s.status] ?? []).filter((st) => !HIDDEN_NEXT.includes(st));

  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-center justify-between">
        <p className="text-lg font-bold text-navy">{s.code}</p>
        <span className="flex items-center gap-3">
          {['ready', 'shipped', 'in_transit', 'out_for_delivery'].includes(s.status) && (
            <a href={`/api/admin/shipments/${s._id}/label`} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-teal underline">
              Print label
            </a>
          )}
          <StatusBadge status={s.status} />
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-surface p-3">
          <p className="text-sm text-ink-mute">Customer</p>
          <p className="font-medium">{s.user?.name ?? '-'} ({s.user?.suiteId ?? '-'})</p>
          <p className="text-ink-soft">{[s.user?.email, s.user?.phone].filter(Boolean).join(' · ') || '-'}</p>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <p className="text-sm text-ink-mute">Ship to</p>
          <p className="text-ink-soft">
            {[s.address?.fullName, [s.address?.line1, s.address?.line2].filter(Boolean).join(' '), s.address?.city, [s.address?.state, s.address?.postalCode].filter(Boolean).join(' '), s.address?.country].filter(Boolean).join(', ') || '-'}
            {s.address?.phone ? ` · ${s.address.phone}` : ''}
          </p>
        </div>
      </div>

      <section>
        <h3 className="mb-2 font-semibold text-navy">Parcels to pick ({parcels.length})</h3>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {parcels.map((p) => (
            <li key={p._id} className="flex items-center justify-between gap-2 p-2.5">
              <span>
                {p.description} <span className="text-sm text-ink-mute">· {p.trackingNumber}</span>
              </span>
              <span className="shrink-0 text-sm">
                {p.weightKg ?? '-'} kg · shelf <b>{p.shelf ?? '-'}</b>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {Array.isArray(s.customs?.items) && s.customs.items.length > 0 && (
        <section>
          <h3 className="mb-2 font-semibold text-navy">Customs ({s.customs.purpose ?? '-'}) · declared {inr(s.customs.declaredValueINR)}</h3>
          <ul className="space-y-1">
            {s.customs.items.map((i, idx) => (
              <li key={`${i.description}-${idx}`}>
                {i.quantity} × {i.description} ({i.category}) — {inr(i.valueINR)}
              </li>
            ))}
          </ul>
          {s.customs.flagged && s.customs.flagged.length > 0 && <p className="mt-1 text-sm text-orange-700">Flagged: {s.customs.flagged.map((f) => f.name).join(', ')}</p>}
        </section>
      )}

      <section className="rounded-xl border border-line p-3">
        <p>
          Total {inr(s.price?.totalINR)} · paid {inr(s.price?.paidINR)} {(s.price?.balanceDueINR ?? 0) > 0 && <b className="text-orange-700">· balance due {inr(s.price?.balanceDueINR)}</b>}
        </p>
        <p className="text-sm text-ink-mute">
          {s.service} · {s.weightKg ?? '-'} kg · {s.lengthCm ?? '-'}×{s.widthCm ?? '-'}×{s.heightCm ?? '-'} cm · chargeable {s.chargeableKg ?? '-'} kg {s.price?.finalised ? '(final)' : '(estimate)'}
        </p>
      </section>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {s.status === 'paid' && (
        <Button block loading={busy} onClick={() => void run('start-packing')}>
          Start packing
        </Button>
      )}

      {s.status === 'packing' && (
        <form onSubmit={onPack} className="space-y-3 rounded-xl border border-line p-3" noValidate>
          <h3 className="font-semibold text-navy">Final packed box</h3>
          <div className="grid grid-cols-4 gap-2">
            <Input name="weightKg" label="Kg" type="number" step="0.01" min={0} defaultValue={s.weightKg} error={errors.weightKg} required />
            <Input name="lengthCm" label="L" type="number" min={0} defaultValue={s.lengthCm} error={errors.lengthCm} required />
            <Input name="widthCm" label="W" type="number" min={0} defaultValue={s.widthCm} error={errors.widthCm} required />
            <Input name="heightCm" label="H" type="number" min={0} defaultValue={s.heightCm} error={errors.heightCm} required />
          </div>
          <p className="text-sm text-ink-mute">Price is recalculated. Extra is charged from wallet (or shown as balance due); savings go back to wallet.</p>
          <Button type="submit" block loading={busy}>
            Save & mark packed
          </Button>
        </form>
      )}

      {next.length > 0 && (
        <form onSubmit={onStatus} className="space-y-3 rounded-xl border border-line p-3" noValidate>
          <h3 className="font-semibold text-navy">Update status</h3>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">New status</span>
            <select name="status" className="h-11 w-full rounded-xl border border-line px-3">
              {next.map((n) => (
                <option key={n} value={n}>
                  {n.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </label>
          {s.status === 'ready' && (
            <div className="grid grid-cols-2 gap-2">
              <Input name="carrier" label="Courier" placeholder="DHL / FedEx / Aramex" defaultValue={s.carrier} maxLength={60} error={errors.carrier} required />
              <Input name="trackingNumber" label="AWB number" defaultValue={s.trackingNumber} maxLength={60} error={errors.trackingNumber} required />
            </div>
          )}
          <Input name="note" label="Note for customer (optional)" maxLength={300} error={errors.note} />
          <Button type="submit" block loading={busy}>
            Update
          </Button>
        </form>
      )}

      <section>
        <h3 className="mb-2 font-semibold text-navy">History</h3>
        <ol className="space-y-1.5">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="text-sm">
              <b className="capitalize">{String(e.status ?? '').replace(/_/g, ' ')}</b> · {formatDate(e.at, true)} {e.note && <span className="text-ink-mute">— {e.note}</span>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
