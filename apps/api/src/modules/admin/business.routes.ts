import { Router, type Response } from 'express';
import {
  ChatSession,
  Invoice,
  Lead,
  Parcel,
  Payment,
  RateCard,
  Shipment,
  Ticket,
  User,
  WalletTxn,
  getSetting,
  setSetting,
} from '@tworoutes/db';
import {
  customerAdminUpdateSchema,
  priceRuleSchema,
  paginationQuery,
  refundSchema,
  walletAdjustSchema,
  type PaginationQuery,
  type RateCardConfig,
} from '@tworoutes/shared';
import { z } from 'zod';
import { audit } from '../../lib/audit';
import {
  AppError,
  asyncHandler,
  dateRangeFilter,
  escapeRegex,
  listSort,
  ok,
  paginated,
  query,
} from '../../lib/http';
import { streamInvoicePdf } from '../../lib/invoicePdf';
import { getLaneZones } from '../../lib/lanes';
import { clearRateCache, getActiveRateCard, getFx } from '../../lib/pricing';
import { revalidateLater } from '../../lib/revalidate';
import { sendEmail } from '../../lib/queue';
import { bust } from '../../lib/redis';
import { destroyAllSessions } from '../../lib/session';
import { creditWallet, debitWallet } from '../../lib/wallet';
import { currentUser, requireModule } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';
import { refundPayment } from '../payments/payment.service';

export const businessRouter = Router();
const DAY = 24 * 3600 * 1000;

function dateRange(q: PaginationQuery) {
  const to = q.to ?? new Date();
  const from = q.from ?? new Date(to.getTime() - 30 * DAY);
  return { from, to };
}

