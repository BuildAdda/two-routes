import express, { Router } from 'express';
import { Payment } from '@tworoutes/db';
import { objectId } from '@tworoutes/shared';
import { z } from 'zod';
import { isMockPayments } from '../../config/env';
import { AppError, asyncHandler, ok } from '../../lib/http';
import { logger } from '../../lib/logger';
import { currentUser, requireAuth } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';
import { razorpayVerifyCheckout, razorpayVerifyWebhook, stripeVerifyWebhook } from './gateways';
import { confirmRazorpayPayment, markFailed, markPaid, updateRefundStatus } from './payment.service';
import { redis } from '../../lib/redis';

/** Customer-side callbacks (JSON body). */
export const paymentRouter = Router();

const mockCompleteSchema = z.object({ outcome: z.enum(['success', 'failure']).default('success') });
const razorpayVerifySchema = z.object({
  razorpay_order_id: z.string().min(5).max(100),
  razorpay_payment_id: z.string().min(5).max(100),
  razorpay_signature: z.string().min(10).max(200),
});

paymentRouter.post(
  '/mock/:id/complete',
  requireAuth,
  validId(),
  validate(mockCompleteSchema),
  asyncHandler(async (req, res) => {
    if (!isMockPayments) throw AppError.forbidden('Test payments are disabled');
    const payment = await Payment.findOne({ _id: req.params.id, user: currentUser(req).id, gateway: 'mock' }).lean();
    if (!payment) throw AppError.notFound('Payment');
    const { outcome } = req.body as z.infer<typeof mockCompleteSchema>;
    if (outcome === 'failure') {
      await markFailed(String(payment._id), 'Test failure');
      return ok(res, { status: 'failed' });
    }
    const updated = await markPaid(String(payment._id), `mock_${Date.now()}`);
    ok(res, { status: updated?.status ?? 'paid' });
  }),
);

paymentRouter.post(
  '/razorpay/verify',
  requireAuth,
  validate(razorpayVerifySchema),
  asyncHandler(async (req, res) => {
    const b = req.body as z.infer<typeof razorpayVerifySchema>;
    if (!razorpayVerifyCheckout(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
      throw AppError.badRequest('Payment signature mismatch');
    }
    const payment = await Payment.findOne({ gatewayOrderId: b.razorpay_order_id, user: currentUser(req).id, gateway: 'razorpay' }).lean();
    if (!payment) throw AppError.notFound('Payment');
    if (payment.status === 'paid' || payment.status.includes('refunded')) return ok(res, { status: payment.status });
    // Signature proves the pair; we still check amount/currency with Razorpay and capture if needed.
    const status = await confirmRazorpayPayment(payment, b.razorpay_payment_id);
    ok(res, { status });
  }),
);

paymentRouter.get(
  '/:id/status',
  requireAuth,
  validId(),
  asyncHandler(async (req, res) => {
    const payment = await Payment.findOne({ _id: req.params.id, user: currentUser(req).id }).select('status amount currency').lean();
    if (!payment) throw AppError.notFound('Payment');
    ok(res, payment);
  }),
);

/** Gateway webhooks: need the raw body for signature checks, so mounted before express.json(). */
export const webhookRouter = Router();
const raw = express.raw({ type: '*/*', limit: '1mb' });

/** Razorpay retries webhooks; each event id is processed once (7 days memory). */
async function firstDelivery(eventId: string | undefined): Promise<boolean> {
  if (!eventId) return true;
  try {
    return (await redis.set(`webhook:razorpay:${eventId}`, '1', 'EX', 7 * 24 * 3600, 'NX')) === 'OK';
  } catch (err) {
    // Redis down: process anyway (handlers are idempotent).
    logger.warn({ err, eventId }, 'Webhook de-duplication unavailable');
    return true;
  }
}

interface RazorpayWebhook {
  event: string;
  payload?: {
    payment?: { entity?: { id: string; order_id: string; amount: number; currency: string; status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed'; error_description?: string } };
    refund?: { entity?: { id: string; status: string } };
  };
}

webhookRouter.post(
  '/razorpay',
  raw,
  asyncHandler(async (req, res) => {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !razorpayVerifyWebhook(body, req.header('x-razorpay-signature'))) throw AppError.unauthorized('Bad signature');
    let event: RazorpayWebhook;
    try {
      event = JSON.parse(body.toString('utf8')) as RazorpayWebhook;
    } catch (err) {
      logger.warn({ err }, 'Razorpay webhook body is not JSON');
      throw AppError.badRequest('Invalid JSON');
    }
    const eventId = req.header('x-razorpay-event-id');
    if (!(await firstDelivery(eventId))) return ok(res, { received: true, duplicate: true });

    try {
      const entity = event.payload?.payment?.entity;
      if (entity && ['payment.captured', 'payment.authorized', 'order.paid'].includes(event.event)) {
        const payment = await Payment.findOne({ gatewayOrderId: entity.order_id, gateway: 'razorpay' }).lean();
        if (payment && !['paid', 'refunded', 'partially_refunded'].includes(payment.status)) {
          await confirmRazorpayPayment(payment, entity.id, entity);
        }
      } else if (entity && event.event === 'payment.failed') {
        const payment = await Payment.findOne({ gatewayOrderId: entity.order_id, gateway: 'razorpay' }).select('_id').lean();
        if (payment) await markFailed(String(payment._id), entity.error_description ?? 'Failed');
      } else if (event.payload?.refund?.entity && event.event.startsWith('refund.')) {
        const refund = event.payload.refund.entity;
        await updateRefundStatus(refund.id, refund.status);
      } else {
        logger.debug({ event: event.event }, 'Razorpay event ignored');
      }
    } catch (err) {
      if (err instanceof AppError && err.status < 500) {
        // Data problem (e.g. amount mismatch): retrying will not help; already logged for staff.
        logger.error({ err, event: event.event, eventId }, 'Razorpay webhook rejected');
        return ok(res, { received: true, accepted: false });
      }
      // Let Razorpay retry: forget the event id so the retry is processed.
      if (eventId) await redis.del(`webhook:razorpay:${eventId}`).catch((delErr: unknown) => logger.warn({ err: delErr }, 'Could not clear webhook id'));
      throw err;
    }
    ok(res, { received: true });
  }),
);

interface StripeWebhook {
  type?: string;
  data?: { object?: { client_reference_id?: string; payment_intent?: string } };
}

webhookRouter.post(
  '/stripe',
  raw,
  asyncHandler(async (req, res) => {
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !stripeVerifyWebhook(body, req.header('stripe-signature'))) throw AppError.unauthorized('Bad signature');
    let event: StripeWebhook;
    try {
      event = JSON.parse(body.toString('utf8')) as StripeWebhook;
    } catch (err) {
      logger.warn({ err }, 'Stripe webhook body is not JSON');
      throw AppError.badRequest('Invalid JSON');
    }
    const ref = event.data?.object?.client_reference_id;
    // client_reference_id is our Payment id; anything else is not one of our checkouts.
    const paymentId = ref && objectId.safeParse(ref).success ? ref : undefined;
    if (ref && !paymentId) logger.warn({ type: event.type, ref }, 'Stripe event with unknown client_reference_id');
    if (paymentId && event.type === 'checkout.session.completed') {
      await markPaid(paymentId, event.data?.object?.payment_intent);
    } else if (paymentId && event.type === 'checkout.session.expired') {
      await markFailed(paymentId, 'Checkout expired');
    } else {
      logger.debug({ type: event.type }, 'Stripe event ignored');
    }
    ok(res, { received: true });
  }),
);
