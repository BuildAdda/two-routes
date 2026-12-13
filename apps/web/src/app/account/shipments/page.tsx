'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Paginated } from '@tworoutes/shared';
import { DataTable, Loading, PageHeader, Pagination, StatusBadge, cn, formatDate } from '@tworoutes/ui';
import { Money } from '@/components/Currency';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Shipment } from '@/lib/types';

const FILTERS = [
  ['', 'All'],
  ['active', 'Active'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled'],
] as const;

export default function ShipmentsPage() {
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<Paginated<Shipment>>(`/me/shipments?page=${page}&limit=20${status ? `&status=${encodeURIComponent(status)}` : ''}`);

  return (
    <>
      <PageHeader title="Shipments & tracking" subtitle="Every shipment and its live status." />
      <div className="mb-4 flex gap-2 overflow-x-auto" role="group" aria-label="Filter">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
            className={cn('shrink-0 rounded-full border px-3 py-1.5 text-sm', status === value ? 'border-navy bg-navy text-white' : 'border-line bg-white')}
          >
            {label}
          </button>
        ))}
      </div>
      {loading && !data && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <>
          <DataTable
            rows={data.items ?? []}
            empty="No shipments yet"
            onRowClick={(s) => router.push(`/account/shipments/${encodeURIComponent(s._id)}`)}
            columns={[
              { key: 'code', label: 'Shipment', render: (s) => <span className="font-medium text-navy">{s.code}</span> },
              { key: 'date', label: 'Created', render: (s) => formatDate(s.createdAt) },
              { key: 'to', label: 'To', render: (s) => [s.address?.city, s.address?.country].filter(Boolean).join(', ') || '-' },
              { key: 'service', label: 'Service', render: (s) => <span className="capitalize">{s.service}</span> },
              { key: 'total', label: 'Total', render: (s) => <Money inr={s.price?.totalINR ?? 0} showInfo={false} /> },
              { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status} /> },
              { key: 'awb', label: 'AWB', render: (s) => (s.trackingNumber ? <span className="font-mono text-sm">{s.trackingNumber}</span> : '-') },
            ]}
          />
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}
    </>
  );
}
