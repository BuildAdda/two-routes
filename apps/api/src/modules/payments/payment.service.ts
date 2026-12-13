import { Invoice, Payment, Shipment, User, getSetting, nextSequence } from '@tworoutes/db';
import { convertFromINR, type Currency, type PaymentGateway } from '@tworoutes/shared';
import { env, isMockPayments } from '../../config/env';
import { AppError } from '../../lib/http';
import { logger } from '../../lib/logger';
import { notifyUser } from '../../lib/notify';
import { getActiveRateCard, getFx } from '../../lib/pricing';
import { sendEmail } from '../../lib/queue';
import { emitToAgents } from '../../lib/realtime';
import { creditWallet, debitWallet } from '../../lib/wallet';
import { transition } from '../shipments/shipment.service';
import { razorpayCapture, razorpayCreateOrder, razorpayFetchPayment, razorpayRefund, stripeCreateCheckout, toPaise, type RazorpayPayment } from './gateways';

type PaymentDocument = InstanceType<typeof Payment>;

export interface CheckoutResult {
  paymentId: string;
  gateway: PaymentGateway;
  status: string;
  amount: number;
  currency: Currency;
  /** amount is in paise; currency is always INR for Razorpay. */
  razorpay?: { orderId: string; keyId: string; amount: number; currency: string };
  redirectUrl?: string;
}

/** Amount still owed on a shipment (first payment, or the difference after packing). */
export function amountDueINR(shipment: { status: string; price?: { totalINR?: number | null; balanceDueINR?: number | null } | null }) {
  if (shipment.status === 'awaiting_payment') return shipment.price?.totalINR ?? 0;
  return shipment.price?.balanceDueINR ?? 0;
}

async function openGateway(
  payment: PaymentDocument,
  user: { email: string },
  label: string,
  returnPath: string,
): Promise<CheckoutResult> {
  const base: CheckoutResult = {
    paymentId: String(payment._id),
    gateway: payment.gateway as PaymentGateway,
    status: payment.status,
    amount: payment.amount,
    currency: payment.currency as Currency,
  };
  const minor = toPaise(payment.amount);

  if (payment.gateway === 'mock') {
    if (!isMockPayments) throw AppError.badRequest('Test payments are disabled');
    return base;
  }
  if (payment.gateway === 'razorpay') {
    const order = await razorpayCreateOrder(minor, payment.currency, String(payment._id), {
      paymentId: String(payment._id),
      purpose: payment.purpose,
    });
    payment.gatewayOrderId = order.orderId;
    await payment.save();
    return { ...base, razorpay: order };
  }
  if (payment.gateway === 'stripe') {
    const session = await stripeCreateCheckout({
      amountMinor: minor,
      currency: payment.currency,
      name: label,
      paymentId: String(payment._id),
      email: user.email,
      successUrl: `${env.WEB_URL}${returnPath}?payment=success`,
      cancelUrl: `${env.WEB_URL}${returnPath}?payment=cancelled`,
    });
    payment.gatewayOrderId = session.sessionId;
    await payment.save();
    return { ...base, redirectUrl: session.url };
  }
  throw AppError.badRequest('Unsupported payment method');
}

/** Opens the gateway; if that fails (not configured, gateway down) the payment row is marked failed, not left open. */
async function startGateway(payment: PaymentDocument, user: { email: string }, label: string, returnPath: string): Promise<CheckoutResult> {
  try {
    return await openGateway(payment, user, label, returnPath);
  } catch (err) {
    const reason = err instanceof AppError ? err.message : 'Could not start the payment';
    logger.warn({ err, paymentId: String(payment._id), gateway: payment.gateway }, 'Payment gateway could not be started');
    await markFailed(String(payment._id), reason);
    throw err;
  }
}

