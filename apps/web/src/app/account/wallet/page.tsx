'use client';

import { useState } from 'react';
import { walletTopupSchema, type Paginated } from '@tworoutes/shared';
import { Alert, Button, Card, DataTable, Input, Loading, PageHeader, Pagination, cn, formatDate } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { validateForm } from '@/lib/validation';
import { Money } from '@/components/Currency';
import { LoadError } from '@/components/LoadError';
import { GATEWAY_LABELS, completeCheckout, completeTestPayment, enabledGateways, type Gateway } from '@/lib/checkout';
import { useApi } from '@/lib/useApi';
import { usePublicSettings } from '@/lib/usePublicSettings';
import type { CheckoutResult } from '@/lib/types';
import { useUser } from '../AccountShell';

/** Same limits the API applies to top-ups. */
const AMOUNT_SCHEMA = walletTopupSchema.pick({ amountINR: true });

interface Txn {
  _id: string;
  type: 'credit' | 'debit';
  amountINR: number;
  balanceAfterINR: number;
  reason: string;
  createdAt: string;
}

export default function WalletPage() {
  const me = useUser();
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<Paginated<Txn> & { balanceINR: number }>(`/me/wallet?page=${page}`);
  const settings = usePublicSettings();
  const gateways = enabledGateways(settings.data?.payments);
  const [picked, setPicked] = useState<Gateway | null>(null);
  const [amount, setAmount] = useState('1000');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [amountError, setAmountError] = useState<string | undefined>();

  const gateway: Gateway | undefined = picked && gateways.includes(picked) ? picked : gateways[0];

  async function topup() {
    if (!gateway) {
      setMsg({ tone: 'error', text: 'Online payment is not available right now. Please try again later or contact support.' });
      return;
    }
    const check = validateForm(AMOUNT_SCHEMA, { amountINR: amount.trim() });
    if (!check.ok) {
      setAmountError('Enter a whole amount between ₹100 and ₹5,00,000.');
      return;
    }
    setAmountError(undefined);
    setBusy(true);
    setMsg(null);
    try {
      const result = await api<CheckoutResult>('/me/wallet/topup', { body: { amountINR: check.data.amountINR, gateway } });
      const status = await completeCheckout(result, { name: me.name, email: me.email, phone: me.phone });
      let outcome = status.outcome;
      if (outcome === 'test') outcome = window.confirm(`Test mode: add ₹${amount} to the wallet?`) ? await completeTestPayment(result.paymentId, 'success') : 'cancelled';
      if (outcome === 'paid') {
        setMsg({ tone: 'success', text: 'Money added to your wallet.' });
        reload();
      } else if (outcome === 'failed') setMsg({ tone: 'error', text: status.message ?? 'Payment failed. Please try again.' });
      else if (outcome === 'cancelled' || outcome === 'pending') setMsg({ tone: 'info', text: status.message ?? 'Payment cancelled.' });
    } catch (err) {
      console.error('Wallet top-up failed', { gateway, err });
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Wallet" subtitle="Pay shipments instantly, get refunds and weight differences back here." />
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <Card>
          <p className="text-sm text-ink-mute">Balance</p>
          <p className="mt-1 text-3xl font-bold text-navy">{data ? <Money inr={data.balanceINR ?? 0} /> : '—'}</p>
          <div className="mt-6 space-y-3">
            <div className="flex flex-wrap gap-2">
              {['500', '1000', '2500', '5000'].map((v) => (
                <button key={v} type="button" onClick={() => setAmount(v)} className={cn('min-h-[44px] rounded-full border px-4 text-sm', amount === v ? 'border-navy bg-navy text-white' : 'border-line')}>
                  ₹{Number(v).toLocaleString('en-IN')}
                </button>
              ))}
            </div>
            <Input name="amount" label="Amount (₹)" type="number" inputMode="numeric" min={100} max={500000} value={amount} onChange={(e) => setAmount(e.target.value)} error={amountError} />
            {gateways.length > 1 && (
              <fieldset className="space-y-1 text-sm">
                <legend className="mb-1 font-medium text-ink">Pay with</legend>
                {gateways.map((g) => (
                  <label key={g} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                    <input type="radio" name="gateway" checked={gateway === g} onChange={() => setPicked(g)} className="h-5 w-5 text-teal" />
                    {GATEWAY_LABELS[g]}
                  </label>
                ))}
              </fieldset>
            )}
            {!settings.loading && gateways.length === 0 && <Alert tone="info">Online top-up is not available right now.</Alert>}
            {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            <Button block loading={busy} onClick={topup} disabled={!gateway}>
              Add money
            </Button>
          </div>
        </Card>
        <div>
          {loading && !data && <Loading />}
          {error && <LoadError message={error} onRetry={reload} />}
          {data && (
            <>
              <DataTable
                rows={data.items ?? []}
                empty="No wallet transactions yet"
                columns={[
                  { key: 'date', label: 'Date', render: (t) => formatDate(t.createdAt, true) },
                  { key: 'reason', label: 'Details', render: (t) => t.reason },
                  {
                    key: 'amount',
                    label: 'Amount',
                    render: (t) => (
                      <span className={t.type === 'credit' ? 'font-medium text-teal' : 'text-ink'}>
                        {t.type === 'credit' ? '+' : '−'}₹{(t.amountINR ?? 0).toLocaleString('en-IN')}
                      </span>
                    ),
                  },
                  { key: 'bal', label: 'Balance', render: (t) => `₹${(t.balanceAfterINR ?? 0).toLocaleString('en-IN')}` },
                ]}
              />
              <Pagination page={data.page} pages={data.pages} onChange={setPage} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
