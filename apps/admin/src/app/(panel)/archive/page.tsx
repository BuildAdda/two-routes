'use client';

import { DataTable, PageHeader, formatDate } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useConfirm, useToast } from '@/components/feedback';
import { useBusy } from '@/lib/useBusy';

interface Row {
  _id: string;
  kind: string;
  refId: string;
  label?: string;
  userEmail?: string;
  sizeBytes?: number;
  originalBytes?: number;
  createdAt: string;
  restoredAt?: string;
}

const kb = (n?: number) => (n ? `${(n / 1024).toFixed(1)} KB` : '-');

export default function ArchivePage() {
  const { can, user } = useStaff();
  const list = useList<Row>('/admin/archive');
  const toast = useToast();
  const confirm = useConfirm();
  const { busy, run } = useBusy();
  if (!can('archive')) return <Denied />;
  const storage = (
    list.data as (typeof list.data & { storage?: { stored?: number; original?: number } }) | null
  )?.storage;

  async function restore(id: string) {
    if (busy) return;
    const ok = await confirm({
      title: 'Restore this record?',
      message: 'It will be put back in the customer’s account.',
      confirmLabel: 'Restore',
      tone: 'primary',
    });
    if (!ok) return;
    try {
      await run(() => api(`/admin/archive/${id}/restore`, { method: 'POST' }));
      toast.success('Record restored');
      list.reload();
    } catch (err) {
      console.error('[admin] archive restore failed', { id }, err);
      toast.error(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Records & archive"
        subtitle={`Records removed from customer panels, kept compressed. ${storage?.original && storage.original > 0 ? `Saved ${Math.round((1 - (storage.stored ?? 0) / storage.original) * 100)}% space.` : ''} Restore is owner-only.`}
      />
      <Toolbar
        {...list.toolbar}
        placeholder="Customer email or record"
        dateLabel="Archived"
        sorts={[
          ['', 'Newest first'],
          ['date', 'Oldest first'],
          ['-size', 'Largest first'],
        ]}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            sort={list.sort}
            onSort={list.setSort}
            empty="Nothing archived yet"
            columns={[
              {
                key: 'date',
                label: 'Archived',
                sort: 'date',
                sortDesc: true,
                render: (r) => formatDate(r.createdAt),
              },
              {
                key: 'label',
                label: 'Record',
                sort: 'label',
                render: (r) => <span className="font-medium text-navy">{r.label ?? r.refId}</span>,
              },
              { key: 'kind', label: 'Type', render: (r) => <span className="capitalize">{r.kind}</span> },
              { key: 'cust', label: 'Customer', sort: 'email', render: (r) => r.userEmail ?? '-' },
              {
                key: 'size',
                label: 'Size',
                sort: 'size',
                sortDesc: true,
                render: (r) => `${kb(r.sizeBytes)} (from ${kb(r.originalBytes)})`,
              },
              {
                key: 'act',
                label: '',
                render: (r) =>
                  r.restoredAt ? (
                    <span className="text-sm text-ink-mute">Restored {formatDate(r.restoredAt)}</span>
                  ) : user.role === 'owner' ? (
                    <button
                      type="button"
                      className="text-sm font-medium text-teal disabled:opacity-50"
                      disabled={busy}
                      onClick={() => void restore(r._id)}
                    >
                      Restore
                    </button>
                  ) : null,
              },
            ]}
          />
        )}
      </ListState>
    </>
  );
}