export async function payShipment(userId: string, shipmentId: string, gateway: PaymentGateway, requestedCurrency: Currency) {
  let currency = requestedCurrency;
  const [shipment, user] = await Promise.all([
    Shipment.findOne({ _id: shipmentId, user: userId }),
    User.findById(userId).select('email').lean(),
  ]);
  if (!shipment || !user) throw AppError.notFound('Shipment');
  const dueINR = amountDueINR(shipment);
  if (dueINR <= 0) throw AppError.badRequest('Nothing to pay for this shipment');
  if (!shipment.customs?.submittedAt) throw AppError.badRequest('Please complete the customs declaration first');

  // Wallet is always INR and settles immediately.
  if (gateway === 'wallet') {
    const payment = (await Payment.create({
      user: userId,
      purpose: 'shipment',
      shipment: shipment._id,
      gateway,
      currency: 'INR',
      amount: dueINR,
      amountINR: dueINR,
    })) as PaymentDocument;
    try {
      await debitWallet(userId, dueINR, `Payment for ${shipment.code}`, { payment: payment._id, shipment: shipment._id });
    } catch (err) {
      // Not enough balance (or wallet error): close the payment row instead of leaving it open.
      await markFailed(String(payment._id), err instanceof AppError ? err.message : 'Wallet payment failed');
      throw err;
    }
    await markPaid(String(payment._id), `wallet-${String(payment._id)}`);
    return { paymentId: String(payment._id), gateway, status: 'paid', amount: dueINR, currency: 'INR' as Currency };
  }

  // Razorpay settles in INR only: a USD price shown on the site is charged as the INR amount.
  if (gateway === 'razorpay') currency = 'INR';

  // FX rate is locked for the configured minutes (default 30) at checkout.
  const [fx, fxSettings] = await Promise.all([getFx(), getSetting('fx')]);
  const amount = convertFromINR(dueINR, currency, fx.inrPerUsd, fx.markupPct);
  const payment = (await Payment.create({
    user: userId,
    purpose: 'shipment',
    shipment: shipment._id,
    gateway,
    currency,
    amount,
    amountINR: dueINR,
    fxRate: currency === 'USD' ? fx.inrPerUsd : undefined,
    fxLockedUntil: new Date(Date.now() + fxSettings.lockMinutes * 60_000),
  })) as PaymentDocument;
  return startGateway(payment, user, `TwoRoutes shipment ${shipment.code}`, `/account/shipments/${shipmentId}`);
}

export async function topUpWallet(userId: string, amountINR: number, gateway: PaymentGateway) {
  const [user, fx] = await Promise.all([User.findById(userId).select('email').lean(), getFx()]);
  if (!user) throw AppError.notFound('Customer');
  const currency: Currency = gateway === 'stripe' ? 'USD' : 'INR';
  const payment = (await Payment.create({
    user: userId,
    purpose: 'wallet_topup',
    gateway,
    currency,
    amount: convertFromINR(amountINR, currency, fx.inrPerUsd, fx.markupPct),
    amountINR,
    fxRate: currency === 'USD' ? fx.inrPerUsd : undefined,
  })) as PaymentDocument;
  return startGateway(payment, user, 'TwoRoutes wallet top-up', '/account/wallet');
}

