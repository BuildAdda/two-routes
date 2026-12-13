'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { walletAdjustSchema, type ConsentRecord } from '@tworoutes/shared';
import {
  Alert,
  Button,
  DataTable,
  Input,
  Loading,
  PageHeader,
  StatusBadge,
  formatDate,
  inr,
} from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useApi } from '@/lib/useApi';
import { useBusy } from '@/lib/useBusy';
import { validateWith } from '@/lib/validate';
import { ErrorState, useConfirm } from '@/components/feedback';

interface Row {
  _id: string;
  name: string;
  email: string;
  phone: string;
  suiteId: string;
  status: string;
  kycStatus: string;
  walletBalanceINR: number;
  createdAt: string;
  lastLoginAt?: string;
}
interface Detail {
  user: Row & { kycDocs?: { name: string; url: string }[] };
  shipments?: { _id: string; code: string; status: string; createdAt: string }[];
  payments?: { _id: string; amountINR: number; status: string; createdAt: string }[];
  tickets?: { _id: string; code: string; subject: string; status: string }[];
  wallet?: { _id: string; type: string; amountINR: number; reason: string; createdAt: string }[];
  consents?: ConsentRecord[];
  marketingOptIn?: boolean;
}

const PURPOSE_LABEL: Record<string, string> = {
  terms: 'Terms & Conditions',
  privacy: 'Privacy Policy',
  marketing_whatsapp: 'Offers on WhatsApp',
  marketing_email: 'Offers by email',
};
const SOURCE_LABEL: Record<string, string> = {
  signup: 'Sign up',
  profile: 'Profile',
  reaccept: 'Accepted new version',
  admin: 'Admin',
};

function ConsentHistory({
  consents,
  marketingOptIn,
}: {
  consents: ConsentRecord[];
  marketingOptIn?: boolean;
}) {
  const rows = useMemo(
    () =>
      [...consents]
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
        .map((c, i) => ({ ...c, id: `${c.purpose}-${String(c.at)}-${i}` })),
    [consents],
  );
  return (
    <section>
      <h3 className="mb-1 font-semibold text-navy">Consent history</h3>
      <p className="mb-2 text-sm text-ink-mute">
        What the customer agreed to and when (DPDP Act record). Marketing messages:{' '}
        <b>{marketingOptIn ? 'allowed' : 'not allowed'}</b>.
      </p>
      <DataTable
        rows={rows}
        empty="No consent records yet"
        columns={[
          { key: 'purpose', label: 'What', render: (c) => PURPOSE_LABEL[c.purpose] ?? c.purpose },
          {
            key: 'granted',
            label: 'Agreed',
            render: (c) =>
              c.granted ? (
                <span className="font-semibold text-teal-700">Yes</span>
              ) : (
                <span className="font-semibold text-red-700">No / withdrawn</span>
              ),
          },
          { key: 'version', label: 'Version', render: (c) => c.version || '-' },
          { key: 'at', label: 'Date', render: (c) => formatDate(c.at, true) },
          {
            key: 'ip',
            label: 'IP address',
            render: (c) => <span className="font-mono text-sm">{c.ip || '-'}</span>,
          },
          { key: 'source', label: 'Where', render: (c) => SOURCE_LABEL[c.source] ?? c.source },
        ]}
      />
    </section>
  );
}

function CustomerDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { can } = useStaff();
  const { data, loading, error, reload } = useApi<Detail>(`/admin/customers/${id}`);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, run } = useBusy();
  const confirm = useConfirm();

  async function patch(body: Record<string, unknown>) {
    if (busy) return;
    setMsg(null);
    try {
      await run(() => api(`/admin/customers/${id}`, { method: 'PATCH', body }));
      setMsg({ tone: 'success', text: 'Updated' });
      reload();
      onChanged();
    } catch (err) {
      console.error('[admin] customer update failed', { id, body }, err);
      setMsg({ tone: 'error', text: errorMessage(err) });
    }
  }

  async function block() {
    const ok = await confirm({
      title: 'Block this customer?',
      message: 'They will be logged out and cannot sign in until unblocked.',
      confirmLabel: 'Block customer',
    });
    if (ok) await patch({ status: 'blocked' });
  }

  async function rejectKyc() {
    const ok = await confirm({
      title: 'Reject KYC?',
      message: 'The customer will be asked to upload their documents again.',
      confirmLabel: 'Reject KYC',
    });
    if (ok) await patch({ kycStatus: 'rejected' });
  }

  async function adjust(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const amountText = String(fd.get('amount') ?? '').trim();
    const body = {
      amountINR: amountText === '' ? Number.NaN : Number(amountText),
      reason: String(fd.get('reason') ?? '').trim(),
    };
    const found = validateWith(walletAdjustSchema, body);
    if (found) {
      if (found.amountINR === 'Invalid input' || found.amountINR === 'Please check this value')
        found.amountINR = 'Enter an amount other than 0 (minus to take money out)';
      setErrors(found);
      return;
    }
    setErrors({});
    const ok = await confirm({
      title: body.amountINR > 0 ? 'Add money to wallet?' : 'Take money from wallet?',
      message: `${body.amountINR > 0 ? 'Credit' : 'Debit'} ${inr(Math.abs(body.amountINR))} — ${body.reason}`,
      confirmLabel: 'Adjust wallet',
      tone: 'primary',
    });
    if (!ok) return;
    try {
      await run(() => api(`/admin/customers/${id}/wallet`, { body }));
      form.reset();
      setMsg({ tone: 'success', text: 'Wallet adjusted' });
      reload();
      onChanged();
    } catch (err) {
      console.error('[admin] wallet adjust failed', { id }, err);
      setMsg({ tone: 'error', text: errorMessage(err) });
    }
  }

  if (loading && !data) return <Loading />;
  if (error || !data?.user) return <ErrorState message={error ?? 'Customer not found'} onRetry={reload} />;
  const u = data.user;
  const shipments = data.shipments ?? [];
  const tickets = data.tickets ?? [];
  const wallet = data.wallet ?? [];

  return (
    <div className="space-y-5 text-sm">
      <div>
        <p className="text-lg font-bold text-navy">{u.name}</p>
        <p className="text-ink-soft">{[u.suiteId, u.email, u.phone].filter(Boolean).join(' · ')}</p>
        <p className="mt-1 flex flex-wrap gap-2">
          <StatusBadge status={u.status} /> <span>KYC:</span>{' '}
          <StatusBadge status={u.kycStatus === 'none' ? 'new' : u.kycStatus} />{' '}
          <span>Wallet {inr(u.walletBalanceINR)}</span>
        </p>
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <div className="flex flex-wrap gap-2">
        {u.status === 'active' ? (
          <Button variant="danger" size="sm" disabled={busy} onClick={() => void block()}>
            Block
          </Button>
        ) : (
          <Button size="sm" disabled={busy} onClick={() => void patch({ status: 'active' })}>
            Unblock
          </Button>
        )}
        {u.kycStatus === 'pending' && (
          <>
            <Button size="sm" disabled={busy} onClick={() => void patch({ kycStatus: 'verified' })}>
              Approve KYC
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void rejectKyc()}>
              Reject KYC
            </Button>
          </>
        )}
      </div>
      {Array.isArray(u.kycDocs) && u.kycDocs.length > 0 && (
        <section>
          <h3 className="mb-1 font-semibold text-navy">KYC documents</h3>
          <ul className="space-y-1">
            {u.kycDocs.map((d) => (
              <li key={d.url}>
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-teal underline">
                  {d.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ConsentHistory consents={data.consents ?? []} marketingOptIn={data.marketingOptIn} />
      {can('payments') && (
        <form
          onSubmit={adjust}
          noValidate
          className="grid grid-cols-[120px_minmax(0,1fr)_auto] items-end gap-2 rounded-xl border border-line p-3"
        >
          <Input
            name="amount"
            label="± Amount ₹"
            type="number"
            step="any"
            required
            error={errors.amountINR}
          />
          <Input name="reason" label="Reason" maxLength={200} required error={errors.reason} />
          <Button type="submit" size="md" loading={busy}>
            Adjust
          </Button>
        </form>
      )}
      <section>
        <h3 className="mb-1 font-semibold text-navy">Shipments</h3>
        <ul className="space-y-1">
          {shipments.map((s) => (
            <li key={s._id} className="flex justify-between">
              <span>{s.code}</span>
              <StatusBadge status={s.status} />
            </li>
          ))}
          {shipments.length === 0 && <li className="text-ink-mute">None</li>}
        </ul>
      </section>
      <section>
        <h3 className="mb-1 font-semibold text-navy">Tickets</h3>
        <ul className="space-y-1">
          {tickets.map((t) => (
            <li key={t._id} className="flex justify-between gap-2">
              <span className="truncate">
                {t.code} · {t.subject}
              </span>
              <StatusBadge status={t.status} />
            </li>
          ))}
          {tickets.length === 0 && <li className="text-ink-mute">None</li>}
        </ul>
      </section>
      <section>
        <h3 className="mb-1 font-semibold text-navy">Wallet history</h3>
        <ul className="space-y-1">
          {wallet.map((w) => (
            <li key={w._id} className="flex justify-between gap-2">
              <span className="truncate">{w.reason}</span>
              <span className={w.type === 'credit' ? 'text-teal' : ''}>
                {w.type === 'credit' ? '+' : '−'}
                {inr(w.amountINR)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function CustomersPage() {
  const { can } = useStaff();
  const list = useList<Row>('/admin/customers');
  const [openId, setOpenId] = useState<string | null>(null);
  if (!can('customers')) return <Denied />;

  return (
    <>
      <PageHeader title="Customers & KYC" subtitle="Search customers, verify KYC, block or unblock." />
      <Toolbar
        {...list.toolbar}
        placeholder="Name, email, phone or Suite ID"
        dateLabel="Joined"
        sorts={[
          ['', 'Newest first'],
          ['date', 'Oldest first'],
          ['name', 'Name A–Z'],
          ['-wallet', 'Highest wallet'],
          ['-login', 'Last login'],
        ]}
        statuses={[
          ['', 'All'],
          ['active', 'Active'],
          ['blocked', 'Blocked'],
          ['kyc_pending', 'KYC pending'],
        ]}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            sort={list.sort}
            onSort={list.setSort}
            onRowClick={(r) => setOpenId(r._id)}
            columns={[
              {
                key: 'suite',
                label: 'Suite',
                sort: 'suite',
                render: (r) => <span className="font-mono text-sm">{r.suiteId}</span>,
              },
              {
                key: 'name',
                label: 'Name',
                sort: 'name',
                render: (r) => <span className="font-medium text-navy">{r.name}</span>,
              },
              { key: 'email', label: 'Email', sort: 'email', render: (r) => r.email },
              {
                key: 'wallet',
                label: 'Wallet',
                sort: 'wallet',
                sortDesc: true,
                render: (r) => inr(r.walletBalanceINR),
              },
              {
                key: 'kyc',
                label: 'KYC',
                sort: 'kyc',
                render: (r) => <StatusBadge status={r.kycStatus === 'none' ? 'new' : r.kycStatus} />,
              },
              {
                key: 'status',
                label: 'Status',
                sort: 'status',
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: 'joined',
                label: 'Joined',
                sort: 'date',
                sortDesc: true,
                render: (r) => formatDate(r.createdAt),
              },
            ]}
          />
        )}
      </ListState>
      <Drawer title="Customer" open={openId !== null} onClose={() => setOpenId(null)} wide>
        {openId && <CustomerDetail id={openId} onChanged={list.reload} />}
      </Drawer>
    </>
  );
}
