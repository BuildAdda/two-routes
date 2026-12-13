'use client';

import { useState, type FormEvent } from 'react';
import { ADMIN_MODULES, ROLE_MODULES, STAFF_ROLES, staffSchema, type StaffRole } from '@tworoutes/shared';
import {
  Alert,
  Button,
  Card,
  DataTable,
  Input,
  Loading,
  PageHeader,
  Select,
  StatusBadge,
  cn,
  formatDate,
} from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useApi } from '@/lib/useApi';
import { ErrorState, useToast } from '@/components/feedback';
import { FIX_FIELDS_MSG, validateWith } from '@/lib/validate';

const ROLE_OPTIONS = STAFF_ROLES.map((r) => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) }));
type Tab = 'staff' | 'roles' | 'log';
const TABS: [Tab, string][] = [
  ['staff', 'Staff'],
  ['roles', 'Role access'],
  ['log', 'Activity log'],
];

interface StaffRow {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  status: string;
  lastLoginAt?: string;
}
interface LogRow {
  _id: string;
  actorName?: string;
  action: string;
  entity: string;
  entityId?: string;
  createdAt: string;
  ip?: string;
}

function StaffForm({ initial, onDone }: { initial: StaffRow | null; onDone: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const toast = useToast();
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const fd = new FormData(e.currentTarget);
    const body = {
      name: String(fd.get('name') ?? '').trim(),
      email: String(fd.get('email') ?? '').trim(),
      phone: String(fd.get('phone') ?? '').trim(),
      role: String(fd.get('role') ?? 'support'),
      status: String(fd.get('status') ?? 'active'),
      password: String(fd.get('password') ?? '') || undefined,
    };
    const found = validateWith(staffSchema, body) ?? {};
    if (!initial && !body.password) found.password = 'Please set a password for the new staff member';
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setError(FIX_FIELDS_MSG);
      return;
    }
    setSaving(true);
    setError(null);
    setErrors({});
    try {
      await api(initial ? `/admin/staff/${initial._id}` : '/admin/staff', {
        method: initial ? 'PUT' : 'POST',
        body,
      });
      toast.success(initial ? 'Staff member updated' : 'Staff member added');
      onDone();
    } catch (err) {
      console.error('[admin] save staff failed', err);
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setSaving(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Input name="name" label="Name" defaultValue={initial?.name} required error={errors.name} />
      <Input
        name="email"
        label="Email"
        type="email"
        autoComplete="off"
        defaultValue={initial?.email}
        required
        error={errors.email}
      />
      <Input name="phone" label="Phone" defaultValue={initial?.phone} required error={errors.phone} />
      <Select name="role" label="Role" defaultValue={initial?.role ?? 'support'} options={ROLE_OPTIONS} />
      <Select
        name="status"
        label="Status"
        defaultValue={initial?.status ?? 'active'}
        options={[
          { value: 'active', label: 'Active' },
          { value: 'blocked', label: 'Blocked' },
        ]}
      />
      <Input
        name="password"
        label={initial ? 'New password (leave empty to keep)' : 'Password'}
        type="password"
        autoComplete="new-password"
        error={errors.password}
        hint="At least 8 characters with a letter and a number."
      />
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" loading={saving}>
        Save
      </Button>
    </form>
  );
}

export default function StaffPage() {
  const { can } = useStaff();
  const [tab, setTab] = useState<Tab>('staff');
  const staff = useApi<StaffRow[]>(can('staff') ? '/admin/staff' : null);
  const log = useList<LogRow>('/admin/activity');
  const [editing, setEditing] = useState<StaffRow | 'new' | null>(null);
  if (!can('staff')) return <Denied />;

  return (
    <>
      <PageHeader
        title="Staff, roles & activity log"
        subtitle="Add staff, give limited access and see who did what."
        actions={tab === 'staff' && <Button onClick={() => setEditing('new')}>+ Add staff</Button>}
      />
      <div
        role="tablist"
        aria-label="Staff sections"
        className="mb-5 inline-flex gap-1 rounded-xl bg-white p-1 shadow-card"
      >
        {TABS.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              'rounded-lg px-4 py-2 text-sm font-semibold',
              tab === k ? 'bg-navy text-white' : 'text-ink-soft',
            )}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === 'staff' &&
        (staff.loading && !staff.data ? (
          <Loading />
        ) : staff.error ? (
          <ErrorState message={staff.error} onRetry={staff.reload} />
        ) : (
          <DataTable
            rows={staff.data ?? []}
            onRowClick={(r) => setEditing(r)}
            columns={[
              {
                key: 'name',
                label: 'Name',
                render: (r) => <span className="font-medium text-navy">{r.name}</span>,
              },
              { key: 'email', label: 'Email', render: (r) => r.email },
              { key: 'role', label: 'Role', render: (r) => <span className="capitalize">{r.role}</span> },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              { key: 'login', label: 'Last login', render: (r) => formatDate(r.lastLoginAt, true) },
            ]}
          />
        ))}

      {tab === 'roles' && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-sm text-ink-mute">
                <th className="py-2">Module</th>
                {STAFF_ROLES.map((r) => (
                  <th key={r} className="px-2 text-center capitalize">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ADMIN_MODULES.map((m) => (
                <tr key={m.key}>
                  <td className="py-2">{m.label}</td>
                  {STAFF_ROLES.map((r) => (
                    <td key={r} className="text-center">
                      {(ROLE_MODULES[r] ?? []).includes(m.key) ? (
                        <span className="text-teal">✓</span>
                      ) : (
                        <span className="text-line">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'log' && (
        <>
          <Toolbar
            {...log.toolbar}
            placeholder="Search person, action, record"
            dateLabel="Date"
            sorts={[
              ['', 'Newest first'],
              ['date', 'Oldest first'],
              ['actor', 'Person A–Z'],
            ]}
          />
          <ListState list={log}>
            {(items) => (
              <DataTable
                rows={items}
                sort={log.sort}
                onSort={log.setSort}
                columns={[
                  {
                    key: 'when',
                    label: 'When',
                    sort: 'date',
                    sortDesc: true,
                    render: (r) => formatDate(r.createdAt, true),
                  },
                  { key: 'who', label: 'Who', sort: 'actor', render: (r) => r.actorName ?? '-' },
                  {
                    key: 'what',
                    label: 'Action',
                    render: (r) => [r.action, r.entity].filter(Boolean).join(' ') || '-',
                  },
                  {
                    key: 'ref',
                    label: 'Record',
                    render: (r) => <span className="font-mono text-sm">{r.entityId ?? '-'}</span>,
                  },
                  { key: 'ip', label: 'IP', render: (r) => <span className="text-sm">{r.ip ?? '-'}</span> },
                ]}
              />
            )}
          </ListState>
        </>
      )}

      <Drawer
        title={editing === 'new' ? 'Add staff' : 'Edit staff'}
        open={editing !== null}
        onClose={() => setEditing(null)}
      >
        {editing !== null && (
          <StaffForm
            key={editing === 'new' ? 'new' : editing._id}
            initial={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null);
              staff.reload();
            }}
          />
        )}
      </Drawer>
    </>
  );
}
