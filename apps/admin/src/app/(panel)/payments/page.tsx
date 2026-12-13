'use client';

import { useState, type FormEvent } from 'react';
import { refundSchema } from '@tworoutes/shared';
import {
  Alert,
  Button,
  Checkbox,
  DataTable,
  Input,
  PageHeader,
  StatusBadge,
  formatDate,
  inr,
} from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useToast } from '@/components/feedback';
import { useBusy } from '@/lib/useBusy';
import { FIX_FIELDS_MSG, validateWith } from '@/lib/validate';

interface Row {
  _id: string;
  purpose: string;
  gateway: string;
  currency: string;
  amount: number;
  amountINR: number;
  refundedINR?: number;
  status: string;
  gatewayPaymentId?: string;
  createdAt: string;
  user?: { name: string; email: string; suiteId: string };
  shipment?: { code: string } | null;
}

export default function PaymentsPage() {
  const { can } = useStaff();
  const list = useList<Row>('/admin/payments');
  const [refund, setRefund] = useState<Row | null>(null);
  const { busy, run } = useBusy();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  if (!can('payments')) return <Denied />;

  async function submitRefund(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!refund || busy) return;
    const fd = new FormData(e.currentTarget);
    const amountText = String(fd.get('amount') ?? '').trim();
    const body = {
      amountINR: amountText === '' ? Number.NaN : Number(amountText),
      reason: String(fd.get('reason') ?? '').trim(),
      toWallet: fd.get('toWallet') === 'on',
    };
    const remaining = Math.max((refund.amountINR ?? 0) - (refund.refundedINR ?? 0), 0);
    const found: Record<string, string> = {};
    if (!Number.isFinite(body.amountINR) || body.amountINR <= 0)
      found.amountINR = 'Please enter an amount above 0';
    else if (body.amountINR > remaining) found.amountINR = `You can refund at most ${inr(remaining)}`;
    const schemaErrors = validateWith(refundSchema, body);
    if (schemaErrors?.reason) found.reason = schemaErrors.reason;
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setError(FIX_FIELDS_MSG);
      return;
    }
    setErrors({});
    setError(null);
    try {
      await run(() => api(`/admin/payments/${refund._id}/refund`, { body }));
      toast.success('Refund recorded');
      setRefund(null);
      list.reload();
    } catch (err) {
      console.error('[admin] refund failed', { id: refund._id }, err);
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Payments, refunds & wallet"
        subtitle="Check payments and give refunds. Wallet adjustments are in Customers."
      />
      <Toolbar
        {...list.toolbar}
        placeholder="Gateway order / payment id"
        dateLabel="Created"
        typeLabel="Purpose"
        types={[
          ['', 'Any purpose'],
          ['shipment', 'Shipments'],
          ['wallet_topup', 'Wallet top-ups'],
        ]}
        sorts={[
          ['', 'Newest first'],
          ['date', 'Oldest first'],
          ['-amount', 'Highest amount'],
          ['amount', 'Lowest amount'],
        ]}
        statuses={[
          ['', 'All'],
          ['paid', 'Paid'],
          ['created', 'Pending'],
          ['failed', 'Failed'],
          ['refunded', 'Refunded'],
          ['partially_refunded', 'Part refunded'],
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
                key: 'date',
                label: 'Date',
                sort: 'date',
                sortDesc: true,
                render: (r) => formatDate(r.createdAt, true),
              },
              {
                key: 'cust',
                label: 'Customer',
                render: (r) => `${r.user?.name ?? '-'} (${r.user?.suiteId ?? ''})`,
              },
              {
                key: 'for',
                label: 'For',
                sort: 'purpose',
                render: (r) =>
                  r.purpose === 'wallet_topup' ? 'Wallet top-up' : (r.shipment?.code ?? 'Shipment'),
              },
              {
                key: 'gw',
                label: 'Gateway',
                sort: 'gateway',
                render: (r) => <span className="capitalize">{r.gateway}</span>,
              },
              {
                key: 'amt',
                label: 'Amount',
                sort: 'amount',
                sortDesc: true,
                render: (r) => `${r.currency} ${r.amount} (${inr(r.amountINR)})`,
              },
              { key: 'ref', label: 'Refunded', render: (r) => (r.refundedINR ? inr(r.refundedINR) : '-') },
              {
                key: 'status',
                label: 'Status',
                sort: 'status',
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: 'act',
                label: '',
                render: (r) =>
                  ['paid', 'partially_refunded'].includes(r.status) ? (
                    <button
                      type="button"
                      className="text-sm font-medium text-teal"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRefund(r);
                        setError(null);
                        setErrors({});
                      }}
                    >
                      Refund
                    </button>
                  ) : null,
              },
            ]}
          />
        )}
      </ListState>
      <Drawer title="Refund payment" open={refund !== null} onClose={() => setRefund(null)}>
        {refund && (
          <form key={refund._id} onSubmit={submitRefund} className="space-y-4" noValidate>
            <p className="text-sm">
              Paid {inr(refund.amountINR)} · already refunded {inr(refund.refundedINR ?? 0)}
            </p>
            <Input
              name="amount"
              label="Refund amount ₹"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              defaultValue={Math.max((refund.amountINR ?? 0) - (refund.refundedINR ?? 0), 0)}
              error={errors.amountINR}
              required
            />
            <Input
              name="reason"
              label="Reason"
              maxLength={200}
              error={errors.reason}
              hint="At least 3 characters."
              required
            />
            <Checkbox
              name="toWallet"
              defaultChecked
              label="Refund to TwoRoutes wallet (instant). Untick to record a gateway refund done in the Razorpay/Stripe dashboard."
            />
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" loading={busy}>
              Confirm refund
            </Button>
          </form>
        )}
      </Drawer>
    </>
  );
}
