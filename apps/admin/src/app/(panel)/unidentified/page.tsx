'use client';

import { useState } from 'react';
import { Alert, Button, DataTable, Input, PageHeader, formatDate } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useConfirm, useToast } from '@/components/feedback';
import { useBusy } from '@/lib/useBusy';
import { validateWith } from '@/lib/validate';
import { assignParcelSchema } from '@tworoutes/shared';

interface ParcelRow {
  _id: string;
  trackingNumber: string;
  suiteId?: string;
  store?: string;
  description: string;
  weightKg?: number;
  photos?: string[];
  receivedAt?: string;
}

export default function UnidentifiedPage() {
  const { can } = useStaff();
  const list = useList<ParcelRow>('/admin/parcels', 'unidentified');
  const [selected, setSelected] = useState<ParcelRow | null>(null);
  const [suite, setSuite] = useState('');
  const { busy, run } = useBusy();
  const toast = useToast();
  const confirm = useConfirm();
  const [error, setError] = useState<string | null>(null);

  if (!can('unidentified')) return <Denied />;

  async function assign() {
    if (!selected || busy) return;
    const suiteId = suite.trim().toUpperCase();
    const found = validateWith(assignParcelSchema, { suiteId });
    if (found) {
      setError(`Suite ID: ${found.suiteId ?? 'please check it'} (e.g. TR10001).`);
      return;
    }
    setError(null);
    try {
      await run(() => api(`/admin/parcels/${selected._id}/assign`, { body: { suiteId } }));
      toast.success(`Parcel assigned to ${suiteId}`);
      setSelected(null);
      list.reload();
    } catch (err) {
      console.error('[admin] assign parcel failed', { id: selected._id, suiteId }, err);
      setError(errorMessage(err));
    }
  }

  async function setStatus(status: 'returned' | 'disposed') {
    if (!selected || busy) return;
    const ok = await confirm({
      title: status === 'returned' ? 'Mark as returned to sender?' : 'Mark as disposed?',
      message: 'The parcel will leave the unidentified list.',
      confirmLabel: status === 'returned' ? 'Mark returned' : 'Mark disposed',
      tone: status === 'returned' ? 'primary' : 'danger',
    });
    if (!ok) return;
    setError(null);
    try {
      await run(() => api(`/admin/parcels/${selected._id}/status`, { body: { status } }));
      toast.success(status === 'returned' ? 'Marked as returned' : 'Marked as disposed');
      setSelected(null);
      list.reload();
    } catch (err) {
      console.error('[admin] parcel status failed', { id: selected._id, status }, err);
      setError(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Unidentified parcels"
        subtitle="Parcels with no matching Suite ID. Find the owner, verify and assign."
      />
      <Toolbar
        {...list.toolbar}
        placeholder="Search tracking, store, contents"
        dateLabel="Added"
        sorts={[
          ['', 'Newest first'],
          ['date', 'Oldest first'],
        ]}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            sort={list.sort}
            onSort={list.setSort}
            empty="No unidentified parcels 🎉"
            onRowClick={(p) => {
              setSelected(p);
              setSuite(p.suiteId ?? '');
              setError(null);
            }}
            columns={[
              {
                key: 'tracking',
                label: 'Tracking',
                sort: 'tracking',
                render: (p) => <span className="font-mono text-sm">{p.trackingNumber}</span>,
              },
              { key: 'label', label: 'Label said', sort: 'suite', render: (p) => p.suiteId ?? '-' },
              { key: 'store', label: 'Store', render: (p) => p.store ?? '-' },
              { key: 'desc', label: 'Contents', sort: 'contents', render: (p) => p.description || '-' },
              {
                key: 'date',
                label: 'Received',
                sort: 'date',
                sortDesc: true,
                render: (p) => formatDate(p.receivedAt),
              },
            ]}
          />
        )}
      </ListState>
      <Drawer title="Assign parcel" open={selected !== null} onClose={() => setSelected(null)}>
        {selected && (
          <div className="space-y-4">
            <p className="text-sm">
              <b>{selected.description}</b> · {selected.trackingNumber} · {selected.weightKg ?? '-'} kg
            </p>
            {(selected.photos?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-2">
                {selected.photos?.map((p) => (
                  <a key={p} href={p} target="_blank" rel="noopener noreferrer">
                    <img src={p} alt="" className="h-20 w-20 rounded-lg object-cover" />
                  </a>
                ))}
              </div>
            )}
            <Input
              name="suite"
              label="Customer Suite ID"
              value={suite}
              onChange={(e) => setSuite(e.target.value.toUpperCase())}
              placeholder="TR10001"
            />
            {error && <Alert tone="error">{error}</Alert>}
            <Button block loading={busy} onClick={() => void assign()} disabled={!suite.trim()}>
              Assign to customer
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => void setStatus('returned')}>
                Returned to sender
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => void setStatus('disposed')}>
                Disposed
              </Button>
            </div>
          </div>
        )}
      </Drawer>
    </>
  );
}
