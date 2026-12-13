'use client';

import { ApiClientError, api, errorMessage } from '@tworoutes/ui/api';
import type { CheckoutResult } from './types';

interface RazorpayFailure {
  error?: { code?: string; description?: string; reason?: string; source?: string; step?: string; metadata?: { payment_id?: string; order_id?: string } };
}
interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', cb: (res: RazorpayFailure) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loading: Promise<void> | null = null;

/** Loads checkout.js once; a failed load can be retried (the broken tag is removed). */
function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    const timer = window.setTimeout(() => fail(new Error('Razorpay took too long to load. Please check your connection and try again.')), 15_000);
    function fail(err: Error) {
      window.clearTimeout(timer);
      script.remove();
      loading = null;
      reject(err);
    }
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.Razorpay) resolve();
      else fail(new Error('Razorpay could not start. Please try again.'));
    };
    script.onerror = () => fail(new Error('Could not load Razorpay. Please check your connection (or ad blocker) and try again.'));
    document.body.appendChild(script);
  });
  return loading;
}

export type CheckoutOutcome = 'paid' | 'failed' | 'cancelled' | 'redirecting' | 'test' | 'pending';
export interface CheckoutStatus {
  outcome: CheckoutOutcome;
  /** Customer-friendly explanation for failed / cancelled / pending. */
  message?: string;
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** After a verify problem, ask the API whether the webhook already marked the payment paid. */
async function pollStatus(paymentId: string, attempts = 5): Promise<string | null> {
  for (let i = 0; i < attempts; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop -- sequential polling is intended
      const res = await api<{ status?: string } | null>(`/payments/${encodeURIComponent(paymentId)}/status`);
      if (res?.status === 'paid' || res?.status === 'failed') return res.status;
    } catch (err) {
      console.warn('Payment status check failed', { paymentId, attempt: i + 1, err });
    }
    // eslint-disable-next-line no-await-in-loop -- back-off between polls
    await sleep(1500 * (i + 1));
  }
  return null;
}

async function verifyRazorpay(paymentId: string, body: Record<string, string>): Promise<CheckoutStatus> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop -- retry only network errors
      await api('/payments/razorpay/verify', { body });
      return { outcome: 'paid' };
    } catch (err) {
      console.error('Razorpay verification failed', { paymentId, attempt, err });
      const network = err instanceof ApiClientError && (err.status === 0 || err.status >= 500);
      if (!network) {
        // Signature mismatch etc. The webhook may still confirm a genuine payment.
        // eslint-disable-next-line no-await-in-loop -- returns right after
        const status = await pollStatus(paymentId, 2);
        if (status === 'paid') return { outcome: 'paid' };
        return { outcome: 'failed', message: `${errorMessage(err)} If money was taken from your account it will be refunded automatically, or contact support.` };
      }
      // eslint-disable-next-line no-await-in-loop -- back-off before retry
      await sleep(1000 * attempt);
    }
  }
  const status = await pollStatus(paymentId);
  if (status === 'paid') return { outcome: 'paid' };
  return {
    outcome: 'pending',
    message: 'Your payment went through but we could not confirm it yet (connection problem). Please refresh in a minute — do not pay again.',
  };
}

function failureMessage(res: RazorpayFailure | null): string {
  const e = res?.error;
  if (!e) return 'Payment failed. Please try again or use another method.';
  const reason = e.description || e.reason?.replace(/_/g, ' ');
  return `Payment failed${reason ? `: ${reason}` : ''}. No money was taken — please try again or use another method.`;
}

/**
 * Completes a payment started on the API:
 * wallet → already paid · razorpay → popup (with built-in retry) + signature verify ·
 * stripe → redirect · mock → caller shows the test dialog.
 */
export async function completeCheckout(result: CheckoutResult, prefill: { name: string; email: string; phone: string }): Promise<CheckoutStatus> {
  if (!result?.paymentId) {
    console.error('Checkout response without a payment id', result);
    throw new Error('Payment could not start. Please try again.');
  }
  if (result.status === 'paid') return { outcome: 'paid' };
  if (result.gateway === 'mock') return { outcome: 'test' };
  if (result.gateway === 'stripe') {
    if (!result.redirectUrl) throw new Error('Card payment could not start. Please try again.');
    window.location.assign(result.redirectUrl);
    return { outcome: 'redirecting' };
  }
  if (result.gateway === 'razorpay') {
    const rp = result.razorpay;
    const amountPaise = rp?.amount ?? Math.round(result.amount * 100);
    if (!rp?.orderId || !rp.keyId || !Number.isFinite(amountPaise)) throw new Error('UPI / card payment could not start. Please try again.');
    await loadRazorpay();
    const Razorpay = window.Razorpay;
    if (!Razorpay) throw new Error('Razorpay is not available. Please try again.');
    return new Promise<CheckoutStatus>((resolve) => {
      let lastFailure: RazorpayFailure | null = null;
      let settled = false;
      const done = (status: CheckoutStatus) => {
        if (settled) return;
        settled = true;
        resolve(status);
      };
      const checkout = new Razorpay({
        key: rp.keyId,
        order_id: rp.orderId,
        // The order decides the real amount; prefer the API's paise/INR values over the display amount.
        amount: amountPaise,
        currency: rp.currency ?? 'INR',
        name: 'TwoRoutes',
        description: 'Shipping payment',
        prefill: { name: prefill.name, email: prefill.email, contact: prefill.phone },
        notes: { paymentId: result.paymentId },
        theme: { color: '#0b2545' },
        // Razorpay shows its own "retry" screen after a failed attempt.
        retry: { enabled: true, max_count: 3 },
        handler: (res: Record<string, string>) => {
          verifyRazorpay(result.paymentId, res)
            .then(done)
            .catch((err: unknown) => {
              console.error('Razorpay verify crashed', err);
              done({ outcome: 'pending', message: 'We could not confirm your payment yet. Please refresh in a minute — do not pay again.' });
            });
        },
        modal: {
          confirm_close: true,
          ondismiss: () => (lastFailure ? done({ outcome: 'failed', message: failureMessage(lastFailure) }) : done({ outcome: 'cancelled', message: 'Payment cancelled. You can pay any time from this page.' })),
        },
      });
      checkout.on('payment.failed', (res) => {
        // Keep the popup open so the customer can retry; report only if they close it.
        lastFailure = res;
        console.warn('Razorpay attempt failed', { paymentId: result.paymentId, code: res?.error?.code, reason: res?.error?.reason });
      });
      checkout.open();
    });
  }
  throw new Error('This payment method is not available');
}

export async function completeTestPayment(paymentId: string, outcome: 'success' | 'failure'): Promise<CheckoutOutcome> {
  const res = await api<{ status?: string } | null>(`/payments/mock/${encodeURIComponent(paymentId)}/complete`, { body: { outcome } });
  return res?.status === 'paid' ? 'paid' : 'failed';
}

/** Which gateways the customer may use, from /public/settings → payments. */
export type Gateway = 'razorpay' | 'stripe' | 'mock';
export function enabledGateways(payments: { mock?: boolean; razorpay?: boolean; stripe?: boolean } | null | undefined): Gateway[] {
  const out: Gateway[] = [];
  if (payments?.razorpay) out.push('razorpay');
  if (payments?.stripe) out.push('stripe');
  if (payments?.mock) out.push('mock');
  return out;
}

export const GATEWAY_LABELS: Record<Gateway | 'wallet', string> = {
  razorpay: 'UPI / cards / net banking (₹, Razorpay)',
  stripe: 'International card ($)',
  mock: 'Test payment (development)',
  wallet: 'TwoRoutes wallet',
};
