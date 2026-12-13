import { Router } from 'express';
import { Address, Notification, Parcel, Shipment, Ticket, User, getSetting } from '@tworoutes/db';
import {
  addressSchema,
  consentReacceptSchema,
  consentUpdateSchema,
  countryName,
  marketingToggleSchema,
  paginationQuery,
  preAlertSchema,
  profileSchema,
  type PaginationQuery,
} from '@tworoutes/shared';
import type { z } from 'zod';
import { legalConsents, marketingConsents, marketingState, needsReaccept } from '../../lib/consent';
import { AppError, asyncHandler, ok, paginated, query } from '../../lib/http';
import { getLanes, requireDestination } from '../../lib/lanes';
import { getPolicyVersions } from '../../lib/policies';
import { saveFile, uploadDocs } from '../../lib/storage';
import { currentUser } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';
import { normalizePhone } from '../../lib/otp';
import { uploadedFiles } from '../helpers';

export const accountRouter = Router();

// ---------- Dashboard ----------
accountRouter.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const [user, inLocker, expected, active, unread, openTickets, recentNotifications] = await Promise.all([
      User.findById(me.id).select('walletBalanceINR suiteId emailVerified currency name').lean(),
      // "Ready to ship" = in the locker and not already part of a shipment.
      Parcel.countDocuments({ user: me.id, status: 'in_locker', shipment: null }),
      Parcel.countDocuments({ user: me.id, status: 'expected' }),
      Shipment.find({ user: me.id, status: { $nin: ['delivered', 'cancelled'] } })
        .sort({ updatedAt: -1 })
        .limit(5)
        .select('code status service address.country price.totalINR price.balanceDueINR updatedAt')
        .lean(),
      Notification.countDocuments({ user: me.id, readAt: null }),
      Ticket.countDocuments({ user: me.id, status: { $in: ['open', 'pending'] } }),
      Notification.find({ user: me.id }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);
    if (!user) throw AppError.unauthorized();
    ok(res, {
      user,
      counts: { inLocker, expected, activeShipments: active.length, unread, openTickets },
      activeShipments: active,
      recentNotifications,
    });
  }),
);

// ---------- Profile ----------
accountRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const user = await User.findById(currentUser(req).id)
      .select('name email phone suiteId currency whatsappOptIn notificationPrefs emailVerified phoneVerified kycStatus walletBalanceINR createdAt marketingOptIn consents')
      .lean();
    if (!user) throw AppError.unauthorized();
    ok(res, { ...user, marketingOptIn: user.marketingOptIn ?? false, consents: user.consents ?? [] });
  }),
);

accountRouter.put(
  '/profile',
  validate(profileSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof profileSchema>;
    const me = currentUser(req);
    const phone = normalizePhone(input.phone);
    if (phone !== me.phone && (await User.exists({ phone, _id: { $ne: me.id } }))) {
      throw AppError.conflict('This phone number is used by another account');
    }
    const user = await User.findByIdAndUpdate(
      me.id,
      { $set: { ...input, phone, ...(phone !== me.phone ? { phoneVerified: false } : {}) } },
      { new: true, runValidators: true },
    ).lean();
    if (!user) throw AppError.unauthorized();
    ok(res, user);
  }),
);

// ---------- Legal consents (DPDP Act 2023) ----------
accountRouter.get(
  '/consents',
  asyncHandler(async (req, res) => {
    const [user, versions] = await Promise.all([User.findById(currentUser(req).id).select('consents marketingOptIn').lean(), getPolicyVersions()]);
    if (!user) throw AppError.unauthorized();
    ok(res, {
      consents: user.consents ?? [],
      marketingOptIn: user.marketingOptIn ?? false,
      marketing: marketingState(user.consents),
      current: versions,
      needsReaccept: needsReaccept(user.consents, versions),
    });
  }),
);

