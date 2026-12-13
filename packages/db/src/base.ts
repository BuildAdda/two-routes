import { RETENTION_STAGES } from '@tworoutes/shared';
import mongoose, { type Schema } from 'mongoose';

/** Every collection: timestamps, `id` instead of `_id`, no `__v` in JSON. */
export const baseOptions = {
  timestamps: true as const,
  versionKey: false as const,
  toJSON: {
    virtuals: true,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.passwordHash;
      return ret;
    },
  },
};

/** Compile a model; re-compiles cleanly when a file is reloaded in watch mode. */
export function getModel<S extends Schema>(name: string, schema: S) {
  if (mongoose.models[name]) mongoose.deleteModel(name);
  return mongoose.model(name, schema);
}

/** Retention block shared by records that expire (shipments, tickets, chats). */
export const retentionDefinition = {
  closedAt: { type: Date, index: true },
  stage: { type: String, enum: RETENTION_STAGES, default: 'active', index: true },
  noticeAt: Date,
  finalAt: Date,
  removeAt: { type: Date, index: true },
  lastReminderAt: Date,
};

/**
 * Compound indexes for the daily retention job, which filters on the stage and one date
 * (closedAt → notice, finalAt → final / reminders, removeAt → archive).
 */
export function addRetentionIndexes(schema: Schema): void {
  schema.index({ 'retention.stage': 1, 'retention.closedAt': 1 });
  schema.index({ 'retention.stage': 1, 'retention.finalAt': 1 });
  schema.index({ 'retention.stage': 1, 'retention.removeAt': 1 });
}