// ---------- Dashboard ----------
businessRouter.get(
  '/dashboard',
  requireModule('dashboard'),
  asyncHandler(async (_req, res) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);
    const revenue = (from: Date) =>
      Payment.aggregate<{ total: number; count: number }>([
        { $match: { status: { $in: ['paid', 'partially_refunded'] }, paidAt: { $gte: from } } },
        {
          $group: {
            _id: null,
            total: { $sum: { $subtract: ['$amountINR', { $ifNull: ['$refundedINR', 0] }] } },
            count: { $sum: 1 },
          },
        },
      ]);
    const [
      today,
      month,
      byStatus,
      parcelsToday,
      unidentified,
      openChats,
      openTickets,
      newLeads,
      customers,
      trend,
    ] = await Promise.all([
      revenue(startOfDay),
      revenue(startOfMonth),
      Shipment.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Parcel.countDocuments({ receivedAt: { $gte: startOfDay } }),
      Parcel.countDocuments({ status: 'unidentified' }),
      ChatSession.countDocuments({ mode: 'agent' }),
      Ticket.countDocuments({ status: { $in: ['open', 'pending'] } }),
      Lead.countDocuments({ status: 'new' }),
      User.countDocuments({ role: 'customer' }),
      Payment.aggregate<{ _id: string; total: number }>([
        {
          $match: {
            status: { $in: ['paid', 'partially_refunded'] },
            paidAt: { $gte: new Date(Date.now() - 14 * DAY) },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: 'Asia/Kolkata' } },
            total: { $sum: '$amountINR' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);
    ok(res, {
      revenueToday: today[0]?.total ?? 0,
      ordersToday: today[0]?.count ?? 0,
      revenueMonth: month[0]?.total ?? 0,
      ordersMonth: month[0]?.count ?? 0,
      shipmentsByStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
      parcelsToday,
      unidentified,
      openChats,
      openTickets,
      newLeads,
      customers,
      revenueTrend: trend.map((t) => ({ date: t._id, total: t.total })),
    });
  }),
);

// ---------- Customers & KYC ----------
businessRouter.get(
  '/customers',
  requireModule('customers'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, q, status, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = { role: 'customer' };
    if (status === 'kyc_pending') filter.kycStatus = 'pending';
    else if (status) filter.status = status;
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { suiteId: rx }];
    }
    const [items, total] = await Promise.all([
      User.find(filter)
        .sort(
          listSort(
            sort,
            {
              name: 'name',
              email: 'email',
              suite: 'suiteId',
              status: 'status',
              kyc: 'kycStatus',
              wallet: 'walletBalanceINR',
              date: 'createdAt',
              login: 'lastLoginAt',
            },
            { createdAt: -1 },
          ),
        )
        .skip((page - 1) * limit)
        .limit(limit)
        .select('name email phone suiteId status kycStatus walletBalanceINR createdAt lastLoginAt')
        .lean(),
      User.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

businessRouter.get(
  '/customers/:id',
  requireModule('customers'),
  validId(),
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ _id: req.params.id, role: 'customer' }).lean();
    if (!user) throw AppError.notFound('Customer');
    const [parcels, shipments, payments, tickets, wallet] = await Promise.all([
      Parcel.find({ user: user._id }).sort({ createdAt: -1 }).limit(20).lean(),
      Shipment.find({ user: user._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .select('code status price.totalINR createdAt')
        .lean(),
      Payment.find({ user: user._id }).sort({ createdAt: -1 }).limit(20).lean(),
      Ticket.find({ user: user._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .select('code subject status createdAt')
        .lean(),
      WalletTxn.find({ user: user._id }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    ok(res, {
      user,
      consents: user.consents ?? [],
      marketingOptIn: user.marketingOptIn ?? false,
      parcels,
      shipments,
      payments,
      tickets,
      wallet,
    });
  }),
);

businessRouter.patch(
  '/customers/:id',
  requireModule('customers'),
  validId(),
  validate(customerAdminUpdateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof customerAdminUpdateSchema>;
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'customer' },
      { $set: input },
      { new: true },
    ).lean();
    if (!user) throw AppError.notFound('Customer');
    if (input.status === 'blocked') await destroyAllSessions(String(user._id));
    await audit(req, 'update', 'customer', String(user._id), input);
    ok(res, user);
  }),
);

businessRouter.post(
  '/customers/:id/wallet',
  requireModule('payments'),
  validId(),
  validate(walletAdjustSchema),
  asyncHandler(async (req, res) => {
    const { amountINR, reason } = req.body as z.infer<typeof walletAdjustSchema>;
    const id = String(req.params.id);
    const by = currentUser(req).id;
    const balance =
      amountINR > 0
        ? await creditWallet(id, amountINR, `Adjustment: ${reason}`, { by })
        : await debitWallet(id, -amountINR, `Adjustment: ${reason}`, { by });
    await audit(req, 'wallet-adjust', 'customer', id, { amountINR, reason });
    ok(res, { balanceINR: balance });
  }),
);

// ---------- Rate cards & currency ----------
businessRouter.get(
  '/rates',
  requireModule('rates'),
  asyncHandler(async (_req, res) => {
    const [card, zones, fx, fxSettings, history] = await Promise.all([
      getActiveRateCard(),
      getLaneZones(),
      getFx(),
      getSetting('fx'),
      RateCard.find().sort({ updatedAt: -1 }).limit(10).select('name active updatedAt').lean(),
    ]);
    // countryZones is read-only here: zones are edited per country in Shipping Countries (lanes).
    ok(res, { config: { ...card, countryZones: zones }, zonesSource: 'lanes', fx, fxSettings, history });
  }),
);

// Rate card JSON is validated for shape; the price engine tests the numbers.
const rateCardInput = z.object({
  name: z.string().trim().min(2).max(80),
  config: z
    .object({
      volumetricDivisor: z.number().positive(),
      roundingStepKg: z.number().positive(),
      minChargeableKg: z.number().min(0),
      maxWeightKg: z.number().positive(),
      maxLengthCm: z.number().positive(),
      services: z
        .array(
          z.object({
            code: z.enum(['express', 'standard', 'economy']),
            name: z.string(),
            etaDays: z.string(),
            active: z.boolean(),
          }),
        )
        .min(1),
      /** Ignored since v2.2 — zones come from shipping lanes. Accepted so older admin screens still save. */
      countryZones: z.record(z.string()).optional(),
      rates: z
        .array(
          z.object({
            zone: z.string(),
            service: z.enum(['express', 'standard', 'economy']),
            slabs: z.array(z.object({ uptoKg: z.number().positive(), priceINR: z.number().min(0) })).min(1),
            perKgAboveINR: z.number().min(0),
          }),
        )
        .min(1),
      fuelPct: z.number().min(0).max(100),
      gstPct: z.number().min(0).max(100),
      insurancePct: z.number().min(0).max(100),
      markupPct: z.number().min(0).max(500),
      fxMarkupPct: z.number().min(0).max(20),
      priceRules: z
        .array(priceRuleSchema)
        .max(100)
        .default([])
        .refine(
          (rules) => new Set(rules.map((r) => r.key)).size === rules.length,
          'Each price rule needs a unique key',
        ),
    })
    .passthrough(),
});

businessRouter.put(
  '/rates',
  requireModule('rates'),
  validate(rateCardInput),
  asyncHandler(async (req, res) => {
    const { name, config } = req.body as z.infer<typeof rateCardInput>;
    for (const rate of config.rates) rate.slabs.sort((a, b) => a.uptoKg - b.uptoKg);
    const { countryZones: _ignored, ...rest } = config;
    // Create first, then switch the others off: if the insert fails the current card stays active.
    const card = await RateCard.create({
      name,
      active: true,
      config: rest as unknown as RateCardConfig,
      updatedBy: currentUser(req).id,
    });
    await RateCard.updateMany({ active: true, _id: { $ne: card._id } }, { $set: { active: false } });
    await clearRateCache();
    await bust('cache:public:settings');
    await audit(req, 'publish', 'rate-card', String(card._id), { name, priceRules: rest.priceRules.length });
    revalidateLater(['settings', 'page:rates']);
    ok(res, card.toJSON());
  }),
);

businessRouter.post(
  '/rates/:id/activate',
  requireModule('rates'),
  validId(),
  asyncHandler(async (req, res) => {
    const card = await RateCard.findById(req.params.id);
    if (!card) throw AppError.notFound('Rate card');
    card.active = true;
    await card.save();
    await RateCard.updateMany({ active: true, _id: { $ne: card._id } }, { $set: { active: false } });
    await clearRateCache();
    await audit(req, 'activate', 'rate-card', String(card._id));
    revalidateLater(['settings', 'page:rates']);
    ok(res, { activated: true });
  }),
);

const fxInput = z.object({
  markupPct: z.coerce.number().min(0).max(20),
  manualRate: z.coerce.number().min(0).max(1000),
  lockMinutes: z.coerce.number().int().min(5).max(240),
});
businessRouter.put(
  '/fx',
  requireModule('rates'),
  validate(fxInput),
  asyncHandler(async (req, res) => {
    const current = await getSetting('fx');
    const saved = await setSetting(
      'fx',
      { ...current, ...(req.body as z.infer<typeof fxInput>) },
      currentUser(req).id,
    );
    await audit(req, 'update', 'fx-settings', undefined, req.body as Record<string, unknown>);
    ok(res, saved);
  }),
);

// ---------- Payments & refunds ----------
businessRouter.get(
  '/payments',
  requireModule('payments'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status, q, from, to, sort, type } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (type) filter.purpose = type;
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ gatewayOrderId: rx }, { gatewayPaymentId: rx }];
    }
    const [items, total] = await Promise.all([
      Payment.find(filter)
        .sort(
          listSort(
            sort,
            {
              amount: 'amountINR',
              status: 'status',
              purpose: 'purpose',
              gateway: 'gateway',
              date: 'createdAt',
              paid: 'paidAt',
            },
            { createdAt: -1 },
          ),
        )
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('user', 'name email suiteId')
        .populate('shipment', 'code')
        .lean(),
      Payment.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

businessRouter.post(
  '/payments/:id/refund',
  requireModule('payments'),
  validId(),
  validate(refundSchema),
  asyncHandler(async (req, res) => {
    const { amountINR, reason, toWallet } = req.body as z.infer<typeof refundSchema>;
    const payment = await refundPayment(
      String(req.params.id),
      amountINR,
      reason,
      toWallet,
      currentUser(req).id,
    );
    await audit(req, 'refund', 'payment', String(payment._id), { amountINR, toWallet });
    ok(res, payment.toJSON());
  }),
);

// ---------- GST invoices ----------
businessRouter.get(
  '/invoices',
  requireModule('invoices'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, q, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    const range = dateRangeFilter(from, to);
    if (range) filter.issuedAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ number: rx }, { 'billTo.email': rx }, { 'billTo.name': rx }];
    }
    const order = listSort(
      sort,
      { number: 'number', total: 'totalINR', gst: 'gstINR', date: 'issuedAt' },
      { issuedAt: -1 },
    );
    const [items, total] = await Promise.all([
      Invoice.find(filter)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('shipment', 'code')
        .lean(),
      Invoice.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

businessRouter.get(
  '/invoices/:id/pdf',
  requireModule('invoices'),
  validId(),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id).lean();
    if (!invoice) throw AppError.notFound('Invoice');
    streamInvoicePdf(res, invoice, await getSetting('site'));
  }),
);

businessRouter.post(
  '/invoices/:id/resend',
  requireModule('invoices'),
  validId(),
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id).select('number totalINR billTo.email').lean();
    const email = invoice?.billTo?.email;
    if (!invoice || !email) throw AppError.notFound('Invoice');
    await sendEmail({
      to: [email],
      template: 'invoice',
      vars: { number: invoice.number, total: invoice.totalINR ?? 0, code: '' },
    });
    // Stamp only after the email was queued (before, a failed send still looked sent).
    await Invoice.updateOne({ _id: invoice._id }, { $set: { emailedAt: new Date() } });
    await audit(req, 'resend', 'invoice', invoice.number);
    ok(res, { sent: true });
  }),
);

