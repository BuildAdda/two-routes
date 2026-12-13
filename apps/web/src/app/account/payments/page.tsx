'use client';

import { useState } from 'react';
import type { Paginated } from '@tworoutes/shared';
import { DataTable, Loading, PageHeader, Pagination, StatusBadge, cn, formatDate } from '@tworoutes/ui';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Invoice, Payment } from '@/lib/types';

function formatAmount(amount: number | undefined, currency: string | undefined): string {
  const usd = currency === 'USD';
  return `${usd ? '$' : '₹'}${(amount ?? 0).toLocaleString(usd ? 'en-US' : 'en-IN')}`;
}

export default function PaymentsPage() {
  const [tab, setTab] = useState<'payments' | 'invoices'>('payments');
  const [page, setPage] = useState(1);
  const payments = useApi<Paginated<Payment>>(tab === 'payments' ? `/me/payments?page=${page}` : null);
  const invoices = useApi<Paginated<Invoice>>(tab === 'invoices' ? `/me/invoices?page=${page}` : null);
  const current = tab === 'payments' ? payments : invoices;

  return (
    <>
      <PageHeader title="Payments & invoices" subtitle="All your payments and GST invoices." />
      <div role="tablist" className="mb-4 inline-flex rounded-xl bg-white p-1 text-sm font-semibold shadow-card">
        {(['payments', 'invoices'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => {
              setTab(t);
              setPage(1);
            }}
            className={cn('rounded-lg px-4 py-2 capitalize', tab === t ? 'bg-navy text-white' : 'text-ink-soft')}
          >
            {t}
          </button>
        ))}
      </div>
      {current.loading && !current.data && <Loading />}
      {current.error && <LoadError message={current.error} onRetry={current.reload} />}
      {tab === 'payments' && payments.data && (
        <>
          <DataTable
            rows={payments.data.items ?? []}
            empty="No payments yet"
            columns={[
              { key: 'date', label: 'Date', render: (p) => formatDate(p.createdAt, true) },
              { key: 'for', label: 'For', render: (p) => (p.purpose === 'wallet_topup' ? 'Wallet top-up' : `Shipment ${p.shipment?.code ?? ''}`) },
              { key: 'method', label: 'Method', render: (p) => <span className="capitalize">{p.gateway}</span> },
              { key: 'amount', label: 'Amount', render: (p) => formatAmount(p.amount, p.currency) },
              { key: 'status', label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
            ]}
          />
          <Pagination page={payments.data.page} pages={payments.data.pages} onChange={setPage} />
        </>
      )}
      {tab === 'invoices' && invoices.data && (
        <>
          <DataTable
            rows={invoices.data.items ?? []}
            empty="No invoices yet"
            columns={[
              { key: 'no', label: 'Invoice', render: (i) => <span className="font-mono text-sm">{i.number}</span> },
              { key: 'date', label: 'Date', render: (i) => formatDate(i.issuedAt) },
              { key: 'total', label: 'Total', render: (i) => formatAmount(i.totalINR, 'INR') },
              {
                key: 'pdf',
                label: '',
                render: (i) => (
                  <a href={`/api/me/invoices/${encodeURIComponent(i._id)}/pdf`} className="text-sm font-semibold text-teal" download>
                    Download PDF
                  </a>
                ),
              },
            ]}
          />
          <Pagination page={invoices.data.page} pages={invoices.data.pages} onChange={setPage} />
        </>
      )}
    </>
  );
}