function financialYear(date: Date): string {
  const y = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

export async function createInvoice(payment: PaymentDocument) {
  if (payment.purpose !== 'shipment' || !payment.shipment) return null;
  const existing = await Invoice.findOne({ payment: payment._id }).lean();
  if (existing) return existing;
  const [shipment, user, card] = await Promise.all([
    Shipment.findById(payment.shipment).lean(),
    User.findById(payment.user).select('name email phone').lean(),
    getActiveRateCard(),
  ]);
  if (!shipment || !user) return null;

  const isFirstPayment = payment.amountINR === shipment.price?.totalINR;
  const gstPct = card.gstPct;
  const totalINR = payment.amountINR;
  const subtotalINR = isFirstPayment ? (shipment.price?.subtotalINR ?? 0) : Math.round(totalINR / (1 + gstPct / 100));
  const lines = isFirstPayment
    ? (shipment.price?.lines ?? []).map((l) => ({ label: l.label ?? '', amountINR: l.amountINR ?? 0 }))
    : [{ label: `Weight difference after packing (${shipment.code})`, amountINR: subtotalINR }];

  const seq = await nextSequence(`invoice:${financialYear(new Date())}`);
  const a = shipment.address;
  return Invoice.create({
    number: `TR/${financialYear(new Date())}/${String(seq).padStart(6, '0')}`,
    user: payment.user,
    shipment: shipment._id,
    payment: payment._id,
    billTo: {
      name: user.name,
      email: user.email,
      phone: user.phone,
      address: a ? [a.line1, a.line2, a.city, a.state, a.postalCode, a.country].filter(Boolean).join(', ') : '',
    },
    lines,
    subtotalINR,
    gstPct,
    gstINR: totalINR - subtotalINR,
    totalINR,
    currency: payment.currency,
    totalInCurrency: payment.amount,
    fxRate: payment.fxRate,
  });
}

/**
 * Idempotent: safe to call from the client callback AND the webhook (any order, any number of times).
 * A "failed" payment can still become paid: Razorpay lets the customer retry on the same order.
 */
export async function markPaid(paymentId: string, gatewayPaymentId?: string): Promise<PaymentDocument | null> {
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: { $in: ['created', 'failed'] } },
    { $set: { status: 'paid', paidAt: new Date(), gatewayPaymentId } },
    { new: true },
  );
  if (!payment) return Payment.findById(paymentId); // already processed

  try {
    const userId = String(payment.user);
    if (payment.purpose === 'wallet_topup') {
      await creditWallet(userId, payment.amountINR, 'Wallet top-up', { payment: payment._id });
      await notifyUser(userId, {
        type: 'payment',
        title: 'Wallet topped up',
        body: `₹${payment.amountINR} was added to your wallet.`,
        link: '/account/wallet',
      });
    }

    if (payment.purpose === 'shipment' && payment.shipment) {
      const shipment = await Shipment.findById(payment.shipment);
      if (shipment) {
        shipment.set('price.paidINR', (shipment.price?.paidINR ?? 0) + payment.amountINR);
        if (shipment.status === 'awaiting_payment') {
          await transition(shipment, 'paid', { notify: true });
        } else {
          shipment.set('price.balanceDueINR', Math.max((shipment.price?.balanceDueINR ?? 0) - payment.amountINR, 0));
          shipment.events.push({ status: shipment.status, note: 'Balance payment received', at: new Date() });
          await shipment.save();
        }
        const invoice = await createInvoice(payment);
        // billTo.email is the customer's email at invoice time; look it up only for older invoices without it.
        const email = invoice ? (invoice.billTo?.email ?? (await User.findById(userId).select('email').lean())?.email) : undefined;
        if (invoice && email) {
          await sendEmail({
            to: [email],
            template: 'invoice',
            vars: { number: invoice.number, total: invoice.totalINR ?? 0, code: shipment.code },
          });
        } else if (invoice) {
          logger.warn({ paymentId, invoice: invoice.number }, 'Invoice email skipped: customer has no email');
        }
      }
    }

    const routing = await getSetting('routing');
    if (routing.alertOnPayment) emitToAgents('payment:new', { id: paymentId, amountINR: payment.amountINR });
  } catch (err) {
    // Payment is recorded as paid; follow-up steps are logged for staff to fix.
    logger.error({ err, paymentId }, 'Post-payment processing failed');
  }
  return payment;
}

export async function markFailed(paymentId: string, reason: string): Promise<void> {
  await Payment.updateOne({ _id: paymentId, status: 'created' }, { $set: { status: 'failed', failureReason: reason } });
}

/**
 * Checks a Razorpay payment against our record (order, amount in paise, INR), captures it if it is
 * only authorized, then marks it paid. Used by the checkout callback and the webhook.
 */
export async function confirmRazorpayPayment(
  payment: { _id: unknown; amount: number; currency: string; gatewayOrderId?: string | null },
  razorpayPaymentId: string,
  known?: Pick<RazorpayPayment, 'order_id' | 'amount' | 'currency' | 'status'>,
): Promise<'paid' | 'failed' | 'pending'> {
  const remote = known ?? (await razorpayFetchPayment(razorpayPaymentId));
  const expected = toPaise(payment.amount);
  if ((remote.order_id && remote.order_id !== payment.gatewayOrderId) || remote.amount !== expected || remote.currency !== 'INR') {
    logger.error(
      { paymentId: String(payment._id), razorpayPaymentId, order: remote.order_id, amount: remote.amount, expected, currency: remote.currency },
      'Razorpay payment does not match our order — not marking paid',
    );
    throw AppError.badRequest('Payment details do not match this order. Our team has been alerted.');
  }
  let status = remote.status;
  if (status === 'authorized') status = (await razorpayCapture(razorpayPaymentId, expected, 'INR')).status;
  if (status === 'captured') {
    await markPaid(String(payment._id), razorpayPaymentId);
    return 'paid';
  }
  if (status === 'failed') {
    await markFailed(String(payment._id), 'Payment failed at Razorpay');
    return 'failed';
  }
  return 'pending';
}

