import { Router } from 'express';
import { Parcel, Shipment, User, getSetting } from '@tworoutes/db';
import {
  assignParcelSchema,
  packSchema,
  paginationQuery,
  receiveParcelSchema,
  shipmentStatusSchema,
  type PaginationQuery,
  type ShipmentStatus,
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
import { streamLabelPdf } from '../../lib/invoicePdf';
import { notifyUser } from '../../lib/notify';
import { saveFile, uploadImages } from '../../lib/storage';
import { creditWallet, debitWallet } from '../../lib/wallet';
import { currentUser, requireModule } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';
import { repriceShipment, transition } from '../shipments/shipment.service';
import { uploadedFiles } from '../helpers';

export const operationsRouter = Router();

const lookupQuery = z.object({
  suiteId: z.string().trim().toUpperCase().max(40).default(''),
  tracking: z.string().trim().max(80).default(''),
});

const parcelStatusSchema = z.object({
  status: z.enum(['returned', 'disposed'], {
    errorMap: () => ({ message: 'Status must be returned or disposed' }),
  }),
});

// ---------- Inbound receiving ----------
operationsRouter.post(
  '/uploads/parcel-photos',
  requireModule('inbound'),
  uploadImages.array('files', 10),
  asyncHandler(async (req, res) => {
    const files = uploadedFiles(req);
    if (files.length === 0) throw AppError.badRequest('No photo received');
    ok(
      res,
      { urls: await Promise.all(files.map((f) => saveFile('parcels', f.originalname, f.buffer))) },
      201,
    );
  }),
);

operationsRouter.get(
  '/inbound/lookup',
  requireModule('inbound'),
  validate(lookupQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { suiteId, tracking } = query<z.infer<typeof lookupQuery>>(req);
    const [customer, expected] = await Promise.all([
      suiteId
        ? User.findOne({ suiteId, role: 'customer' }).select('name email phone suiteId status').lean()
        : null,
      tracking
        ? Parcel.findOne({ trackingNumber: tracking, status: 'expected' })
            .populate('user', 'name suiteId')
            .lean()
        : null,
    ]);
    ok(res, { customer, expected });
  }),
);

/** Scan → match Suite ID or pre-alert → measure → into locker (or unidentified). */
operationsRouter.post(
  '/inbound/receive',
  requireModule('inbound'),
  validate(receiveParcelSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof receiveParcelSchema>;
    const staff = currentUser(req);
    const [preAlert, bySuite] = await Promise.all([
      Parcel.findOne({ trackingNumber: input.trackingNumber, status: 'expected' }).select('_id user').lean(),
      input.suiteId
        ? User.findOne({ suiteId: input.suiteId, role: 'customer' }).select('_id suiteId').lean()
        : null,
    ]);
    const owner = input.suiteId
      ? bySuite
      : preAlert?.user
        ? await User.findById(preAlert.user).select('_id suiteId').lean()
        : null;

    const data = {
      ...input,
      user: owner?._id ?? null,
      suiteId: owner?.suiteId ?? input.suiteId,
      status: owner ? 'in_locker' : 'unidentified',
      receivedAt: new Date(),
      receivedBy: staff.id,
    };
    const parcel =
      preAlert && (!owner || String(preAlert.user) === String(owner._id))
        ? await Parcel.findByIdAndUpdate(preAlert._id, { $set: data }, { new: true })
        : await Parcel.create(data);
    if (!parcel) throw AppError.notFound('Parcel');

    await audit(req, 'receive', 'parcel', String(parcel._id), {
      tracking: input.trackingNumber,
      status: data.status,
    });
    if (owner) {
      await notifyUser(String(owner._id), {
        type: 'parcel_received',
        title: 'New parcel in your locker',
        body: `We received "${input.description}" (${input.weightKg} kg). You can ship it from your locker.`,
        link: '/account/locker',
        template: 'parcel.received',
        vars: { description: input.description, weight: input.weightKg },
      });
    }
    ok(res, parcel.toJSON(), 201);
  }),
);

