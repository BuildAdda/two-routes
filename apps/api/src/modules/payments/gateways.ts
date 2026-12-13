// Payment gateway adapters using plain REST calls (no vendor SDK needed).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env';
import { AppError } from '../../lib/http';
import { logger } from '../../lib/logger';

const safeEqual = (a: string, b: string): boolean => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
};
const hmac = (secret: string, data: string | Buffer) => createHmac('sha256', secret).update(data).digest('hex');

// ---------------- Razorpay (INR only: UPI, cards, net banking) ----------------
const RAZORPAY_API = 'https://api.razorpay.com/v1';

/** Rupees → paise (Razorpay amounts are integers in the smallest unit). */
export const toPaise = (rupees: number): number => Math.round(rupees * 100);

async function razorpayRequest<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw AppError.badRequest('Razorpay is not configured');
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  let response: Response;
  try {
    response = await fetch(`${RAZORPAY_API}${path}`, {
      method,
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    logger.error({ err, path }, 'Razorpay request failed');
    throw new AppError(502, 'GATEWAY', 'Could not reach Razorpay. Please try again.');
  }
  const data = (await response.json().catch((err: unknown) => {
    logger.error({ err, path, status: response.status }, 'Razorpay returned invalid JSON');
    return {};
  })) as T & { error?: { description?: string } };
  if (!response.ok) {
    logger.warn({ path, status: response.status, error: data.error }, 'Razorpay API error');
    throw new AppError(502, 'GATEWAY', data.error?.description ?? 'Razorpay request failed');
  }
  return data;
}

export async function razorpayCreateOrder(amountPaise: number, currency: string, receipt: string, notes: Record<string, string> = {}) {
  if (currency !== 'INR') throw AppError.badRequest('Razorpay accepts payments in INR only');
  if (!Number.isInteger(amountPaise) || amountPaise < 100) throw AppError.badRequest('Minimum payment is ₹1');
  const data = await razorpayRequest<{ id?: string }>('POST', '/orders', { amount: amountPaise, currency, receipt: receipt.slice(0, 40), notes });
  if (!data.id) throw new AppError(502, 'GATEWAY', 'Razorpay order failed');
  return { orderId: data.id, keyId: env.RAZORPAY_KEY_ID ?? '', amount: amountPaise, currency };
}

export interface RazorpayPayment {
  id: string;
  order_id?: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
}

export function razorpayFetchPayment(paymentId: string): Promise<RazorpayPayment> {
  return razorpayRequest<RazorpayPayment>('GET', `/payments/${encodeURIComponent(paymentId)}`);
}

/** Captures an authorized payment (needed when auto-capture is off in the Razorpay dashboard). */
export function razorpayCapture(paymentId: string, amountPaise: number, currency = 'INR'): Promise<RazorpayPayment> {
  return razorpayRequest<RazorpayPayment>('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency });
}

/** Full or partial refund to the customer's original method. */
export function razorpayRefund(paymentId: string, amountPaise: number, notes: Record<string, string> = {}, receipt?: string) {
  return razorpayRequest<{ id: string; status: string; amount: number }>('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, {
    amount: amountPaise,
    speed: 'normal',
    notes,
    ...(receipt ? { receipt: receipt.slice(0, 40) } : {}),
  });
}

export function razorpayVerifyCheckout(orderId: string, paymentId: string, signature: string): boolean {
  if (!env.RAZORPAY_KEY_SECRET) return false;
  return safeEqual(hmac(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`), signature);
}

export function razorpayVerifyWebhook(rawBody: Buffer, signature: string | undefined): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signature) return false;
  return safeEqual(hmac(env.RAZORPAY_WEBHOOK_SECRET, rawBody), signature);
}

// ---------------- Stripe (USD cards) ----------------
export async function stripeCreateCheckout(opts: {
  amountMinor: number;
  currency: string;
  name: string;
  paymentId: string;
  successUrl: string;
  cancelUrl: string;
  email: string;
}) {
  if (!env.STRIPE_SECRET_KEY) throw AppError.badRequest('Stripe is not configured');
  const form = new URLSearchParams({
    mode: 'payment',
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    client_reference_id: opts.paymentId,
    customer_email: opts.email,
    'metadata[paymentId]': opts.paymentId,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': opts.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(opts.amountMinor),
    'line_items[0][price_data][product_data][name]': opts.name,
  });
  let response: Response;
  try {
    response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    logger.error({ err }, 'Stripe request failed');
    throw new AppError(502, 'GATEWAY', 'Could not reach Stripe. Please try again.');
  }
  const data = (await response.json().catch((err: unknown) => {
    logger.error({ err, status: response.status }, 'Stripe returned invalid JSON');
    return {};
  })) as { id?: string; url?: string; error?: { message?: string } };
  if (!response.ok || !data.id || !data.url) {
    logger.warn({ status: response.status, error: data.error?.message }, 'Stripe checkout error');
    throw new AppError(502, 'GATEWAY', data.error?.message ?? 'Stripe checkout failed');
  }
  return { sessionId: data.id, url: data.url };
}

/** Stripe-Signature: "t=timestamp,v1=signature". Rejects events older than 5 minutes. */
export function stripeVerifyWebhook(rawBody: Buffer, header: string | undefined): boolean {
  if (!env.STRIPE_WEBHOOK_SECRET || !header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  return safeEqual(hmac(env.STRIPE_WEBHOOK_SECRET, `${t}.${rawBody.toString('utf8')}`), v1);
}
