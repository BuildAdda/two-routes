'use client';

import { useState, type FormEvent } from 'react';
import { LEAD_STATUS } from '@tworoutes/shared';
import {
  Alert,
  Button,
  DataTable,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
  formatDate,
} from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useToast } from '@/components/feedback';
import { useBusy } from '@/lib/useBusy';

const LEAD_FILTERS: [string, string][] = [
  ['', 'All'],
  ...LEAD_STATUS.map((s): [string, string] => [s, s.charAt(0).toUpperCase() + s.slice(1)]),
];
const LEAD_OPTIONS = LEAD_STATUS.map((s) => ({ value: s, label: s }));

interface Lead {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  source: string;
  status: string;
  notes?: { text: string; byName?: string; at: string }[];
  createdAt: string;
}

export default function LeadsPage() {
  const { can } = useStaff();
  const list = useList<Lead>('/admin/leads', 'new');
  const [open, setOpen] = useState<Lead | null>(null);
  const { busy, run } = useBusy();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  if (!can('leads')) return <Denied />;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!open || busy) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const note = String(fd.get('note') ?? '').trim();
    if (note.length > 1000) {
      setError('Please keep the note under 1000 characters.');
      return;
    }
    setError(null);
    try {
      const updated = await run(() =>
        api<Lead>(`/admin/leads/${open._id}`, {
          method: 'PATCH',
          body: { status: String(fd.get('status') ?? open.status), note: note || undefined },
        }),
      );
      if (updated) setOpen(updated);
      const noteBox = form.elements.namedItem('note');
      if (noteBox instanceof HTMLTextAreaElement) noteBox.value = '';
      toast.success('Enquiry updated');
      list.reload();
    } catch (err) {
      console.error('[admin] lead update failed', { id: open._id }, err);
      setError(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Leads & enquiries"
        subtitle="Contact form and support form messages. They are also emailed to the owner."
      />
      <Toolbar
        {...list.toolbar}
        placeholder="Name, email, subject"
        dateLabel="Received"
        sorts={[
          ['', 'Newest first'],
          ['date', 'Oldest first'],
          ['name', 'Name A–Z'],
        ]}
        statuses={LEAD_FILTERS}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            onRowClick={(r) => (setOpen(r), setError(null))}
            sort={list.sort}
            onSort={list.setSort}
            columns={[
              {
                key: 'date',
                label: 'Received',
                sort: 'date',
                sortDesc: true,
                render: (r) => formatDate(r.createdAt, true),
              },
              {
                key: 'name',
                label: 'From',
                sort: 'name',
                render: (r) => <span className="font-medium text-navy">{r.name}</span>,
              },
              { key: 'subj', label: 'Subject', sort: 'subject', render: (r) => r.subject ?? '-' },
              { key: 'src', label: 'Source', render: (r) => <span className="capitalize">{r.source}</span> },
              {
                key: 'status',
                label: 'Status',
                sort: 'status',
                render: (r) => <StatusBadge status={r.status} />,
              },
            ]}
          />
        )}
      </ListState>
      <Drawer title="Enquiry" open={open !== null} onClose={() => setOpen(null)}>
        {open && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-semibold text-navy">{open.subject || 'No subject'}</p>
              <p className="text-ink-soft">
                {open.name} ·{' '}
                <a href={`mailto:${open.email}`} className="text-teal">
                  {open.email}
                </a>{' '}
                {open.phone && `· ${open.phone}`}
              </p>
            </div>
            <p className="whitespace-pre-line rounded-xl bg-surface p-3">{open.message}</p>
            {Array.isArray(open.notes) && open.notes.length > 0 && (
              <ul className="space-y-1">
                {open.notes.map((n, i) => (
                  <li key={`${n.at}-${i}`} className="text-sm">
                    <b>{n.byName}</b> · {formatDate(n.at, true)}: {n.text}
                  </li>
                ))}
              </ul>
            )}
            <form key={open._id} onSubmit={onSubmit} className="space-y-3" noValidate>
              <Select name="status" label="Status" defaultValue={open.status} options={LEAD_OPTIONS} />
              <Textarea name="note" label="Add follow-up note" rows={3} maxLength={1000} />
              {error && <Alert tone="error">{error}</Alert>}
              <Button type="submit" loading={busy}>
                Save
              </Button>
            </form>
          </div>
        )}
      </Drawer>
    </>
  );
}
