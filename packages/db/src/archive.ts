// Records lifecycle: bundle → gzip archive → remove from live collections → restore on request.
// Used by the worker (archiving) and the API (download + restore).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { RECORD_KINDS } from '@tworoutes/shared';
import mongoose from 'mongoose';
import { Invoice, Payment } from './models/finance';
import { Parcel, Shipment } from './models/logistics';
import { ChatMessage, ChatSession, Ticket } from './models/support';
import { ArchiveRecord } from './models/system';
import { User } from './models/user';

export type RecordKind = (typeof RECORD_KINDS)[number];

const idOrUndefined = (value: unknown): string | undefined => (value ? String(value) : undefined);

export interface RecordBundle {
  kind: RecordKind;
  refId: string;
  label: string;
  userId?: string;
  exportedAt: string;
  data: Record<string, unknown[]>;
}

/** Everything that belongs to one record, as plain JSON. */
export async function buildRecordBundle(kind: RecordKind, refId: string): Promise<RecordBundle | null> {
  // Also guards archivePath(): refId becomes part of a file name.
  if (!mongoose.isValidObjectId(refId)) return null;
  const exportedAt = new Date().toISOString();
  if (kind === 'shipment') {
    const shipment = await Shipment.findById(refId).lean();
    if (!shipment) return null;
    const [parcels, payments, invoices] = await Promise.all([
      Parcel.find({ shipment: shipment._id }).lean(),
      Payment.find({ shipment: shipment._id }).lean(),
      Invoice.find({ shipment: shipment._id }).lean(),
    ]);
    return {
      kind,
      refId,
      label: `Shipment ${shipment.code}`,
      userId: idOrUndefined(shipment.user),
      exportedAt,
      data: { shipments: [shipment], parcels, payments, invoices },
    };
  }
  if (kind === 'ticket') {
    const ticket = await Ticket.findById(refId).lean();
    if (!ticket) return null;
    return { kind, refId, label: `Ticket ${ticket.code}`, userId: idOrUndefined(ticket.user), exportedAt, data: { tickets: [ticket] } };
  }
  const session = await ChatSession.findById(refId).lean();
  if (!session) return null;
  const messages = await ChatMessage.find({ session: session._id }).sort({ createdAt: 1 }).lean();
  return {
    kind,
    refId,
    label: `Chat ${session.createdAt ? new Date(session.createdAt).toLocaleDateString('en-IN') : refId}`,
    userId: idOrUndefined(session.user),
    exportedAt,
    data: { chatsessions: [session], chatmessages: messages },
  };
}

function archivePath(storageDir: string, kind: RecordKind, refId: string) {
  return path.join(path.resolve(storageDir), 'private', 'archive', kind, `${refId}.json.gz`);
}

/**
 * Compresses the record, writes the archive file, indexes it, then removes it from live
 * collections. Payments and invoices stay (tax law) but are hidden from the customer.
 */
export async function archiveRecord(kind: RecordKind, refId: string, storageDir: string): Promise<boolean> {
  const bundle = await buildRecordBundle(kind, refId);
  if (!bundle) return false;
  const json = Buffer.from(JSON.stringify(bundle));
  const gz = gzipSync(json, { level: 9 });
  const file = archivePath(storageDir, kind, refId);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, gz);

  const user = bundle.userId ? await User.findById(bundle.userId).select('email').lean() : null;
  await ArchiveRecord.updateOne(
    { kind, refId },
    {
      $set: {
        user: bundle.userId,
        userEmail: user?.email,
        label: bundle.label,
        storageKey: path.relative(path.resolve(storageDir), file),
        sizeBytes: gz.length,
        originalBytes: json.length,
        restoredAt: null,
      },
    },
    { upsert: true },
  );

  // Delete only after the archive file is safely written.
  if (kind === 'shipment') {
    await Promise.all([
      Parcel.deleteMany({ shipment: refId }),
      Payment.updateMany({ shipment: refId }, { $set: { customerHidden: true } }),
      Invoice.updateMany({ shipment: refId }, { $set: { customerHidden: true } }),
    ]);
    await Shipment.deleteOne({ _id: refId });
  } else if (kind === 'ticket') {
    await Ticket.deleteOne({ _id: refId });
  } else {
    await ChatMessage.deleteMany({ session: refId });
    await ChatSession.deleteOne({ _id: refId });
  }
  return true;
}

/** The one model method restore needs; avoids `any` across models with different document types. */
interface InsertableModel {
  insertMany(docs: Record<string, unknown>[], options: { ordered: boolean }): Promise<unknown>;
}

const COLLECTIONS: Record<string, InsertableModel> = {
  shipments: Shipment,
  parcels: Parcel,
  tickets: Ticket,
  chatsessions: ChatSession,
  chatmessages: ChatMessage,
};

/** Puts an archived record back; it gets a fresh retention cycle. */
export async function restoreRecord(archiveId: string, storageDir: string, restoredBy: string): Promise<RecordBundle> {
  if (!mongoose.isValidObjectId(archiveId)) throw new Error('Archive record not found');
  const record = await ArchiveRecord.findById(archiveId);
  if (!record) throw new Error('Archive record not found');
  const root = path.resolve(storageDir);
  const file = path.resolve(root, record.storageKey);
  // storageKey comes from the DB; never read outside the storage folder.
  if (!file.startsWith(root + path.sep)) throw new Error('Archive file path is invalid');
  const gz = await readFile(file);
  const bundle = JSON.parse(gunzipSync(gz).toString('utf8')) as RecordBundle;
  if (!bundle || typeof bundle !== 'object' || !bundle.data || typeof bundle.data !== 'object') {
    throw new Error('Archive file is damaged');
  }

  for (const [name, docs] of Object.entries(bundle.data)) {
    const model = COLLECTIONS[name];
    if (!model || !Array.isArray(docs) || docs.length === 0) continue;
    const restored = docs.map((d) => {
      const doc = d as Record<string, unknown>;
      if (doc.retention) doc.retention = { closedAt: new Date(), stage: 'active' };
      return doc;
    });
    // Hydrate through the model so ObjectIds/dates are cast correctly; skip docs that already exist.
    // eslint-disable-next-line no-await-in-loop
    await model.insertMany(restored, { ordered: false }).catch((err: { code?: number; writeErrors?: unknown[] }) => {
      // Duplicate keys (docs already restored) are expected and skipped; anything else is a real failure.
      if (err?.code !== 11000 && !err?.writeErrors) throw err;
    });
  }
  if (bundle.kind === 'shipment') {
    await Promise.all([
      Payment.updateMany({ shipment: bundle.refId }, { $set: { customerHidden: false } }),
      Invoice.updateMany({ shipment: bundle.refId }, { $set: { customerHidden: false } }),
    ]);
  }
  record.restoredAt = new Date();
  record.set('restoredBy', restoredBy);
  await record.save();
  return bundle;
}
