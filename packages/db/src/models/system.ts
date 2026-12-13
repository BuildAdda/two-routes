import { RECORD_KINDS } from '@tworoutes/shared';
import { Schema, type InferSchemaType } from 'mongoose';
import { baseOptions, getModel } from '../base';

// ----- Counter: atomic sequences for suite IDs, shipment codes, invoice numbers -----
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
export const Counter = getModel('Counter', counterSchema);

export async function nextSequence(name: string, start = 0): Promise<number> {
  const doc = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { new: true, upsert: true }).lean();
  const seq = Number(doc?.seq);
  if (!Number.isFinite(seq)) throw new Error(`Counter ${name} failed`);
  return start + seq;
}

// ----- Setting: key/value config editable from admin -----
const settingSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
export type SettingDoc = InferSchemaType<typeof settingSchema>;
export const Setting = getModel('Setting', settingSchema);

// ----- ActivityLog: who did what in admin -----
const activitySchema = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  actorName: String,
  action: { type: String, required: true, trim: true },
  entity: { type: String, required: true, trim: true, index: true },
  entityId: String,
  meta: Schema.Types.Mixed,
  ip: String,
}, baseOptions);
activitySchema.index({ createdAt: -1 });
export const ActivityLog = getModel('ActivityLog', activitySchema);

// ----- ArchiveRecord: index of compressed archives (records removed from panel) -----
const archiveSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  userEmail: { type: String, lowercase: true, trim: true },
  kind: { type: String, enum: RECORD_KINDS, required: true },
  refId: { type: String, required: true },
  label: String,
  storageKey: { type: String, required: true },
  sizeBytes: { type: Number, min: 0 },
  originalBytes: { type: Number, min: 0 },
  restoredAt: Date,
  restoredBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
archiveSchema.index({ kind: 1, refId: 1 }, { unique: true });
archiveSchema.index({ createdAt: -1 });
export const ArchiveRecord = getModel('ArchiveRecord', archiveSchema);
