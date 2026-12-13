import { Router } from 'express';
import { ChatSession, Shipment, Ticket, buildRecordBundle, getSetting, type RecordKind } from '@tworoutes/db';
import { z } from 'zod';
import { AppError, asyncHandler, ok } from '../../lib/http';
import { currentUser } from '../../middleware/auth';
import { validId } from '../../middleware/validate';

export const recordsRouter = Router();
const DAY = 24 * 3600 * 1000;
const recordKind = z.enum(['shipment', 'ticket', 'chat']);

interface RecordRow {
  kind: RecordKind;
  id: string;
  label: string;
  closedAt: Date;
  stage: string;
  removeAt: Date;
}

/** Closed records with their removal date (60 + 30 + 7 days by default). */
recordsRouter.get(
  '/records',
  asyncHandler(async (req, res) => {
    const me = currentUser(req);
    const closed = { 'retention.closedAt': { $ne: null }, 'retention.stage': { $ne: 'removed' } };
    const [rules, shipments, tickets, chats] = await Promise.all([
      getSetting('retention'),
      Shipment.find({ user: me.id, ...closed }).select('code retention').lean(),
      Ticket.find({ user: me.id, ...closed }).select('code subject retention').lean(),
      ChatSession.find({ user: me.id, ...closed }).select('channel createdAt retention').lean(),
    ]);
    const total = (rules.activeDays + rules.noticeDays + rules.downloadDays) * DAY;

    const rows: RecordRow[] = [];
    const push = (kind: RecordKind, id: unknown, label: string, r: { closedAt?: Date | null; stage?: string | null; removeAt?: Date | null } | null | undefined) => {
      if (!r?.closedAt) return;
      rows.push({
        kind,
        id: String(id),
        label,
        closedAt: r.closedAt,
        stage: r.stage ?? 'active',
        removeAt: r.removeAt ?? new Date(new Date(r.closedAt).getTime() + total),
      });
    };
    for (const s of shipments) push('shipment', s._id, `Shipment ${s.code}`, s.retention);
    for (const t of tickets) push('ticket', t._id, `Ticket ${t.code}: ${t.subject}`, t.retention);
    for (const c of chats) push('chat', c._id, `${c.channel === 'whatsapp' ? 'WhatsApp' : 'Website'} chat`, c.retention);
    rows.sort((a, b) => a.removeAt.getTime() - b.removeAt.getTime());
    ok(res, { rules, items: rows });
  }),
);

recordsRouter.get(
  '/records/:kind/:id/download',
  validId('id'),
  asyncHandler(async (req, res) => {
    const parsed = recordKind.safeParse(req.params.kind);
    if (!parsed.success) throw AppError.notFound('Record');
    const kind: RecordKind = parsed.data;
    const bundle = await buildRecordBundle(kind, String(req.params.id));
    if (!bundle || bundle.userId !== currentUser(req).id) throw AppError.notFound('Record');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="tworoutes-${kind}-${bundle.refId}.json"`);
    res.send(JSON.stringify(bundle, null, 2));
  }),
);
