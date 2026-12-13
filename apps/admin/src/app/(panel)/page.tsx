'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { Card, Loading, PageHeader, Stat, inr } from '@tworoutes/ui';
import { ErrorState } from '@/components/feedback';
import { useApi } from '@/lib/useApi';

interface Dashboard {
  revenueToday: number;
  ordersToday: number;
  revenueMonth: number;
  ordersMonth: number;
  shipmentsByStatus: Record<string, number>;
  parcelsToday: number;
  unidentified: number;
  openChats: number;
  openTickets: number;
  newLeads: number;
  customers: number;
  revenueTrend: { date: string; total: number }[];
}

const PIPELINE: [string, string][] = [
  ['awaiting_payment', 'Awaiting payment'],
  ['paid', 'To pack'],
  ['packing', 'Packing'],
  ['ready', 'Ready to ship'],
  ['shipped', 'Shipped'],
  ['in_transit', 'In transit'],
  ['delivered', 'Delivered'],
];

const TREND_DAYS = 14;
const linkCard = 'block rounded-2xl transition hover:-translate-y-0.5 hover:shadow-pop focus-visible:-translate-y-0.5';

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Always TREND_DAYS bars: the API leaves out days without payments, so those are filled with 0. */
function fillTrend(rows: Dashboard['revenueTrend'] | undefined): { date: string; total: number }[] {
  const byDate = new Map((Array.isArray(rows) ? rows : []).map((t) => [String(t?.date ?? '').slice(0, 10), Number(t?.total) || 0]));
  const today = new Date();
  return Array.from({ length: TREND_DAYS }, (_, i) => {
    const key = dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (TREND_DAYS - 1 - i)));
    return { date: key, total: byDate.get(key) ?? 0 };
  });
}

export default function DashboardPage() {
  const { data, error, loading, reload } = useApi<Dashboard>('/admin/dashboard');
  const trend = useMemo(() => fillTrend(data?.revenueTrend), [data]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;
  const trendTotal = trend.reduce((n, t) => n + t.total, 0);
  const max = Math.max(...trend.map((t) => t.total), 1);
  const pipelineMax = Math.max(...PIPELINE.map(([k]) => data.shipmentsByStatus?.[k] ?? 0), 1);

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Today and this month at a glance." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenue today" value={inr(data.revenueToday)} hint={`${data.ordersToday ?? 0} payments`} tone="teal" />
        <Stat label="Revenue this month" value={inr(data.revenueMonth)} hint={`${data.ordersMonth ?? 0} payments`} />
        <Stat label="Parcels received today" value={data.parcelsToday ?? 0} />
        <Stat label="Customers" value={data.customers ?? 0} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href="/unidentified" className={linkCard}>
          <Stat label="Unidentified parcels" value={data.unidentified ?? 0} tone={(data.unidentified ?? 0) > 0 ? 'orange' : 'navy'} hint="Open list →" />
        </Link>
        <Link href="/inbox" className={linkCard}>
          <Stat label="Chats waiting" value={data.openChats ?? 0} tone={(data.openChats ?? 0) > 0 ? 'orange' : 'navy'} hint="Open inbox →" />
        </Link>
        <Link href="/inbox?tab=tickets" className={linkCard}>
          <Stat label="Open tickets" value={data.openTickets ?? 0} hint="Open tickets →" />
        </Link>
        <Link href="/leads" className={linkCard}>
          <Stat label="New leads" value={data.newLeads ?? 0} hint="Open leads →" />
        </Link>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold text-navy">Shipment pipeline</h2>
          <ul className="space-y-1">
            {PIPELINE.map(([key, label]) => {
              const count = data.shipmentsByStatus?.[key] ?? 0;
              return (
                <li key={key}>
                  <Link href={`/shipments?status=${key}`} className="block rounded-lg px-2 py-2 text-sm hover:bg-surface">
                    <span className="flex items-center justify-between">
                      <span className="text-ink-soft">{label}</span>
                      <span className="font-semibold tabular-nums text-navy">{count}</span>
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                      <span className="block h-full rounded-full bg-navy/80" style={{ width: `${(count / pipelineMax) * 100}%` }} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card>
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="font-semibold text-navy">Revenue, last {TREND_DAYS} days</h2>
            <span className="text-sm font-semibold tabular-nums text-teal">{inr(trendTotal)}</span>
          </div>
          {trendTotal === 0 ? (
            <p className="text-sm text-ink-mute">No payments in the last {TREND_DAYS} days.</p>
          ) : (
            <div className="flex h-56 items-end gap-1 pt-8 sm:gap-2" role="img" aria-label={`Daily revenue, last ${TREND_DAYS} days, total ${inr(trendTotal)}`}>
              {trend.map((t, i) => (
                <div key={t.date} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="pointer-events-none absolute top-0 z-10 hidden -translate-y-full whitespace-nowrap rounded-md bg-navy px-2 py-1 text-xs text-white group-hover:block">
                    {t.date.slice(8)}/{t.date.slice(5, 7)}: {inr(t.total)}
                  </span>
                  <div
                    className={t.total > 0 ? 'w-full max-w-8 rounded-t-md bg-teal transition-colors group-hover:bg-navy' : 'w-full max-w-8 rounded-t-md bg-line'}
                    style={{ height: t.total > 0 ? `${Math.max((t.total / max) * 100, 3)}%` : '3px' }}
                  />
                  <span className={i % 2 === 0 || i === TREND_DAYS - 1 ? 'text-[11px] tabular-nums text-ink-mute' : 'invisible text-[11px] tabular-nums text-ink-mute sm:visible'}>{t.date.slice(8)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
