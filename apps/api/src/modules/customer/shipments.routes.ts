import { Router } from 'express';
import { Invoice, Payment, Shipment, User, WalletTxn, getSetting } from '@tworoutes/db';
import {
  customsSchema,
  paginationQuery,
  payShipmentSchema,
  shipmentCreateSchema,
  walletTopupSchema,
  type PaginationQuery,
} from '@tworoutes/shared';
import type { z } from 'zod';
import { AppError, asyncHandler, ok, paginated, query } from '../../lib/http';
import { streamInvoicePdf } from '../../lib/invoicePdf';
import { currentUser } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';
import { createShipment, getOwnShipment, submitCustoms, transition } from '../shipments/shipment.service';
import { payShipment, topUpWallet } from '../payments/payment.service';

export const shipmentsRouter = Router();

shipmentsRouter.get(
  '/shipments',
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = { user: currentUser(req).id };
    if (status === 'active') filter.status = { $nin: ['delivered', 'cancelled'] };
    else if (status) filter.status = status;
    const [items, total] = await Promise.all([
      Shipment.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('code status service address.country address.city price.totalINR price.balanceDueINR carrier trackingNumber createdAt')
        .lean(),
      Shipment.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

shipmentsRouter.post(
  '/shipments',
  validate(shipmentCreateSchema),
  asyncHandler(async (req, res) => {
    const shipment = await createShipment(currentUser(req).id, req.body as z.infer<typeof shipmentCreateSchema>);
    ok(res, shipment.toJSON(), 201);
  }),
);

shipmentsRouter.get(
  '/shipments/:id',
  validId(),
  asyncHandler(async (req, res) => {
    const shipment = await Shipment.findOne({ _id: req.params.id, user: currentUser(req).id })
      .populate('parcels', 'trackingNumber store description weightKg photos')
      .lean();
    if (!shipment) throw AppError.notFound('Shipment');
    ok(res, shipment);
  }),
);

shipmentsRouter.put(
  '/shipments/:id/customs',
  validId(),
  validate(customsSchema),
  asyncHandler(async (req, res) => {
    const shipment = await getOwnShipment(currentUser(req).id, String(req.params.id));
    const result = await submitCustoms(shipment, req.body as z.infer<typeof customsSchema>);
    ok(res, { shipment: result.shipment.toJSON(), warnings: result.warnings });
  }),
);

shipmentsRouter.post(
  '/shipments/:id/cancel',
  validId(),
  asyncHandler(async (req, res) => {
    const shipment = await getOwnShipment(currentUser(req).id, String(req.params.id));
    if (!['draft', 'awaiting_payment'].includes(shipment.status)) {
      throw AppError.badRequest('Paid shipments can only be cancelled by our support team');
    }
    await transition(shipment, 'cancelled', { note: 'Cancelled by customer' });
    ok(res, shipment.toJSON());
  }),
);

shipmentsRouter.post(
  '/shipments/:id/pay',
  validId(),
  validate(payShipmentSchema),
  asyncHandler(async (req, res) => {
    const { gateway, currency } = req.body as z.infer<typeof payShipmentSchema>;
    const result = await payShipment(currentUser(req).id, String(req.params.id), gateway, currency);
    ok(res, result);
  }),
);

// ---------- Payments & invoices ----------
shipmentsRouter.get(
  '/payments',
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit } = query<PaginationQuery>(req);
    const filter = { user: currentUser(req).id, customerHidden: { $ne: true }, status: { $ne: 'created' } };
    const [items, total] = await Promise.all([
      Payment.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('shipment', 'code').lean(),
      Payment.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

shipmentsRouter.get(
  '/invoices',
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit } = query<PaginationQuery>(req);
    const filter = { user: currentUser(req).id, customerHidden: { $ne: true } };
    const [items, total] = await Promise.all([
      Invoice.find(filter).sort({ issuedAt: -1 }).skip((page - 1) * limit).limit(limit).select('-lines').lean(),
      Invoice.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

shipmentsRouter.get(
  '/invoices/:id/pdf',
  validId(),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findOne({ _id: req.params.id, user: currentUser(req).id }).lean();
    if (!invoice) throw AppError.notFound('Invoice');
    streamInvoicePdf(res, invoice, await getSetting('site'));
  }),
);

// ---------- Wallet ----------
shipmentsRouter.get(
  '/wallet',
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const { page, limit } = query<PaginationQuery>(req);
    const [user, items, total] = await Promise.all([
      User.findById(me.id).select('walletBalanceINR').lean(),
      WalletTxn.find({ user: me.id }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      WalletTxn.countDocuments({ user: me.id }),
    ]);
    ok(res, { balanceINR: user?.walletBalanceINR ?? 0, ...paginated(items, total, page, limit) });
  }),
);

shipmentsRouter.post(
  '/wallet/topup',
  validate(walletTopupSchema),
  asyncHandler(async (req, res) => {
    const { amountINR, gateway } = req.body as z.infer<typeof walletTopupSchema>;
    ok(res, await topUpWallet(currentUser(req).id, amountINR, gateway));
  }),
);
