'use client';

import { useMemo, useState } from 'react';
import { Alert, Card, Input, Loading, PageHeader, Stat, inr } from '@tworoutes/ui';
import { Denied } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useApi } from '@/lib/useApi';

interface Summary {
  sales: { _id: string; gross: number; refunds: number; count: number }[];
  gst: { taxable: number; gst: number; total: number; count: number } | null;
  shipments: { _id: string; count: number }[];
  parcels: number;
  newCustomers: number;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default function ReportsPage() {
  const { can } = useStaff();
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 86_400_000)));
  const [to, setTo] = useState(iso(new Date()));
  const range = `from=${from}&to=${to}T23:59:59`;
  // Both dates must be filled in and in order before asking the server (an empty or reversed range used to fail with a raw API error).
  const rangeError = !from || !to ? 'Please pick both dates.' : from > to ? 'The “From” date must be on or before the “To” date.' : null;
  const { data, loading, error } = useApi<Summary>(can('reports') && !rangeError ? `/admin/reports/summary?${range}` : null);
  const sales = useMemo(() => (Array.isArray(data?.sales) ? data.sales : []), [data]);
  const shipments = useMemo(() => (Array.isArray(data?.shipments) ? data.shipments : []), [data]);
  const gross = useMemo(() => sales.reduce((s, d) => s + (d.gross ?? 0), 0), [sales]);
  const refunds = useMemo(() => sales.reduce((s, d) => s + (d.refunds ?? 0), 0), [sales]);
  if (!can('reports')) return <Denied />;

  return (
    <>
      <PageHeader title="Reports" subtitle="Sales, parcels, payments and tax. Export to Excel (CSV)." />
      <Card className="mb-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Input name="from" label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input name="to" label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {(['payments', 'invoices', 'shipments', 'customers'] as const).map((t) => (
              <a key={t} href={rangeError ? undefined : `/api/admin/reports/export/${t}?${range}`} aria-disabled={rangeError ? true : undefined} className="inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-medium capitalize text-navy hover:bg-surface">
                Export {t}
              </a>
            ))}
          </div>
        </div>
      </Card>
      {rangeError && (
        <div className="mb-4">
          <Alert tone="warning">{rangeError}</Alert>
        </div>
      )}
      {!rangeError && loading && !data && <Loading />}
      {!rangeError && error && <Alert tone="error">{error}</Alert>}
      {data && !rangeError && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Gross sales" value={inr(gross)} tone="teal" />
            <Stat label="Refunds" value={inr(refunds)} />
            <Stat label="GST collected" value={inr(data.gst?.gst)} hint={`${data.gst?.count ?? 0} invoices`} />
            <Stat label="Parcels received" value={data.parcels ?? 0} hint={`${data.newCustomers ?? 0} new customers`} />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold text-navy">Daily sales</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-sm text-ink-mute">
                  <tr>
                    <th className="py-1">Date</th>
                    <th>Payments</th>
                    <th className="text-right">Gross</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sales.map((d) => (
                    <tr key={d._id}>
                      <td className="py-1.5">{d._id}</td>
                      <td>{d.count}</td>
                      <td className="text-right">{inr(d.gross)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold text-navy">Shipments created by status</h2>
              <ul className="space-y-1 text-sm">
                {shipments.map((s) => (
                  <li key={s._id} className="flex justify-between capitalize">
                    <span>{String(s._id ?? '').replace(/_/g, ' ')}</span>
                    <b>{s.count}</b>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
