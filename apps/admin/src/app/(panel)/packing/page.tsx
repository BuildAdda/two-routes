'use client';

import { useState } from 'react';
import { DataTable, PageHeader, StatusBadge, formatDate } from '@tworoutes/ui';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { ShipmentPanel } from '@/components/ShipmentPanel';
import { useStaff } from '@/components/AdminShell';

interface Row {
  _id: string;
  code: string;
  status: string;
  service: string;
  parcels?: string[];
  user?: { name: string; suiteId: string };
  paidAt?: string;
  updatedAt: string;
}

export default function PackingPage() {
  const { can } = useStaff();
  const list = useList<Row>('/admin/shipments', 'paid,packing');
  const [openId, setOpenId] = useState<string | null>(null);
  if (!can('packing')) return <Denied />;

  return (
    <>
      <PageHeader
        title="Consolidation & packing"
        subtitle="Paid shipments waiting to be combined, packed and weighed."
      />
      <Toolbar
        {...list.toolbar}
        placeholder="Search shipment code"
        dateLabel="Created"
        sorts={[
          ['', 'Recently updated'],
          ['paid', 'Paid earliest (do first)'],
          ['-paid', 'Paid latest'],
        ]}
        statuses={[
          ['paid,packing', 'To do'],
          ['paid', 'Not started'],
          ['packing', 'In progress'],
          ['ready', 'Packed'],
        ]}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            empty="Nothing to pack right now"
            sort={list.sort}
            onSort={list.setSort}
            onRowClick={(r) => setOpenId(r._id)}
            columns={[
              {
                key: 'code',
                label: 'Shipment',
                sort: 'code',
                render: (r) => <span className="font-medium text-navy">{r.code}</span>,
              },
              {
                key: 'cust',
                label: 'Customer',
                render: (r) => `${r.user?.name ?? ''} (${r.user?.suiteId ?? ''})`,
              },
              { key: 'parcels', label: 'Parcels', render: (r) => r.parcels?.length ?? 0 },
              {
                key: 'service',
                label: 'Service',
                render: (r) => <span className="capitalize">{r.service}</span>,
              },
              { key: 'paid', label: 'Paid', sort: 'paid', render: (r) => formatDate(r.paidAt, true) },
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
      <Drawer title="Packing" open={openId !== null} onClose={() => setOpenId(null)} wide>
        {openId && <ShipmentPanel id={openId} onChanged={list.reload} />}
      </Drawer>
    </>
  );
}
