'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Alert, Button, Card, Loading, PageHeader, StatusBadge, cn, formatDate } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { isObjectId } from '@/lib/validation';
import { Money, useCurrency } from '@/components/Currency';
import { LoadError } from '@/components/LoadError';
import { GATEWAY_LABELS, completeCheckout, completeTestPayment, enabledGateways } from '@/lib/checkout';
import { useApi } from '@/lib/useApi';
import { usePublicSettings } from '@/lib/usePublicSettings';
import type { CheckoutResult, Shipment } from '@/lib/types';
import { useUser } from '../../AccountShell';

const TIMELINE = ['awaiting_payment', 'paid', 'packing', 'ready', 'shipped', 'in_transit', 'out_for_delivery', 'delivered'];
const LABELS: Record<string, string> = {
  awaiting_payment: 'Payment',
  paid: 'Paid',
  packing: 'Packing',
  ready: 'Packed',
  shipped: 'Shipped',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
};

export default function ShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const me = useUser();
  const { currency } = useCurrency();
  const validId = isObjectId(id);
  const { data: s, error, loading, reload } = useApi<Shipment>(validId ? `/me/shipments/${id}` : null);
  const settings = usePublicSettings();
  const gateways = enabledGateways(settings.data?.payments);
  const [paying, setPaying] = useState(false);
  const wallet = useApi<{ balanceINR: number }>('/me/wallet?page=1&limit=1');
  const [picked, setGateway] = useState<'wallet' | 'razorpay' | 'stripe' | 'mock' | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [payInfo, setPayInfo] = useState<string | null>(null);
  const [testPayment, setTestPayment] = useState<CheckoutResult | null>(null);
  const [notice, setNotice] = useState<string | null>(search.get('payment') === 'success' ? 'Payment received. Thank you!' : null);

  if (!validId) return <Alert tone="error">Shipment not found. Please open it from your shipments list.</Alert>;
  if (loading && !s) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!s) return <Alert tone="error">Shipment not found</Alert>;
  const events = Array.isArray(s.events) ? [...s.events].reverse() : [];
  const priceLines = s.price?.lines ?? [];

  const due = s.status === 'awaiting_payment' ? (s.price?.totalINR ?? 0) : (s.price?.balanceDueINR ?? 0);
  const currentIndex = TIMELINE.indexOf(s.status);
  const needsCustoms = ['draft', 'awaiting_payment'].includes(s.status) && !s.customs?.submittedAt;
  const walletBalance = wallet.data?.balanceINR;
  // Pre-select the wallet only when it covers the amount; otherwise the first online method.
  const gateway = picked ?? (walletBalance !== undefined && walletBalance < due && gateways[0] ? gateways[0] : 'wallet');

  async function pay() {
    setPaying(true);
    setPayError(null);
    setPayInfo(null);
    try {
      const result = await api<CheckoutResult>(`/me/shipments/${id}/pay`, { body: { gateway, currency: gateway === 'stripe' ? 'USD' : gateway === 'razorpay' ? 'INR' : currency } });
      const status = await completeCheckout(result, { name: me.name, email: me.email, phone: me.phone });
      if (status.outcome === 'test') setTestPayment(result);
      if (status.outcome === 'paid') {
        setNotice('Payment received. Thank you!');
        reload();
        wallet.reload();
      }
      if (status.outcome === 'failed') setPayError(status.message ?? 'Payment failed. Please try again or use another method.');
      if (status.outcome === 'cancelled' || status.outcome === 'pending') setPayInfo(status.message ?? null);
      if (status.outcome === 'pending') reload();
    } catch (err) {
      console.error('Shipment payment failed', { shipment: id, gateway, err });
      setPayError(errorMessage(err));
    } finally {
      setPaying(false);
    }
  }

  async function finishTest(outcome: 'success' | 'failure') {
    if (!testPayment) return;
    try {
      const result = await completeTestPayment(testPayment.paymentId, outcome);
      setTestPayment(null);
      if (result === 'paid') {
        setNotice('Test payment successful.');
        reload();
        wallet.reload();
      } else setPayError('Test payment failed.');
    } catch (err) {
      console.error('Test payment failed', err);
      setPayError(errorMessage(err));
    }
  }

  async function cancel() {
    if (!window.confirm('Cancel this shipment request? Your parcels go back to the locker.')) return;
    try {
      await api(`/me/shipments/${id}/cancel`, { method: 'POST' });
      reload();
    } catch (err) {
      console.error('Cancel shipment failed', { shipment: id, err });
      setPayError(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title={`Shipment ${s.code}`}
        subtitle={`Created ${formatDate(s.createdAt)} · ${s.service} service`}
        actions={<StatusBadge status={s.status} className="text-sm" />}
      />
      {notice && (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {s.status !== 'cancelled' && s.status !== 'draft' && (
            <Card>
              <h2 className="mb-4 font-semibold text-navy">Tracking</h2>
              <ol className="grid grid-cols-4 gap-y-4 sm:grid-cols-8" aria-label="Progress">
                {TIMELINE.map((step, i) => (
                  <li key={step} className="flex flex-col items-center text-center">
                    <span className={cn('h-3 w-3 rounded-full', i <= currentIndex ? 'bg-teal' : 'bg-line')} aria-hidden="true" />
                    <span className={cn('mt-1 text-legal leading-tight', i === currentIndex ? 'font-semibold text-navy' : 'text-ink-mute')}>{LABELS[step]}</span>
                  </li>
                ))}
              </ol>
              {s.trackingNumber && (
                <p className="mt-4 rounded-xl bg-surface px-4 py-3 text-sm">
                  {s.carrier} AWB: <b className="font-mono">{s.trackingNumber}</b>
                </p>
              )}
            </Card>
          )}

          <Card>
            <h2 className="mb-3 font-semibold text-navy">History</h2>
            <ol className="space-y-3 border-l-2 border-line pl-4">
              {events.map((e, i) => (
                <li key={`${e.at}-${i}`} className="text-sm">
                  <p className="font-medium capitalize text-navy">{(e.status ?? '').replace(/_/g, ' ')}</p>
                  {e.note && <p className="text-ink-soft">{e.note}</p>}
                  <p className="text-sm text-ink-mute">{formatDate(e.at, true)}</p>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <h2 className="mb-2 font-semibold text-navy">Delivery address</h2>
            <p className="text-sm text-ink-soft">
              {s.address?.fullName}
              <br />
              {s.address?.line1} {s.address?.line2}
              <br />
              {s.address?.city}, {s.address?.state} {s.address?.postalCode}, {s.address?.country}
            </p>
          </Card>
        </div>

        <aside className="h-fit space-y-4 lg:sticky lg:top-20">
          <Card>
            <h2 className="font-semibold text-navy">Price</h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              {priceLines.map((l) => (
                <div key={l.key} className="flex justify-between gap-3">
                  <dt className="text-ink-soft">{l.label}</dt>
                  <dd>
                    <Money inr={l.amountINR} showInfo={false} />
                  </dd>
                </div>
              ))}
              <div className="flex justify-between gap-3">
                <dt className="text-ink-soft">GST</dt>
                <dd>
                  <Money inr={s.price?.gstINR ?? 0} showInfo={false} />
                </dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-line pt-2 text-base font-bold text-navy">
                <dt>Total</dt>
                <dd>
                  <Money inr={s.price?.totalINR ?? 0} />
                </dd>
              </div>
            </dl>
            {s.price?.dutyEstimateINR ? (
              <p className="mt-2 text-sm text-ink-mute">
                Estimated import duty (paid by receiver): <Money inr={s.price.dutyEstimateINR} showInfo={false} />
              </p>
            ) : null}
            <p className="mt-2 text-sm text-ink-mute">{s.price?.finalised ? 'Final price after packing.' : 'Estimate. Confirmed after packing.'}</p>
          </Card>

          {needsCustoms && (
            <Card>
              <p className="text-sm text-ink-soft">Next step: tell customs what is inside.</p>
              <Link href={`/account/shipments/${id}/customs`} className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-full bg-navy font-semibold text-white hover:bg-navy-600">
                Fill customs form
              </Link>
            </Card>
          )}

          {!needsCustoms && due > 0 && (
            <Card>
              <h2 className="font-semibold text-navy">{s.status === 'awaiting_payment' ? 'Pay now' : 'Balance due'}</h2>
              <p className="mt-1 text-2xl font-bold text-navy">
                <Money inr={due} />
              </p>
              <fieldset className="mt-3 space-y-1 text-sm">
                <legend className="sr-only">Payment method</legend>
                {(['wallet', ...gateways] as const).map((value) => (
                  <label key={value} className="flex min-h-[44px] cursor-pointer items-center gap-3">
                    <input type="radio" name="gateway" value={value} checked={gateway === value} onChange={() => setGateway(value)} className="h-5 w-5 text-teal" />
                    {GATEWAY_LABELS[value]}
                    {value === 'wallet' && walletBalance !== undefined && (
                      <span className="text-ink-mute">
                        (balance <Money inr={walletBalance} />)
                      </span>
                    )}
                  </label>
                ))}
              </fieldset>
              {settings.error && <p className="mt-2 text-sm text-ink-mute">Online payment options could not be loaded. You can pay from your wallet or refresh the page.</p>}
              {!settings.loading && gateways.length === 0 && !settings.error && (
                <p className="mt-2 text-sm text-ink-mute">Online payment is not switched on yet. Please pay from your wallet or contact support.</p>
              )}
              {payError && (
                <div className="mt-3">
                  <Alert tone="error">{payError}</Alert>
                </div>
              )}
              {payInfo && (
                <div className="mt-3">
                  <Alert tone="info">{payInfo}</Alert>
                </div>
              )}
              <Button block size="lg" variant="accent" className="mt-4" loading={paying} onClick={pay}>
                Pay securely
              </Button>
              <p className="mt-2 text-center text-sm text-ink-mute">The exchange rate is locked for 30 minutes.</p>
            </Card>
          )}

          {needsCustoms && (
            <Button variant="ghost" block onClick={cancel}>
              Cancel shipment
            </Button>
          )}
          {s.status === 'awaiting_payment' && (
            <div className="flex gap-2">
              <Link href={`/account/shipments/${id}/customs`} className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-line bg-white px-3 text-center text-sm font-medium text-navy">
                Edit customs
              </Link>
              <Button variant="ghost" className="flex-1" onClick={cancel}>
                Cancel
              </Button>
            </div>
          )}
        </aside>
      </div>

      {testPayment && (
        <div role="dialog" aria-modal="true" aria-label="Test payment" className="fixed inset-0 z-modal flex items-end justify-center bg-navy/50 p-4 sm:items-center">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6">
            <h2 className="text-lg font-bold text-navy">Test payment</h2>
            <p className="mt-1 text-sm text-ink-mute">
              Payment mode is set to <b>mock</b>. No real money is charged. Amount: {testPayment.currency} {testPayment.amount}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => finishTest('failure')}>
                Fail
              </Button>
              <Button onClick={() => finishTest('success')}>Succeed</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
