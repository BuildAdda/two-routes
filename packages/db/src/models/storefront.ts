// v2.2: shipping lanes, storefront pages (block CMS) and the media library.
import { CONSENT_PURPOSES, CONSENT_SOURCES, MEDIA_FOLDERS, PAGE_KINDS } from '@tworoutes/shared';
import { Schema, type InferSchemaType } from 'mongoose';
import { baseOptions, getModel } from '../base';

// ----- LaneCountry: which countries parcels leave FROM / go TO (owner-controlled) -----
const laneCountrySchema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, minlength: 2, maxlength: 2 },
  name: { type: String, required: true, trim: true },
  isOrigin: { type: Boolean, default: false, index: true },
  isDestination: { type: Boolean, default: false, index: true },
  zone: { type: String, trim: true },
  active: { type: Boolean, default: true, index: true },
  order: { type: Number, default: 0, min: 0 },
  note: { type: String, trim: true },
  warehouseAddress: {
    type: new Schema(
      { line1: String, line2: String, city: String, state: String, postalCode: String, phone: String },
      { _id: false },
    ),
    default: undefined,
  },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
laneCountrySchema.index({ order: 1, name: 1 });
export type LaneCountryDoc = InferSchemaType<typeof laneCountrySchema>;
export const LaneCountry = getModel('LaneCountry', laneCountrySchema);

// ----- StorefrontPage: every website page built from blocks (validated by zod on write) -----
const storefrontPageSchema = new Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  kind: { type: String, enum: PAGE_KINDS, default: 'custom', index: true },
  title: { type: String, required: true, trim: true },
  intro: { type: String, trim: true },
  heroImage: Schema.Types.Mixed,
  blocks: { type: [Schema.Types.Mixed], default: [] },
  seo: { type: Schema.Types.Mixed, default: {} },
  published: { type: Boolean, default: true, index: true },
  inSitemap: { type: Boolean, default: true },
  version: String,
  effectiveDate: Date,
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { ...baseOptions, minimize: false });
// Policy list: kind + published, sorted by slug.
storefrontPageSchema.index({ kind: 1, published: 1, slug: 1 });
export type StorefrontPageDoc = InferSchemaType<typeof storefrontPageSchema>;
export const StorefrontPage = getModel('StorefrontPage', storefrontPageSchema);

// ----- MediaAsset: one image in Google Drive (or local disk in dev) -----
const mediaAssetSchema = new Schema({
  driveFileId: { type: String, required: true, unique: true },
  provider: { type: String, enum: ['drive', 'local'], required: true },
  name: { type: String, required: true, lowercase: true, trim: true },
  folder: { type: String, enum: MEDIA_FOLDERS, required: true, index: true },
  alt: { type: String, required: true, trim: true },
  url: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, default: 0, min: 0 },
  width: { type: Number, min: 0 },
  height: { type: Number, min: 0 },
  checksum: String,
  uploadedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
mediaAssetSchema.index({ folder: 1, name: 1 }, { unique: true });
mediaAssetSchema.index({ name: 'text', alt: 'text' });
export type MediaAssetDoc = InferSchemaType<typeof mediaAssetSchema>;
export const MediaAsset = getModel('MediaAsset', mediaAssetSchema);

/** Sub-schema for user.consents[] (append-only consent log, DPDP Act 2023). */
export const consentRecordSchema = new Schema({
  purpose: { type: String, enum: CONSENT_PURPOSES, required: true },
  granted: { type: Boolean, required: true },
  version: { type: String, required: true },
  at: { type: Date, required: true, default: Date.now },
  ip: String,
  userAgent: String,
  source: { type: String, enum: CONSENT_SOURCES, required: true },
}, { _id: false });