/** Marketing choices changed in the profile (append-only log). */
accountRouter.post(
  '/consents',
  validate(consentUpdateSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const input = req.body as z.infer<typeof consentUpdateSchema>;
    const [versions, user] = await Promise.all([getPolicyVersions(), User.findById(me.id).select('consents').lean()]);
    if (!user) throw AppError.unauthorized();
    const records = marketingConsents(input, versions.privacy, { source: 'profile', ip: req.ip, userAgent: req.get('user-agent') ?? undefined });
    const next = { ...marketingState(user.consents), ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) };
    const marketingOptIn = Boolean(next.marketing_email || next.marketing_whatsapp);
    await User.updateOne({ _id: me.id }, { $push: { consents: { $each: records } }, $set: { marketingOptIn } });
    ok(res, { marketing: next, marketingOptIn }, 201);
  }),
);

/** Profile toggle: one switch for email + WhatsApp promotions. */
accountRouter.put(
  '/consents/marketing',
  validate(marketingToggleSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const { marketingOptIn } = req.body as z.infer<typeof marketingToggleSchema>;
    const versions = await getPolicyVersions();
    const records = marketingConsents({ marketing_email: marketingOptIn, marketing_whatsapp: marketingOptIn }, versions.privacy, {
      source: 'profile',
      ip: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    });
    const user = await User.findByIdAndUpdate(me.id, { $push: { consents: { $each: records } }, $set: { marketingOptIn } }, { new: true })
      .select('consents marketingOptIn')
      .lean();
    ok(res, { marketingOptIn, consents: user?.consents ?? [] });
  }),
);

/** Accept the current Terms + Privacy versions after they changed. Body: { acceptTerms: true } or { policies: [...] }. */
accountRouter.post(
  '/consents/reaccept',
  validate(consentReacceptSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const versions = await getPolicyVersions();
    const records = legalConsents(versions, { source: 'reaccept', ip: req.ip, userAgent: req.get('user-agent') ?? undefined });
    await User.updateOne({ _id: me.id }, { $push: { consents: { $each: records } } });
    ok(res, { needsReaccept: false, current: versions }, 201);
  }),
);

// ---------- Virtual Indian address ----------
accountRouter.get(
  '/virtual-address',
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const [site, lanes] = await Promise.all([getSetting('site'), getLanes()]);
    // Default origin lane (first active origin) supplies the warehouse; site settings are the fallback.
    const origin = lanes.find((l) => l.active !== false && l.isOrigin);
    const laneAddress = origin?.warehouseAddress?.line1 ? origin.warehouseAddress : null;
    const w = { ...site.warehouseAddress, ...(laneAddress ?? {}) };
    ok(res, {
      originCountry: origin?.code ?? 'IN',
      suiteId: me.suiteId,
      name: `${me.name} (${me.suiteId})`,
      line1: `${w.line1}, Suite ${me.suiteId}`,
      line2: w.line2,
      city: w.city,
      state: w.state,
      postalCode: w.postalCode,
      country: origin ? origin.name || countryName(origin.code) : 'India',
      phone: w.phone,
    });
  }),
);

// ---------- Address book ----------
accountRouter.get(
  '/addresses',
  asyncHandler(async (req, res) => {
    // At most 20 per user (enforced on create); the limit is a safety net.
    const items = await Address.find({ user: currentUser(req).id }).sort({ isDefault: -1, createdAt: -1 }).limit(50).lean();
    ok(res, items);
  }),
);

async function clearDefault(userId: string, except?: string) {
  await Address.updateMany({ user: userId, ...(except ? { _id: { $ne: except } } : {}) }, { $set: { isDefault: false } });
}

accountRouter.post(
  '/addresses',
  validate(addressSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const input = req.body as z.infer<typeof addressSchema>;
    const count = await Address.countDocuments({ user: me.id });
    if (count >= 20) throw AppError.badRequest('You can save up to 20 addresses');
    await requireDestination(input.country);
    const isDefault = input.isDefault || count === 0;
    if (isDefault) await clearDefault(me.id);
    const address = await Address.create({ ...input, isDefault, user: me.id });
    ok(res, address, 201);
  }),
);

