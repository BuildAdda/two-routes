/* eslint-disable no-await-in-loop -- models and batches are processed one after another on purpose, to keep DB load low */
import type { Queue } from 'bullmq';
import type { Model, Types } from 'mongoose';
import { ChatSession, Notification, Shipment, Ticket, User, archiveRecord, getSetting, type RecordKind } from '@tworoutes/db';
import { env } from '../env';
import { logger } from '../logger';

const DAY = 24 * 3600 * 1000;
const REMINDER_EVERY = 7 * DAY;
/** Max records moved per stage per model per run; the rest are picked up by the next daily run. */
const STAGE_BATCH = 5000;
/** Archiving writes a file per record, so it is capped lower. */
const ARCHIVE_BATCH = 500;
/** Users loaded / jobs queued per round trip. */
const USER_BATCH = 500;

/** Only the fields the retention job reads; the three models share them. */
interface RetentionFields {
  _id: Types.ObjectId;
  user?: Types.ObjectId | null;
  retention?: {
    closedAt?: Date | null;
    stage?: string | null;
    finalAt?: Date | null;
    removeAt?: Date | null;
    lastReminderAt?: Date | null;
  } | null;
}
type RetentionModel = Model<RetentionFields>;

// Cast through unknown: each model has its own document type, but all carry RetentionFields.
const MODELS: { kind: RecordKind; model: RetentionModel }[] = [
  { kind: 'shipment', model: Shipment as unknown as RetentionModel },
  { kind: 'ticket', model: Ticket as unknown as RetentionModel },
  { kind: 'chat', model: ChatSession as unknown as RetentionModel },
];

interface Queues {
  email: Queue;
  whatsapp: Queue;
}

interface Rules {
  activeDays: number;
  noticeDays: number;
  downloadDays: number;
}

type Stats = { notified: number; reminded: number; final: number; archived: number; failed: number };
type Notice = { count: number; removeAt: Date; final: boolean };

const validDate = (value: unknown): Date | null => {
  if (!value) return null;
  const d = new Date(value as string | number | Date);
  return Number.isNaN(d.getTime()) ? null : d;
};

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Closes records that are finished but were never closed explicitly. */
async function autoClose(now: Date): Promise<void> {
  // Resolved tickets with no reply for 7 days are closed.
  const tickets = await Ticket.updateMany(
    { status: 'resolved', lastMessageAt: { $lt: new Date(now.getTime() - 7 * DAY) } },
    { $set: { status: 'closed', 'retention.closedAt': now } },
  );
  // Chats idle for 24 hours are closed.
  const chats = await ChatSession.updateMany(
    { mode: { $ne: 'closed' }, lastMessageAt: { $lt: new Date(now.getTime() - DAY) } },
    { $set: { mode: 'closed', 'retention.closedAt': now } },
  );
  logger.debug({ tickets: tickets.modifiedCount, chats: chats.modifiedCount }, 'Retention auto-close done');
}

/** Moves one model's records through the stages; collects one notice per customer. */
async function processModel(
  kind: RecordKind,
  model: RetentionModel,
  rules: Rules,
  now: Date,
  stats: Stats,
  addNotice: (userId: unknown, removeAt: Date, final: boolean) => void,
): Promise<void> {
  // 1) Active → notified (closed more than activeDays ago).
  const dueForNotice = await model
    .find({ 'retention.stage': { $in: [null, 'active'] }, 'retention.closedAt': { $lte: new Date(now.getTime() - rules.activeDays * DAY) } })
    .select('user retention')
    .limit(STAGE_BATCH)
    .lean<RetentionFields[]>();
  const noticeOps = [];
  for (const doc of dueForNotice) {
    const closedAt = validDate(doc.retention?.closedAt);
    if (!closedAt) continue;
    const removeAt = new Date(closedAt.getTime() + (rules.activeDays + rules.noticeDays + rules.downloadDays) * DAY);
    const finalAt = new Date(removeAt.getTime() - rules.downloadDays * DAY);
    addNotice(doc.user, removeAt, false);
    noticeOps.push({
      updateOne: {
        filter: { _id: doc._id },
        update: { $set: { 'retention.stage': 'notified', 'retention.noticeAt': now, 'retention.lastReminderAt': now, 'retention.removeAt': removeAt, 'retention.finalAt': finalAt } },
      },
    });
  }
  if (noticeOps.length > 0) {
    await model.bulkWrite(noticeOps, { ordered: false });
    stats.notified += noticeOps.length;
  }

  // 2) Weekly reminders while in the notice period.
  const reminders = await model
    .find({ 'retention.stage': 'notified', 'retention.finalAt': { $gt: now }, 'retention.lastReminderAt': { $lte: new Date(now.getTime() - REMINDER_EVERY) } })
    .select('user retention')
    .limit(STAGE_BATCH)
    .lean<RetentionFields[]>();
  for (const doc of reminders) addNotice(doc.user, validDate(doc.retention?.removeAt) ?? now, false);
  if (reminders.length > 0) {
    await model.updateMany({ _id: { $in: reminders.map((d) => d._id) } }, { $set: { 'retention.lastReminderAt': now } });
    stats.reminded += reminders.length;
  }

  // 3) Notified → final (last downloadDays).
  const finals = await model
    .find({ 'retention.stage': 'notified', 'retention.finalAt': { $lte: now } })
    .select('user retention')
    .limit(STAGE_BATCH)
    .lean<RetentionFields[]>();
  for (const doc of finals) addNotice(doc.user, validDate(doc.retention?.removeAt) ?? now, true);
  if (finals.length > 0) {
    await model.updateMany({ _id: { $in: finals.map((d) => d._id) } }, { $set: { 'retention.stage': 'final', 'retention.lastReminderAt': now } });
    stats.final += finals.length;
  }

  // 4) Final → archived and removed.
  const toArchive = await model
    .find({ 'retention.stage': 'final', 'retention.removeAt': { $lte: now } })
    .select('_id')
    .limit(ARCHIVE_BATCH)
    .lean<Pick<RetentionFields, '_id'>[]>();
  for (const doc of toArchive) {
    const id = String(doc._id);
    try {
      // One at a time: each archive writes a file then deletes; keeps memory and IO steady.
      if (await archiveRecord(kind, id, env.STORAGE_DIR)) stats.archived += 1;
    } catch (err) {
      stats.failed += 1;
      logger.error({ err, kind, id }, 'Archive failed; will retry next run');
    }
  }
}

