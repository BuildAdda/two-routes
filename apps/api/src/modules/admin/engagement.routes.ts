import { Router } from 'express';
import {
  ActivityLog,
  ArchiveRecord,
  ChatSession,
  Lead,
  Ticket,
  User,
  getSetting,
  restoreRecord,
  setSetting,
} from '@tworoutes/db';
import {
  STAFF_ROLES,
  leadUpdateSchema,
  paginationQuery,
  retentionSettingsSchema,
  routingSettingsSchema,
  staffSchema,
  ticketReplySchema,
  ticketUpdateSchema,
  type PaginationQuery,
} from '@tworoutes/shared';
import type { z } from 'zod';
import { env } from '../../config/env';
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
import { notifyUser } from '../../lib/notify';
import { normalizePhone } from '../../lib/otp';
import { destroyAllSessions } from '../../lib/session';
import { currentUser, requireModule, requireRole } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';
import { hashPassword } from '../auth/auth.routes';

export const engagementRouter = Router();

// ---------- Chat inbox (live messages go over Socket.io /agents) ----------
engagementRouter.get(
  '/inbox/chats',
  requireModule('inbox'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status, q, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    filter.mode = status ? status : { $ne: 'closed' };
    const range = dateRangeFilter(from, to);
    if (range) filter.lastMessageAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ name: rx }, { email: rx }, { waPhone: rx }];
    }
    const [items, total] = await Promise.all([
      ChatSession.find(filter)
        .sort(
          listSort(
            sort,
            { name: 'name', date: 'lastMessageAt', unread: 'unreadForAgent' },
            { unreadForAgent: -1, lastMessageAt: -1 },
          ),
        )
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('user', 'name suiteId')
        .lean(),
      ChatSession.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

// ---------- Support tickets ----------
engagementRouter.get(
  '/inbox/tickets',
  requireModule('inbox'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status, q, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    filter.status = status ? status : { $in: ['open', 'pending'] };
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q)
      filter.$or = [
        { code: { $regex: escapeRegex(q), $options: 'i' } },
        { subject: { $regex: escapeRegex(q), $options: 'i' } },
      ];
    const order = listSort(
      sort,
      { code: 'code', subject: 'subject', status: 'status', date: 'lastMessageAt', created: 'createdAt' },
      { lastMessageAt: -1 },
    );
    const [items, total] = await Promise.all([
      Ticket.find(filter)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .select('-messages')
        .populate('user', 'name suiteId')
        .populate('assignedTo', 'name')
        .lean(),
      Ticket.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

engagementRouter.get(
  '/inbox/tickets/:id',
  requireModule('inbox'),
  validId(),
  asyncHandler(async (req, res) => {
    const ticket = await Ticket.findById(req.params.id).populate('user', 'name email phone suiteId').lean();
    if (!ticket) throw AppError.notFound('Ticket');
    ok(res, ticket);
  }),
);

engagementRouter.post(
  '/inbox/tickets/:id/reply',
  requireModule('inbox'),
  validId(),
  validate(ticketReplySchema),
  asyncHandler(async (req, res) => {
    const staff = currentUser(req);
    const input = req.body as z.infer<typeof ticketReplySchema>;
    const ticket = await Ticket.findByIdAndUpdate(
      req.params.id,
      {
        $push: {
          messages: {
            from: 'staff',
            author: staff.id,
            authorName: staff.name,
            body: input.message,
            attachments: input.attachments,
          },
        },
        $set: { status: 'pending', lastMessageAt: new Date(), assignedTo: staff.id },
      },
      { new: true },
    ).lean();
    if (!ticket) throw AppError.notFound('Ticket');
    await notifyUser(String(ticket.user), {
      type: 'ticket',
      title: `Reply on ${ticket.code}`,
      body: input.message.slice(0, 200),
      link: `/account/tickets/${String(ticket._id)}`,
      template: 'ticket.reply',
      vars: { code: ticket.code, message: input.message },
    });
    await audit(req, 'reply', 'ticket', ticket.code);
    ok(res, ticket);
  }),
);

engagementRouter.patch(
  '/inbox/tickets/:id',
  requireModule('inbox'),
  validId(),
  validate(ticketUpdateSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof ticketUpdateSchema>;
    const closing = input.status === 'closed' || input.status === 'resolved';
    const ticket = await Ticket.findByIdAndUpdate(
      req.params.id,
      { $set: { ...input, ...(closing ? { 'retention.closedAt': new Date() } : {}) } },
      { new: true },
    ).lean();
    if (!ticket) throw AppError.notFound('Ticket');
    await audit(req, 'update', 'ticket', ticket.code, input);
    ok(res, ticket);
  }),
);

// ---------- Leads ----------
engagementRouter.get(
  '/leads',
  requireModule('leads'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status, q, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ name: rx }, { email: rx }, { subject: rx }];
    }
    const order = listSort(
      sort,
      { name: 'name', email: 'email', subject: 'subject', status: 'status', date: 'createdAt' },
      { createdAt: -1 },
    );
    const [items, total] = await Promise.all([
      Lead.find(filter)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('assignedTo', 'name')
        .lean(),
      Lead.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

engagementRouter.patch(
  '/leads/:id',
  requireModule('leads'),
  validId(),
  validate(leadUpdateSchema),
  asyncHandler(async (req, res) => {
    const staff = currentUser(req);
    const { note, ...fields } = req.body as z.infer<typeof leadUpdateSchema>;
    const update: Record<string, unknown> = { $set: fields };
    if (note) update.$push = { notes: { text: note, by: staff.id, byName: staff.name, at: new Date() } };
    const lead = await Lead.findByIdAndUpdate(req.params.id, update, { new: true }).lean();
    if (!lead) throw AppError.notFound('Lead');
    await audit(req, 'update', 'lead', String(lead._id), fields);
    ok(res, lead);
  }),
);

// ---------- Records & archive (restore = owner only) ----------
engagementRouter.get(
  '/archive',
  requireModule('archive'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, q, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ userEmail: rx }, { label: rx }, { refId: q }];
    }
    const order = listSort(
      sort,
      { label: 'label', email: 'userEmail', size: 'sizeBytes', date: 'createdAt' },
      { createdAt: -1 },
    );
    const [items, total, totals] = await Promise.all([
      ArchiveRecord.find(filter)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ArchiveRecord.countDocuments(filter),
      ArchiveRecord.aggregate([
        { $group: { _id: null, stored: { $sum: '$sizeBytes' }, original: { $sum: '$originalBytes' } } },
      ]),
    ]);
    ok(res, { ...paginated(items, total, page, limit), storage: totals[0] ?? { stored: 0, original: 0 } });
  }),
);

engagementRouter.post(
  '/archive/:id/restore',
  requireRole('owner'),
  validId(),
  asyncHandler(async (req, res) => {
    const bundle = await restoreRecord(String(req.params.id), env.STORAGE_DIR, currentUser(req).id);
    await audit(req, 'restore', 'archive', String(req.params.id), { kind: bundle.kind, refId: bundle.refId });
    ok(res, { restored: true, kind: bundle.kind, refId: bundle.refId });
  }),
);

// ---------- Email routing, alerts, retention rules ----------
engagementRouter.get(
  '/settings/routing',
  requireModule('routing'),
  asyncHandler(async (_req, res) => {
    const [routing, retention] = await Promise.all([getSetting('routing'), getSetting('retention')]);
    ok(res, { routing, retention });
  }),
);
engagementRouter.put(
  '/settings/routing',
  requireModule('routing'),
  validate(routingSettingsSchema),
  asyncHandler(async (req, res) => {
    const saved = await setSetting(
      'routing',
      req.body as z.infer<typeof routingSettingsSchema>,
      currentUser(req).id,
    );
    await audit(req, 'update', 'routing-settings');
    ok(res, saved);
  }),
);
engagementRouter.put(
  '/settings/retention',
  requireModule('routing'),
  validate(retentionSettingsSchema),
  asyncHandler(async (req, res) => {
    const saved = await setSetting(
      'retention',
      req.body as z.infer<typeof retentionSettingsSchema>,
      currentUser(req).id,
    );
    await audit(req, 'update', 'retention-settings', undefined, req.body as Record<string, unknown>);
    ok(res, saved);
  }),
);

// ---------- Staff, roles & activity log ----------
engagementRouter.get(
  '/staff',
  requireModule('staff'),
  asyncHandler(async (_req, res) => {
    const staff = await User.find({ role: { $in: STAFF_ROLES } })
      .sort({ role: 1, name: 1 })
      .select('name email phone role status lastLoginAt createdAt')
      .lean();
    ok(res, staff);
  }),
);

engagementRouter.post(
  '/staff',
  requireModule('staff'),
  validate(staffSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof staffSchema>;
    if (!input.password) throw AppError.badRequest('Password is required for a new staff account');
    const user = await User.create({
      name: input.name,
      email: input.email,
      phone: normalizePhone(input.phone),
      role: input.role,
      status: input.status,
      passwordHash: await hashPassword(input.password),
      emailVerified: true,
      createdBy: currentUser(req).id,
    });
    await audit(req, 'create', 'staff', String(user._id), { role: input.role });
    ok(res, user.toJSON(), 201);
  }),
);