operationsRouter.get(
  '/parcels',
  requireModule('inbound'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, q, status, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [
        { trackingNumber: rx },
        { suiteId: rx },
        { description: rx },
        { store: rx },
        { shelf: rx },
      ];
    }
    const order = listSort(
      sort,
      {
        tracking: 'trackingNumber',
        suite: 'suiteId',
        contents: 'description',
        kg: 'weightKg',
        shelf: 'shelf',
        status: 'status',
        date: 'receivedAt',
        created: 'createdAt',
      },
      { receivedAt: -1, createdAt: -1 },
    );
    const [items, total] = await Promise.all([
      Parcel.find(filter)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('user', 'name suiteId')
        .lean(),
      Parcel.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

// ---------- Unidentified parcels ----------
operationsRouter.post(
  '/parcels/:id/assign',
  requireModule('unidentified'),
  validId(),
  validate(assignParcelSchema),
  asyncHandler(async (req, res) => {
    const { suiteId } = req.body as z.infer<typeof assignParcelSchema>;
    const owner = await User.findOne({ suiteId, role: 'customer' }).select('_id').lean();
    if (!owner) throw AppError.badRequest(`No customer with Suite ID ${suiteId}`);
    const parcel = await Parcel.findOneAndUpdate(
      { _id: req.params.id, status: 'unidentified' },
      { $set: { user: owner._id, suiteId, status: 'in_locker' } },
      { new: true },
    ).lean();
    if (!parcel) throw AppError.notFound('Unidentified parcel');
    await audit(req, 'assign', 'parcel', String(parcel._id), { suiteId });
    await notifyUser(String(owner._id), {
      type: 'parcel_received',
      title: 'New parcel in your locker',
      body: `We matched "${parcel.description}" to your account.`,
      link: '/account/locker',
    });
    ok(res, parcel);
  }),
);

operationsRouter.post(
  '/parcels/:id/status',
  requireModule('unidentified'),
  validId(),
  validate(parcelStatusSchema),
  asyncHandler(async (req, res) => {
    const { status } = req.body as z.infer<typeof parcelStatusSchema>;
    const parcel = await Parcel.findOneAndUpdate(
      { _id: req.params.id, status: { $in: ['unidentified', 'in_locker'] }, shipment: null },
      { $set: { status } },
      { new: true },
    ).lean();
    if (!parcel) throw AppError.notFound('Parcel');
    await audit(req, status, 'parcel', String(parcel._id));
    ok(res, parcel);
  }),
);

// ---------- Shipments: packing + shipping ----------
operationsRouter.get(
  '/shipments',
  requireModule('shipments'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, q, status, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    if (status) filter.status = { $in: status.split(',') };
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ code: rx }, { trackingNumber: rx }];
    }
    const order = listSort(
      sort,
      {
        code: 'code',
        status: 'status',
        total: 'price.totalINR',
        paid: 'paidAt',
        date: 'createdAt',
        updated: 'updatedAt',
      },
      { updatedAt: -1 },
    );
    const [items, total] = await Promise.all([
      Shipment.find(filter)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('user', 'name suiteId email')
        .lean(),
      Shipment.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

operationsRouter.get(
  '/shipments/:id',
  requireModule('shipments'),
  validId(),
  asyncHandler(async (req, res) => {
    const shipment = await Shipment.findById(req.params.id)
      .populate('user', 'name email phone suiteId')
      .populate('parcels', 'trackingNumber description weightKg lengthCm widthCm heightCm photos shelf')
      .lean();
    if (!shipment) throw AppError.notFound('Shipment');
    ok(res, shipment);
  }),
);

operationsRouter.get(
  '/shipments/:id/label',
  requireModule('shipments'),
  validId(),
  asyncHandler(async (req, res) => {
    const [shipment, site] = await Promise.all([Shipment.findById(req.params.id).lean(), getSetting('site')]);
    if (!shipment) throw AppError.notFound('Shipment');
    const w = site.warehouseAddress;
    const warehouse = [w?.line1, [w?.city, w?.postalCode].filter(Boolean).join(' ')]
      .filter(Boolean)
      .join(', ');
    streamLabelPdf(
      res,
      {
        code: shipment.code,
        service: shipment.service,
        weightKg: shipment.weightKg,
        carrier: shipment.carrier,
        trackingNumber: shipment.trackingNumber,
        address: shipment.address,
        parcelsCount: shipment.parcels?.length ?? 0,
      },
      { companyName: site.legalName || site.companyName, warehouse, phone: w?.phone },
    );
  }),
);

operationsRouter.post(
  '/shipments/:id/start-packing',
  requireModule('packing'),
  validId(),
  asyncHandler(async (req, res) => {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) throw AppError.notFound('Shipment');
    await transition(shipment, 'packing');
    await audit(req, 'start-packing', 'shipment', shipment.code);
    ok(res, shipment.toJSON());
  }),
);

/** Final box weight → final price. Difference is charged from wallet or refunded to wallet. */
operationsRouter.post(
  '/shipments/:id/pack',
  requireModule('packing'),
  validId(),
  validate(packSchema),
  asyncHandler(async (req, res) => {
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) throw AppError.notFound('Shipment');
    if (shipment.status !== 'packing') throw AppError.badRequest('Start packing first');
    const paid = shipment.price?.paidINR ?? 0;
    const finalTotal = await repriceShipment(shipment, req.body as z.infer<typeof packSchema>);
    shipment.set('price.finalised', true);
    const diff = finalTotal - paid;
    const userId = String(shipment.user);
    let note = 'Box packed and weighed.';

    if (diff > 0) {
      try {
        await debitWallet(userId, diff, `Weight difference for ${shipment.code}`, { shipment: shipment._id });
        shipment.set('price.paidINR', paid + diff);
        note += ` ₹${diff} extra charged from wallet.`;
      } catch (err) {
        if (!(err instanceof AppError)) throw err;
        shipment.set('price.balanceDueINR', diff);
        note += ` ₹${diff} balance due before shipping.`;
      }
    } else if (diff < 0) {
      await creditWallet(userId, -diff, `Weight refund for ${shipment.code}`, { shipment: shipment._id });
      shipment.set('price.paidINR', finalTotal);
      note += ` ₹${-diff} refunded to wallet.`;
    }
    await transition(shipment, 'ready', { note });
    await audit(req, 'pack', 'shipment', shipment.code, { finalTotal, diff });
    ok(res, shipment.toJSON());
  }),
);

operationsRouter.post(
  '/shipments/:id/status',
  requireModule('shipments'),
  validId(),
  validate(shipmentStatusSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof shipmentStatusSchema>;
    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) throw AppError.notFound('Shipment');
    if (input.status === 'shipped') {
      if ((shipment.price?.balanceDueINR ?? 0) > 0) throw AppError.badRequest('Customer has a balance due');
      if (!input.carrier || !input.trackingNumber)
        throw AppError.badRequest('Carrier and AWB number are required to ship');
    }
    if (input.status === 'paid') throw AppError.badRequest('Payments are marked paid automatically');
    await transition(shipment, input.status as ShipmentStatus, {
      note: input.note,
      carrier: input.carrier,
      trackingNumber: input.trackingNumber,
    });
    await audit(req, `status:${input.status}`, 'shipment', shipment.code);
    ok(res, shipment.toJSON());
  }),
);
