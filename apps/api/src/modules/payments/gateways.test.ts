import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { razorpayVerifyCheckout, razorpayVerifyWebhook, stripeVerifyWebhook } from './gateways';

const hmac = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');

describe('payment signature checks', () => {
  it('accepts a correct Razorpay checkout signature and rejects a forged one', () => {
    const good = hmac('rzp_test_secret', 'order_1|pay_1');
    expect(razorpayVerifyCheckout('order_1', 'pay_1', good)).toBe(true);
    expect(razorpayVerifyCheckout('order_1', 'pay_2', good)).toBe(false);
    expect(razorpayVerifyCheckout('order_1', 'pay_1', 'short')).toBe(false);
  });

  it('verifies Razorpay webhooks against the raw body', () => {
    const body = Buffer.from('{"event":"payment.captured"}');
    expect(razorpayVerifyWebhook(body, hmac('rzp_webhook_secret', body.toString()))).toBe(true);
    expect(razorpayVerifyWebhook(body, undefined)).toBe(false);
    expect(razorpayVerifyWebhook(Buffer.from('{"event":"tampered"}'), hmac('rzp_webhook_secret', body.toString()))).toBe(false);
  });

  it('verifies Stripe webhooks and rejects old timestamps', () => {
    const body = Buffer.from('{"type":"checkout.session.completed"}');
    const t = Math.floor(Date.now() / 1000);
    const sig = hmac('whsec_test', `${t}.${body.toString()}`);
    expect(stripeVerifyWebhook(body, `t=${t},v1=${sig}`)).toBe(true);
    const old = t - 3600;
    expect(stripeVerifyWebhook(body, `t=${old},v1=${hmac('whsec_test', `${old}.${body.toString()}`)}`)).toBe(false);
    expect(stripeVerifyWebhook(body, 'garbage')).toBe(false);
  });
});

describe('Razorpay REST calls', () => {
  it('converts rupees to integer paise', async () => {
    const { toPaise } = await import('./gateways');
    expect(toPaise(3670)).toBe(367000);
    expect(toPaise(10.005)).toBe(1001);
  });

  it('refunds through POST /payments/:id/refund with the amount in paise', async () => {
    const { vi } = await import('vitest');
    const { env } = await import('../../config/env');
    env.RAZORPAY_KEY_ID = 'rzp_test_key';
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'rfnd_1', status: 'processed', amount: 50000 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { razorpayRefund } = await import('./gateways');
    const refund = await razorpayRefund('pay_1', 50000, { reason: 'test' }, 'rf-1');
    expect(refund.id).toBe('rfnd_1');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.razorpay.com/v1/payments/pay_1/refund');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toMatchObject({ amount: 50000, receipt: 'rf-1' });
    expect(String((init.headers as Record<string, string>).Authorization)).toMatch(/^Basic /);
    vi.unstubAllGlobals();
  });

  it('only creates INR orders', async () => {
    const { razorpayCreateOrder } = await import('./gateways');
    await expect(razorpayCreateOrder(1000, 'USD', 'r')).rejects.toThrow(/INR/);
    await expect(razorpayCreateOrder(10.5, 'INR', 'r')).rejects.toThrow();
  });
});