engagementRouter.put(
  '/staff/:id',
  requireModule('staff'),
  validId(),
  validate(staffSchema),
  asyncHandler(async (req, res) => {
    const input = req.body as z.infer<typeof staffSchema>;
    const me = currentUser(req);
    if (String(req.params.id) === me.id && (input.role !== 'owner' || input.status !== 'active')) {
      throw AppError.badRequest('You cannot remove your own owner access');
    }
    const update: Record<string, unknown> = {
      name: input.name,
      email: input.email,
      phone: normalizePhone(input.phone),
      role: input.role,
      status: input.status,
    };
    if (input.password) update.passwordHash = await hashPassword(input.password);
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: { $in: STAFF_ROLES } },
      { $set: update },
      { new: true },
    ).lean();
    if (!user) throw AppError.notFound('Staff member');
    if (input.status === 'blocked' || input.password) await destroyAllSessions(String(user._id));
    await audit(req, 'update', 'staff', String(user._id), { role: input.role, status: input.status });
    ok(res, user);
  }),
);

engagementRouter.get(
  '/activity',
  requireModule('staff'),
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, q, from, to, sort } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = {};
    const range = dateRangeFilter(from, to);
    if (range) filter.createdAt = range;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ actorName: rx }, { entity: rx }, { action: rx }, { entityId: q }];
    }
    const order = listSort(
      sort,
      { actor: 'actorName', action: 'action', entity: 'entity', date: 'createdAt' },
      { createdAt: -1 },
    );
    const [items, total] = await Promise.all([
      ActivityLog.find(filter)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);
