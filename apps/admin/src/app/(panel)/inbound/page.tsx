'use client';

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { receiveParcelSchema } from '@tworoutes/shared';
import { Alert, Button, Card, DataTable, Input, PageHeader, StatusBadge, formatDate } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { Denied, ListState, Toolbar, useList } from '@/components/kit';
import { Tabs } from '@/components/form';
import { useStaff } from '@/components/AdminShell';
import { FIX_FIELDS_MSG, validateWith } from '@/lib/validate';

const MAX_PHOTOS = 10;
type View = 'receive' | 'list';
const num = (v: FormDataEntryValue | null) => {
  const t = String(v ?? '').trim();
  return t === '' ? Number.NaN : Number(t);
};

interface ParcelRow {
  _id: string;
  trackingNumber: string;
  suiteId?: string;
  description: string;
  status: string;
  weightKg?: number;
  shelf?: string;
  receivedAt?: string;
  user?: { name: string; suiteId: string } | null;
}
interface Lookup {
  customer: { name: string; email: string; suiteId: string; status: string } | null;
  expected: { description: string; store?: string; user?: { name: string; suiteId: string } } | null;
}

/** Scan → match Suite ID / pre-alert → weigh & measure → photos → into locker. */
export default function InboundPage() {
  const { can } = useStaff();
  const list = useList<ParcelRow>('/admin/parcels', '');
  const [view, setView] = useState<View>('receive');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formKey, setFormKey] = useState(0);
  // Only the newest lookup may update the panel (a slow earlier reply used to overwrite a newer one).
  const lookupSeq = useRef(0);
  const submitting = useRef(false);

  if (!can('inbound')) return <Denied />;

  async function check(suiteId: string, tracking: string) {
    if (!suiteId && !tracking) return;
    const seq = ++lookupSeq.current;
    try {
      const res = await api<Lookup>(
        `/admin/inbound/lookup?suiteId=${encodeURIComponent(suiteId)}&tracking=${encodeURIComponent(tracking)}`,
      );
      if (seq === lookupSeq.current) setLookup(res ?? null);
    } catch (err) {
      console.error('[admin] inbound lookup failed', { suiteId, tracking }, err);
      if (seq === lookupSeq.current) setMsg({ tone: 'error', text: errorMessage(err) });
    }
  }

  async function uploadPhotos(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      setMsg({ tone: 'warning', text: `You can add up to ${MAX_PHOTOS} photos.` });
      input.value = '';
      return;
    }
    const fd = new FormData();
    for (const f of files.slice(0, room)) fd.append('files', f);
    setUploading(true);
    try {
      const res = await api<{ urls: string[] }>('/admin/uploads/parcel-photos', { body: fd });
      setPhotos((p) => [...p, ...(res?.urls ?? [])].slice(0, MAX_PHOTOS));
    } catch (err) {
      console.error('[admin] parcel photo upload failed', err);
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setUploading(false);
      // Allow choosing the same file again after a failure.
      input.value = '';
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current || uploading) return;
    const fd = new FormData(e.currentTarget);
    const body = {
      suiteId: String(fd.get('suiteId') ?? '')
        .trim()
        .toUpperCase(),
      trackingNumber: String(fd.get('trackingNumber') ?? '').trim(),
      store: String(fd.get('store') ?? '').trim(),
      description: String(fd.get('description') ?? '').trim(),
      weightKg: num(fd.get('weightKg')),
      lengthCm: num(fd.get('lengthCm')),
      widthCm: num(fd.get('widthCm')),
      heightCm: num(fd.get('heightCm')),
      shelf: String(fd.get('shelf') ?? '').trim(),
      photos,
    };
    const found = validateWith(receiveParcelSchema, body);
    if (found) {
      setErrors(found);
      setMsg({ tone: 'error', text: FIX_FIELDS_MSG });
      return;
    }
    submitting.current = true;
    setSaving(true);
    setMsg(null);
    setErrors({});
    try {
      const parcel = await api<{ status: string }>('/admin/inbound/receive', { body });
      setMsg(
        parcel.status === 'in_locker'
          ? { tone: 'success', text: 'Parcel added to the customer’s locker. Customer has been notified.' }
          : { tone: 'warning', text: 'No matching customer. Parcel saved under Unidentified Parcels.' },
      );
      setPhotos([]);
      setLookup(null);
      setFormKey((k) => k + 1);
      list.reload();
    } catch (err) {
      console.error('[admin] receive parcel failed', { trackingNumber: body.trackingNumber }, err);
      setErrors(fieldErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Inbound receiving"
        subtitle="Scan the parcel, match it to a Suite ID, record weight, size and photos."
      />
      <Tabs<View>
        label="Inbound sections"
        value={view}
        onChange={setView}
        tabs={[
          ['receive', 'Receive parcel'],
          ['list', 'All parcels'],
        ]}
      />
      {/* Both panels stay mounted, so a half-filled form is kept while checking the list. */}
      <div hidden={view !== 'receive'} className="max-w-2xl">
        <Card>
          <form key={formKey} onSubmit={onSubmit} noValidate className="grid grid-cols-6 gap-x-3 gap-y-4">
            <p className="col-span-6 text-xs font-semibold uppercase tracking-[0.14em] text-ink-mute">
              1 · Scan &amp; match
            </p>
            <Input
              name="trackingNumber"
              label="Courier tracking no. (scan)"
              required
              autoFocus
              className="col-span-6"
              error={errors.trackingNumber}
              onBlur={(e) => void check('', e.target.value.trim())}
            />
            <Input
              name="suiteId"
              label="Suite ID on label"
              placeholder="TR10001"
              onBlur={(e) => void check(e.target.value.trim().toUpperCase(), '')}
              className="col-span-6"
              error={errors.suiteId}
            />
            {lookup && (
              <div className="col-span-6 rounded-xl border border-line bg-surface p-3 text-sm">
                {lookup.customer ? (
                  <p>
                    Customer: <b>{lookup.customer.name}</b> ({lookup.customer.suiteId}){' '}
                    <StatusBadge status={lookup.customer.status} />
                  </p>
                ) : lookup.expected ? (
                  <p>
                    Pre-alert found: <b>{lookup.expected.description}</b> for{' '}
                    {lookup.expected.user?.name ?? 'unknown customer'} ({lookup.expected.user?.suiteId ?? '-'}
                    )
                  </p>
                ) : (
                  <p className="text-orange-700">No customer or pre-alert matched.</p>
                )}
              </div>
            )}
            <p className="col-span-6 mt-1 border-t border-line pt-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink-mute">
              2 · Parcel details
            </p>
            <Input
              name="store"
              label="Store / sender"
              className="col-span-6 sm:col-span-3"
              error={errors.store}
            />
            <Input
              name="shelf"
              label="Shelf / bin"
              placeholder="A-12"
              className="col-span-6 sm:col-span-3"
              error={errors.shelf}
            />
            <Input
              name="description"
              label="Contents"
              required
              className="col-span-6"
              error={errors.description}
            />
            <Input
              name="weightKg"
              label="Weight (kg)"
              type="number"
              step="0.01"
              inputMode="decimal"
              required
              className="col-span-6 sm:col-span-3"
              error={errors.weightKg}
            />
            <p className="col-span-6 -mb-2 text-sm font-medium text-ink">Size (cm)</p>
            <Input
              name="lengthCm"
              label="Length"
              type="number"
              inputMode="decimal"
              min={0}
              required
              className="col-span-2"
              error={errors.lengthCm}
            />
            <Input
              name="widthCm"
              label="Width"
              type="number"
              inputMode="decimal"
              min={0}
              required
              className="col-span-2"
              error={errors.widthCm}
            />
            <Input
              name="heightCm"
              label="Height"
              type="number"
              inputMode="decimal"
              min={0}
              required
              className="col-span-2"
              error={errors.heightCm}
            />
            <p className="col-span-6 mt-1 border-t border-line pt-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink-mute">
              3 · Photos
            </p>
            <label className="col-span-6 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line bg-surface px-4 py-5 text-center text-sm hover:border-teal has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
              <span className="font-medium text-navy">
                {uploading ? 'Uploading…' : 'Tap to take or choose photos'}
              </span>
              <span className="text-ink-mute">
                {photos.length}/{MAX_PHOTOS} added
              </span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                disabled={uploading}
                onChange={(e) => void uploadPhotos(e)}
                className="sr-only"
              />
            </label>
            {photos.length > 0 && (
              <div className="col-span-6 flex flex-wrap gap-2">
                {photos.map((p) => (
                  <img
                    key={p}
                    src={p}
                    alt=""
                    className="h-16 w-16 rounded-lg border border-line object-cover"
                  />
                ))}
              </div>
            )}
            {msg && (
              <div className="col-span-6">
                <Alert tone={msg.tone}>{msg.text}</Alert>
              </div>
            )}
            <Button
              type="submit"
              block
              size="lg"
              loading={saving}
              disabled={uploading}
              className="col-span-6"
            >
              Receive parcel
            </Button>
          </form>
        </Card>
      </div>
      <div hidden={view !== 'list'} className="min-w-0">
        <Toolbar
          {...list.toolbar}
          placeholder="Search tracking, suite, item, shelf"
          dateLabel="Added"
          sorts={[
            ['', 'Latest received'],
            ['-created', 'Newest added'],
            ['created', 'Oldest added'],
            ['-kg', 'Heaviest first'],
          ]}
          statuses={[
            ['', 'All'],
            ['in_locker', 'In locker'],
            ['expected', 'Expected'],
            ['unidentified', 'Unidentified'],
            ['packing', 'Packing'],
          ]}
        />
        <ListState list={list}>
          {(items) => (
            <DataTable
              rows={items}
              sort={list.sort}
              onSort={list.setSort}
              columns={[
                {
                  key: 'tracking',
                  label: 'Tracking',
                  sort: 'tracking',
                  render: (p) => <span className="font-mono text-sm">{p.trackingNumber}</span>,
                },
                {
                  key: 'suite',
                  label: 'Suite',
                  sort: 'suite',
                  render: (p) => p.user?.suiteId ?? p.suiteId ?? '-',
                },
                { key: 'desc', label: 'Contents', sort: 'contents', render: (p) => p.description || '-' },
                { key: 'kg', label: 'Kg', sort: 'kg', sortDesc: true, render: (p) => p.weightKg ?? '-' },
                { key: 'shelf', label: 'Shelf', sort: 'shelf', render: (p) => p.shelf ?? '-' },
                {
                  key: 'status',
                  label: 'Status',
                  sort: 'status',
                  render: (p) => <StatusBadge status={p.status} />,
                },
                {
                  key: 'date',
                  label: 'Received',
                  sort: 'date',
                  sortDesc: true,
                  className: 'whitespace-nowrap',
                  render: (p) => formatDate(p.receivedAt, true),
                },
              ]}
            />
          )}
        </ListState>
      </div>
    </>
  );
}
