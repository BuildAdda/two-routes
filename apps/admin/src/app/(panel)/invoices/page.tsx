'use client';

import { useState } from 'react';
import { DataTable, PageHeader, formatDate, inr } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useToast } from '@/components/feedback';

interface Row {
  _id: string;
  number: string;
  issuedAt: string;
  billTo?: { name?: string; email?: string };
  subtotalINR: number;
  gstINR: number;
  totalINR: number;
  currency: string;
  shipment?: { code: string } | null;
  emailedAt?: string;
}

export default function InvoicesPage() {
  const { can } = useStaff();
  const list = useList<Row>('/admin/invoices');
  const toast = useToast();
  const [sending, setSending] = useState<string | null>(null);
  if (!can('invoices')) return <Denied />;

  async function resend(id: string) {
    if (sending) return;
    setSending(id);
    try {
      await api(`/admin/invoices/${id}/resend`, { method: 'POST' });
      toast.success('Invoice email queued');
      list.reload();
    } catch (err) {
      console.error('[admin] invoice resend failed', { id }, err);
      toast.error(errorMessage(err));
    } finally {
      setSending(null);
    }
  }

  return (
    <>
      <PageHeader
        title="GST invoices"
        subtitle="Invoice numbering is automatic per financial year (TR/2026-27/000001)."
      />
      <Toolbar
        {...list.toolbar}
        placeholder="Invoice number, name or email"
        dateLabel="Issued"
        sorts={[
          ['', 'Newest first'],
          ['date', 'Oldest first'],
          ['-total', 'Highest total'],
          ['number', 'Invoice number'],
        ]}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            sort={list.sort}
            onSort={list.setSort}
            columns={[
              {
                key: 'no',
                label: 'Invoice',
                sort: 'number',
                render: (r) => <span className="font-mono text-sm">{r.number}</span>,
              },
              {
                key: 'date',
                label: 'Date',
                sort: 'date',
                sortDesc: true,
                render: (r) => formatDate(r.issuedAt),
              },
              { key: 'cust', label: 'Customer', render: (r) => r.billTo?.name ?? '-' },
              { key: 'ship', label: 'Shipment', render: (r) => r.shipment?.code ?? '-' },
              { key: 'tax', label: 'Taxable', render: (r) => inr(r.subtotalINR) },
              { key: 'gst', label: 'GST', sort: 'gst', sortDesc: true, render: (r) => inr(r.gstINR) },
              { key: 'total', label: 'Total', sort: 'total', sortDesc: true, render: (r) => inr(r.totalINR) },
              {
                key: 'act',
                label: '',
                render: (r) => (
                  <span className="inline-flex gap-3 text-sm">
                    <a href={`/api/admin/invoices/${r._id}/pdf`} className="font-medium text-teal">
                      PDF
                    </a>
                    <button
                      type="button"
                      className="font-medium text-navy disabled:opacity-50"
                      disabled={sending !== null}
                      onClick={() => void resend(r._id)}
                    >
                      {sending === r._id ? 'Sending…' : 'Resend'}
                    </button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </ListState>
    </>
  );
}
