import { CURRENCIES, KYC_STATUS, ROLES, USER_STATUS } from '@tworoutes/shared';
import { Schema, type InferSchemaType } from 'mongoose';
import { baseOptions, getModel } from '../base';
import { consentRecordSchema } from './storefront';

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  phone: { type: String, required: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, default: 'customer', index: true },
  suiteId: { type: String, unique: true, sparse: true, trim: true },
  status: { type: String, enum: USER_STATUS, default: 'active' },
  emailVerified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false },
  kycStatus: { type: String, enum: KYC_STATUS, default: 'none' },
  kycDocs: [{ name: { type: String, trim: true }, url: { type: String, trim: true }, uploadedAt: Date }],
  currency: { type: String, enum: CURRENCIES, default: 'INR' },
  whatsappOptIn: { type: Boolean, default: true },
  notificationPrefs: {
    email: { type: Boolean, default: true },
    whatsapp: { type: Boolean, default: true },
    inApp: { type: Boolean, default: true },
  },
  walletBalanceINR: { type: Number, default: 0, min: 0 },
  /** First legal consent time (kept for compatibility; details live in consents[]). */
  consentAt: Date,
  /** Append-only log of Terms / Privacy / marketing consents. Never edit or remove rows. */
  consents: { type: [consentRecordSchema], default: [] },
  /** Latest marketing choice (email or WhatsApp promotions). */
  marketingOptIn: { type: Boolean, default: false },
  lastLoginAt: Date,
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
userSchema.index({ name: 'text', email: 'text', suiteId: 'text' });
// Admin customer / staff lists and reports filter by role and sort or range on createdAt.
userSchema.index({ role: 1, createdAt: -1 });

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = getModel('User', userSchema);