// ---------- Reports ----------
businessRouter.get(
  '/reports/summary',
  requireModule('reports'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { from, to } = dateRange(query<PaginationQuery>(req));
    const paidMatch = {
      status: { $in: ['paid', 'partially_refunded', 'refunded'] },
      paidAt: { $gte: from, $lte: to },
    };
    const [sales, gst, shipments, parcels, newCustomers] = await Promise.all([
      Payment.aggregate([
        { $match: paidMatch },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: 'Asia/Kolkata' } },
            gross: { $sum: '$amountINR' },
            refunds: { $sum: { $ifNull: ['$refundedINR', 0] } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Invoice.aggregate([
        { $match: { issuedAt: { $gte: from, $lte: to } } },
        {
          $group: {
            _id: null,
            taxable: { $sum: '$subtotalINR' },
            gst: { $sum: '$gstINR' },
            total: { $sum: '$totalINR' },
            count: { $sum: 1 },
          },
        },
      ]),
      Shipment.aggregate([
        { $match: { createdAt: { $gte: from, $lte: to } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Parcel.countDocuments({ receivedAt: { $gte: from, $lte: to } }),
      User.countDocuments({ role: 'customer', createdAt: { $gte: from, $lte: to } }),
    ]);
    ok(res, { from, to, sales, gst: gst[0] ?? null, shipments, parcels, newCustomers });
  }),
);

function csvCell(value: unknown): string {
  const s =
    value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : String(value);
  // Prevent spreadsheet formula injection and escape quotes.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

async function streamCsv(res: Response, filename: string, header: string[], rows: AsyncIterable<unknown[]>) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.write(`\uFEFF${header.join(',')}\n`);
  for await (const row of rows) res.write(`${row.map(csvCell).join(',')}\n`);
  res.end();
}

/** Streams from a Mongo cursor so large exports never load fully into memory. */
businessRouter.get(
  '/reports/export/:type',
  requireModule('reports'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { from, to } = dateRange(query<PaginationQuery>(req));
    const { type } = req.params;
    const stamp = new Date().toISOString().slice(0, 10);
    if (type === 'payments') {
      const cursor = Payment.find({ createdAt: { $gte: from, $lte: to } })
        .populate('user', 'name email')
        .lean()
        .cursor();
      const rows = (async function* () {
        for await (const p of cursor) {
          const u = p.user as unknown as { name?: string; email?: string } | null;
          yield [
            p.createdAt,
            u?.name,
            u?.email,
            p.purpose,
            p.gateway,
            p.currency,
            p.amount,
            p.amountINR,
            p.status,
            p.refundedINR,
            p.gatewayPaymentId,
          ];
        }
      })();
      return streamCsv(
        res,
        `payments-${stamp}.csv`,
        [
          'Date',
          'Customer',
          'Email',
          'Purpose',
          'Gateway',
          'Currency',
          'Amount',
          'Amount INR',
          'Status',
          'Refunded INR',
          'Gateway ref',
        ],
        rows,
      );
    }
    if (type === 'invoices') {
      const cursor = Invoice.find({ issuedAt: { $gte: from, $lte: to } })
        .select('number issuedAt billTo.name billTo.email subtotalINR gstPct gstINR totalINR currency')
        .lean()
        .cursor();
      const rows = (async function* () {
        for await (const i of cursor)
          yield [
            i.number,
            i.issuedAt,
            i.billTo?.name,
            i.billTo?.email,
            i.subtotalINR,
            i.gstPct,
            i.gstINR,
            i.totalINR,
            i.currency,
          ];
      })();
      return streamCsv(
        res,
        `gst-invoices-${stamp}.csv`,
        ['Invoice', 'Date', 'Customer', 'Email', 'Taxable INR', 'GST %', 'GST INR', 'Total INR', 'Currency'],
        rows,
      );
    }
    if (type === 'shipments') {
      const cursor = Shipment.find({ createdAt: { $gte: from, $lte: to } })
        .select(
          'code createdAt status service address.country chargeableKg price.totalINR carrier trackingNumber',
        )
        .lean()
        .cursor();
      const rows = (async function* () {
        for await (const s of cursor)
          yield [
            s.code,
            s.createdAt,
            s.status,
            s.service,
            s.address?.country,
            s.chargeableKg,
            s.price?.totalINR,
            s.carrier,
            s.trackingNumber,
          ];
      })();
      return streamCsv(
        res,
        `shipments-${stamp}.csv`,
        ['Code', 'Created', 'Status', 'Service', 'Country', 'Chargeable kg', 'Total INR', 'Carrier', 'AWB'],
        rows,
      );
    }
    if (type === 'customers') {
      const cursor = User.find({ role: 'customer', createdAt: { $gte: from, $lte: to } })
        .select('suiteId name email phone status kycStatus walletBalanceINR createdAt')
        .lean()
        .cursor();
      const rows = (async function* () {
        for await (const u of cursor)
          yield [u.suiteId, u.name, u.email, u.phone, u.status, u.kycStatus, u.walletBalanceINR, u.createdAt];
      })();
      return streamCsv(
        res,
        `customers-${stamp}.csv`,
        ['Suite ID', 'Name', 'Email', 'Phone', 'Status', 'KYC', 'Wallet INR', 'Joined'],
        rows,
      );
    }
    throw AppError.notFound('Report');
  }),
);