accountRouter.put(
  '/addresses/:id',
  validId(),
  validate(addressSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const input = req.body as z.infer<typeof addressSchema>;
    await requireDestination(input.country);
    if (!(await Address.exists({ _id: req.params.id, user: me.id }))) throw AppError.notFound('Address');
    if (input.isDefault) await clearDefault(me.id, req.params.id);
    const address = await Address.findOneAndUpdate({ _id: req.params.id, user: me.id }, { $set: input }, { new: true }).lean();
    if (!address) throw AppError.notFound('Address');
    ok(res, address);
  }),
);

accountRouter.delete(
  '/addresses/:id',
  validId(),
  asyncHandler(async (req, res) => {
    const result = await Address.deleteOne({ _id: req.params.id, user: currentUser(req).id });
    if (result.deletedCount === 0) throw AppError.notFound('Address');
    ok(res, { deleted: true });
  }),
);

// ---------- Parcels (locker + expected) ----------
accountRouter.get(
  '/parcels',
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = { user: currentUser(req).id };
    filter.status = status ? status : { $in: ['in_locker', 'packing'] };
    const [items, total] = await Promise.all([
      Parcel.find(filter).sort({ receivedAt: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Parcel.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

accountRouter.post(
  '/parcels/expected',
  validate(preAlertSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const input = req.body as z.infer<typeof preAlertSchema>;
    const duplicate = await Parcel.exists({ user: me.id, trackingNumber: input.trackingNumber });
    if (duplicate) throw AppError.conflict('You already added this tracking number');
    const parcel = await Parcel.create({ ...input, user: me.id, suiteId: me.suiteId, status: 'expected' });
    ok(res, parcel, 201);
  }),
);

accountRouter.delete(
  '/parcels/expected/:id',
  validId(),
  asyncHandler(async (req, res) => {
    const result = await Parcel.deleteOne({ _id: req.params.id, user: currentUser(req).id, status: 'expected' });
    if (result.deletedCount === 0) throw AppError.notFound('Expected parcel');
    ok(res, { deleted: true });
  }),
);

// ---------- Notifications ----------
accountRouter.get(
  '/notifications',
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit } = query<PaginationQuery>(req);
    const filter = { user: currentUser(req).id };
    const [items, total] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Notification.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

accountRouter.post(
  '/notifications/read-all',
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ user: currentUser(req).id, readAt: null }, { $set: { readAt: new Date() } });
    ok(res, { done: true });
  }),
);

accountRouter.post(
  '/notifications/:id/read',
  validId(),
  asyncHandler(async (req, res) => {
    await Notification.updateOne({ _id: req.params.id, user: currentUser(req).id }, { $set: { readAt: new Date() } });
    ok(res, { done: true });
  }),
);

// ---------- Uploads (ticket attachments, KYC) ----------
accountRouter.post(
  '/uploads',
  uploadDocs.array('files', 5),
  asyncHandler(async (req, res) => {
    const files = uploadedFiles(req);
    if (files.length === 0) throw AppError.badRequest('No file received');
    const urls = await Promise.all(files.map((f) => saveFile('customer', f.originalname, f.buffer)));
    ok(res, { urls }, 201);
  }),
);

accountRouter.post(
  '/kyc',
  uploadDocs.array('files', 3),
  asyncHandler(async (req, res) => {
    const files = uploadedFiles(req);
    if (files.length === 0) throw AppError.badRequest('Please attach your ID document');
    const docs = await Promise.all(
      files.map(async (f) => ({ name: f.originalname, url: await saveFile('kyc', f.originalname, f.buffer), uploadedAt: new Date() })),
    );
    await User.updateOne({ _id: currentUser(req).id }, { $push: { kycDocs: { $each: docs } }, $set: { kycStatus: 'pending' } });
    ok(res, { kycStatus: 'pending' }, 201);
  }),
);
