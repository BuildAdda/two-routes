'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { DataTable, Loading, PageHeader, StatusBadge, formatDate, inr } from '@tworoutes/ui';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { ShipmentPanel } from '@/components/ShipmentPanel';
import { useStaff } from '@/components/AdminShell';

interface Row {
  _id: string;
  code: string;
  status: string;
  service: string;
  address?: { country?: string };
  user?: { name: string; suiteId: string };
  price?: { totalINR?: number };
  carrier?: string;
  trackingNumber?: string;
  updatedAt: string;
}

function ShipmentsList() {
  const { can } = useStaff();
  const params = useSearchParams();
  const list = useList<Row>('/admin/shipments', params.get('status') ?? '');
  const [openId, setOpenId] = useState<string | null>(null);
  if (!can('shipments')) return <Denied />;

  return (
    <>
      <PageHeader
        title="Shipments & labels"
        subtitle="Ready-to-ship list, courier and AWB, tracking updates."
      />
      <Toolbar
        {...list.toolbar}
        placeholder="Search code or AWB"
        dateLabel="Created"
        sorts={[
          ['', 'Recently updated'],
          ['-date', 'Newest first'],
          ['date', 'Oldest first'],
          ['-total', 'Highest total'],
        ]}
        statuses={[
          ['', 'All'],
          ['ready', 'Ready to ship'],
          ['shipped,in_transit,out_for_delivery', 'On the way'],
          ['delivered', 'Delivered'],
          ['awaiting_payment', 'Awaiting payment'],
          ['cancelled', 'Cancelled'],
        ]}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            onRowClick={(r) => setOpenId(r._id)}
            sort={list.sort}
            onSort={list.setSort}
            columns={[
              {
                key: 'code',
                label: 'Shipment',
                sort: 'code',
                render: (r) => <span className="font-medium text-navy">{r.code}</span>,
              },
              { key: 'cust', label: 'Customer', render: (r) => r.user?.name ?? '-' },
              { key: 'to', label: 'To', render: (r) => r.address?.country ?? '-' },
              {
                key: 'service',
                label: 'Service',
                render: (r) => <span className="capitalize">{r.service}</span>,
              },
              {
                key: 'total',
                label: 'Total',
                sort: 'total',
                sortDesc: true,
                render: (r) => inr(r.price?.totalINR),
              },
              {
                key: 'awb',
                label: 'AWB',
                render: (r) => (r.trackingNumber ? `${r.carrier ?? ''} ${r.trackingNumber}` : '-'),
              },
              {
                key: 'status',
                label: 'Status',
                sort: 'status',
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: 'upd',
                label: 'Updated',
                sort: 'updated',
                sortDesc: true,
                render: (r) => formatDate(r.updatedAt, true),
              },
            ]}
          />
        )}
      </ListState>
      <Drawer title="Shipment" open={openId !== null} onClose={() => setOpenId(null)} wide>
        {openId && <ShipmentPanel id={openId} onChanged={list.reload} />}
      </Drawer>
    </>
  );
}

export default function ShipmentsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ShipmentsList />
    </Suspense>
  );
}
