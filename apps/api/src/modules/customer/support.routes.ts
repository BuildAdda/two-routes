import { Router } from 'express';
import { ChatMessage, ChatSession, Shipment, Ticket, getSetting, nextSequence } from '@tworoutes/db';
import { paginationQuery, ticketCreateSchema, ticketReplySchema, type PaginationQuery } from '@tworoutes/shared';
import type { z } from 'zod';
import { AppError, asyncHandler, ok, paginated, query } from '../../lib/http';
import { sendEmail } from '../../lib/queue';
import { emitToAgents } from '../../lib/realtime';
import { currentUser } from '../../middleware/auth';
import { validId, validate } from '../../middleware/validate';

export const supportRouter = Router();

// ---------- Tickets ----------
supportRouter.get(
  '/tickets',
  validate(paginationQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { page, limit, status } = query<PaginationQuery>(req);
    const filter: Record<string, unknown> = { user: currentUser(req).id };
    if (status) filter.status = status;
    const [items, total] = await Promise.all([
      Ticket.find(filter).sort({ lastMessageAt: -1 }).skip((page - 1) * limit).limit(limit).select('-messages').lean(),
      Ticket.countDocuments(filter),
    ]);
    ok(res, paginated(items, total, page, limit));
  }),
);

supportRouter.post(
  '/tickets',
  validate(ticketCreateSchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const input = req.body as z.infer<typeof ticketCreateSchema>;
    if (input.shipmentCode && !(await Shipment.exists({ code: input.shipmentCode, user: me.id }))) {
      throw AppError.badRequest('Shipment code not found in your account');
    }
    const [seq, routing] = await Promise.all([nextSequence('ticket', 10000), getSetting('routing')]);
    const ticket = await Ticket.create({
      code: `TKT-${seq}`,
      user: me.id,
      subject: input.subject,
      category: input.category,
      shipmentCode: input.shipmentCode,
      messages: [{ from: 'customer', author: me.id, authorName: me.name, body: input.message, attachments: input.attachments }],
    });
    if (routing.alertOnNewTicket) {
      emitToAgents('ticket:new', { id: String(ticket._id), code: ticket.code, subject: ticket.subject });
      await sendEmail({
        to: routing.supportForwardTo,
        template: 'ticket.staff',
        vars: { code: ticket.code, subject: ticket.subject, name: me.name, message: input.message },
        replyTo: me.email,
      });
    }
    ok(res, ticket, 201);
  }),
);

supportRouter.get(
  '/tickets/:id',
  validId(),
  asyncHandler(async (req, res) => {
    const ticket = await Ticket.findOne({ _id: req.params.id, user: currentUser(req).id }).lean();
    if (!ticket) throw AppError.notFound('Ticket');
    ok(res, ticket);
  }),
);

supportRouter.post(
  '/tickets/:id/reply',
  validId(),
  validate(ticketReplySchema),
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const input = req.body as z.infer<typeof ticketReplySchema>;
    const ticket = await Ticket.findOneAndUpdate(
      { _id: req.params.id, user: me.id, status: { $ne: 'closed' } },
      {
        $push: { messages: { from: 'customer', author: me.id, authorName: me.name, body: input.message, attachments: input.attachments } },
        $set: { status: 'open', lastMessageAt: new Date() },
      },
      { new: true },
    ).lean();
    if (!ticket) throw AppError.badRequest('This ticket is closed. Please open a new one.');
    emitToAgents('ticket:reply', { id: String(ticket._id), code: ticket.code });
    ok(res, ticket);
  }),
);

// ---------- Messages (chat history for logged-in customer) ----------
supportRouter.get(
  '/messages',
  asyncHandler(async (req, res) => {
    const sessions = await ChatSession.find({ user: currentUser(req).id })
      .sort({ lastMessageAt: -1 })
      .limit(50)
      .select('channel mode lastMessageAt lastMessagePreview')
      .lean();
    ok(res, sessions);
  }),
);

supportRouter.get(
  '/messages/:id',
  validId(),
  asyncHandler(async (req, res) => {
    const session = await ChatSession.findOne({ _id: req.params.id, user: currentUser(req).id }).lean();
    if (!session) throw AppError.notFound('Conversation');
    const messages = await ChatMessage.find({ session: session._id }).sort({ createdAt: 1 }).limit(500).lean();
    ok(res, { session, messages });
  }),
);