/** Sends one notice per customer (in-app + email + WhatsApp, per their preferences). */
async function sendNotices(noticesByUser: Map<string, Notice>, queues: Queues): Promise<void> {
  for (const ids of chunk([...noticesByUser.keys()], USER_BATCH)) {
    const users = await User.find({ _id: { $in: ids } })
      .select('name email phone notificationPrefs whatsappOptIn')
      .lean();
    const notifications = [];
    const emailJobs = [];
    const whatsappJobs = [];
    for (const user of users) {
      const notice = noticesByUser.get(String(user._id));
      if (!notice) continue;
      const removeDate = notice.removeAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      const title = notice.final ? 'Last 7 days to download your records' : 'Your old records will be removed soon';
      const body = `${notice.count} old record(s) will be removed from your account on ${removeDate}. Please download what you need.`;
      const vars = { name: user.name ?? '', count: notice.count, removeDate, link: `${env.WEB_URL}/account/records`, title, body };
      notifications.push({ user: user._id, type: 'records_notice', title, body, link: '/account/records' });
      if (user.email && user.notificationPrefs?.email !== false) {
        emailJobs.push({ name: 'records.notice', data: { to: [user.email], template: 'records.notice', vars } });
      }
      if (user.phone && user.notificationPrefs?.whatsapp !== false && user.whatsappOptIn) {
        whatsappJobs.push({ name: 'records.notice', data: { to: user.phone, template: 'records.notice', vars } });
      }
    }
    if (notifications.length > 0) await Notification.insertMany(notifications, { ordered: false });
    if (emailJobs.length > 0) await queues.email.addBulk(emailJobs);
    if (whatsappJobs.length > 0) await queues.whatsapp.addBulk(whatsappJobs);
  }
}

/**
 * Day 0 = record closed. Day 60: first notice. Weekly reminders for 30 days.
 * Final 7 days: "last chance" notice. Then archived (compressed) and removed from the panel.
 * All day counts are editable in Admin → Email Routing & Alerts → Retention.
 *
 * One model failing does not stop the others; the run throws at the end so the job is
 * marked failed (and retried) when anything went wrong. Every stage is idempotent.
 */
export async function runRetention(queues: Queues): Promise<Record<string, number>> {
  const now = new Date();
  const rules = await getSetting('retention');
  const stats: Stats = { notified: 0, reminded: 0, final: 0, archived: 0, failed: 0 };
  const noticesByUser = new Map<string, Notice>();
  const addNotice = (userId: unknown, removeAt: Date, final: boolean) => {
    if (!userId) return;
    const key = String(userId);
    const prev = noticesByUser.get(key);
    noticesByUser.set(key, {
      count: (prev?.count ?? 0) + 1,
      removeAt: prev && prev.removeAt < removeAt ? prev.removeAt : removeAt,
      final: (prev?.final ?? false) || final,
    });
  };

  const errors: string[] = [];
  try {
    await autoClose(now);
  } catch (err) {
    errors.push('auto-close');
    logger.error({ err }, 'Retention auto-close failed');
  }

  for (const { kind, model } of MODELS) {
    try {
      await processModel(kind, model, rules, now, stats, addNotice);
    } catch (err) {
      errors.push(kind);
      logger.error({ err, kind }, 'Retention stage failed for model');
    }
  }

  // One notice per customer per run (not one per record).
  if (noticesByUser.size > 0) {
    try {
      await sendNotices(noticesByUser, queues);
    } catch (err) {
      errors.push('notices');
      logger.error({ err, users: noticesByUser.size }, 'Retention notices failed');
    }
  }

  logger.info({ ...stats, errors }, 'Retention run finished');
  if (errors.length > 0) throw new Error(`Retention run had errors in: ${errors.join(', ')}`);
  return stats;
}