/**
 * Admin refund. To the TwoRoutes wallet immediately, or back to the original method:
 * Razorpay → refunded through the Razorpay API (amount in paise); other gateways are recorded
 * for a manual refund in that gateway's dashboard. The refundable amount is reserved atomically
 * so two staff members cannot refund the same money twice.
 */
export async function refundPayment(paymentId: string, amountINR: number, reason: string, toWalletInput: boolean, by: string) {
  const current = await Payment.findById(paymentId).lean();
  if (!current) throw AppError.notFound('Payment');
  if (!['paid', 'partially_refunded'].includes(current.status)) throw AppError.badRequest('Only paid payments can be refunded');
  const refundable = current.amountINR - (current.refundedINR ?? 0);
  if (amountINR > refundable) throw AppError.badRequest(`Maximum refundable amount is ₹${refundable}`);
  // Wallet payments can only go back to the wallet.
  const toWallet = toWalletInput || current.gateway === 'wallet';
  const viaRazorpay = !toWallet && current.gateway === 'razorpay';
  if (viaRazorpay && (!current.gatewayPaymentId || current.currency !== 'INR')) {
    throw AppError.badRequest('This Razorpay payment has no payment id; refund it from the Razorpay dashboard or to the wallet.');
  }

  // 1) Reserve the amount (atomic: fails if someone else refunded in the meantime).
  const reserved = await Payment.findOneAndUpdate(
    {
      _id: paymentId,
      status: { $in: ['paid', 'partially_refunded'] },
      $expr: { $lte: [{ $add: [{ $ifNull: ['$refundedINR', 0] }, amountINR] }, '$amountINR'] },
    },
    { $inc: { refundedINR: amountINR } },
    { new: true },
  );
  if (!reserved) throw AppError.conflict('This payment was refunded by someone else just now. Please reload.');

  // 2) Move the money.
  let gatewayRefundId: string | undefined;
  let gatewayStatus: string | undefined;
  try {
    if (viaRazorpay && current.gatewayPaymentId) {
      // Payment is in INR; a partial INR refund converts 1:1 to paise.
      const refund = await razorpayRefund(current.gatewayPaymentId, toPaise(amountINR), { reason: reason.slice(0, 250), paymentId }, `rf-${paymentId}-${(current.refunds ?? []).length + 1}`);
      gatewayRefundId = refund.id;
      gatewayStatus = refund.status;
    } else if (toWallet) {
      await creditWallet(String(current.user), amountINR, `Refund: ${reason}`, { payment: current._id, by });
    }
  } catch (err) {
    logger.error({ err, paymentId, amountINR, viaRazorpay }, 'Refund failed; releasing the reserved amount');
    await Payment.updateOne({ _id: paymentId }, { $inc: { refundedINR: -amountINR } });
    throw err;
  }

  // 3) Record it.
  reserved.status = reserved.refundedINR >= reserved.amountINR ? 'refunded' : 'partially_refunded';
  reserved.refunds.push({ amountINR, reason, toWallet, by: by as never, at: new Date(), gatewayRefundId, gatewayStatus: gatewayStatus ?? (toWallet ? 'wallet' : 'manual') });
  await reserved.save();
  const method = toWallet ? ' to your TwoRoutes wallet' : ' to your original payment method (usually 5–7 working days)';
  await notifyUser(String(current.user), {
    type: 'payment',
    title: 'Refund processed',
    body: `₹${amountINR} has been refunded${method}.`,
    link: toWallet ? '/account/wallet' : '/account/payments',
  });
  return reserved;
}

/** Webhook: Razorpay refund status updates (refund.processed / refund.failed). */
export async function updateRefundStatus(gatewayRefundId: string, status: string): Promise<void> {
  await Payment.updateOne({ 'refunds.gatewayRefundId': gatewayRefundId }, { $set: { 'refunds.$.gatewayStatus': status } });
}
