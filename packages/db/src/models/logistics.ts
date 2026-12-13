import { CUSTOMS_PURPOSES, PARCEL_STATUS, SERVICE_CODES, SHIPMENT_STATUS } from '@tworoutes/shared';
import { Schema, type InferSchemaType } from 'mongoose';
import { addRetentionIndexes, baseOptions, getModel, retentionDefinition } from '../base';

// ----- Address book (delivery addresses abroad) -----
const addressSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  label: { type: String, required: true, trim: true },
  fullName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  line1: { type: String, required: true, trim: true },
  line2: { type: String, trim: true },
  city: { type: String, required: true, trim: true },
  state: { type: String, required: true, trim: true },
  postalCode: { type: String, required: true, trim: true },
  country: { type: String, required: true, uppercase: true, trim: true, minlength: 2, maxlength: 2 },
  isDefault: { type: Boolean, default: false },
}, baseOptions);
export type AddressDoc = InferSchemaType<typeof addressSchema>;
export const Address = getModel('Address', addressSchema);

// ----- Parcel: one package received (or expected) at the warehouse -----
const dims = { lengthCm: { type: Number, min: 0 }, widthCm: { type: Number, min: 0 }, heightCm: { type: Number, min: 0 } };
const parcelSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true }, // empty while unidentified
  suiteId: { type: String, index: true, trim: true, uppercase: true },
  trackingNumber: { type: String, required: true, trim: true, index: true },
  store: { type: String, trim: true },
  description: { type: String, required: true, trim: true },
  expectedValueINR: { type: Number, min: 0 },
  status: { type: String, enum: PARCEL_STATUS, default: 'expected', index: true },
  weightKg: { type: Number, min: 0 },
  ...dims,
  shelf: { type: String, trim: true },
  photos: { type: [String], default: [] },
  receivedAt: { type: Date, index: true },
  receivedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  shipment: { type: Schema.Types.ObjectId, ref: 'Shipment', index: true },
  /** Country the parcel was received in (origin lane). */
  originCountry: { type: String, uppercase: true, trim: true },
}, baseOptions);
parcelSchema.index({ user: 1, status: 1, createdAt: -1 });
// Inbound receiving matches a pre-alert by tracking number + status.
parcelSchema.index({ trackingNumber: 1, status: 1 });
export type ParcelDoc = InferSchemaType<typeof parcelSchema>;
export const Parcel = getModel('Parcel', parcelSchema);

// ----- Shipment: one outbound box (one or more parcels consolidated) -----
const priceLine = new Schema({ key: String, label: String, amountINR: Number }, { _id: false });
const shipmentSchema = new Schema({
  code: { type: String, required: true, unique: true, trim: true, uppercase: true }, // e.g. TRS-100045
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  parcels: [{ type: Schema.Types.ObjectId, ref: 'Parcel' }],
  /** Origin lane (country code) the box ships from; destination = address.country. */
  originCountry: { type: String, uppercase: true, trim: true },
  address: {
    fullName: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    state: String,
    postalCode: String,
    country: String,
  },
  service: { type: String, enum: SERVICE_CODES, required: true },
  insurance: { type: Boolean, default: false },
  repack: { type: Boolean, default: false },
  weightKg: { type: Number, min: 0 },
  ...dims,
  volumetricKg: { type: Number, min: 0 },
  chargeableKg: { type: Number, min: 0 },
  price: {
    lines: [priceLine],
    subtotalINR: Number,
    gstINR: Number,
    totalINR: Number,
    dutyEstimateINR: Number,
    finalised: { type: Boolean, default: false }, // true after warehouse weighs the packed box
    paidINR: { type: Number, default: 0, min: 0 },
    balanceDueINR: { type: Number, default: 0 }, // > 0 when the packed box costs more than paid
  },
  customs: {
    purpose: { type: String, enum: CUSTOMS_PURPOSES },
    items: [{ description: String, hsCode: String, category: String, quantity: Number, valueINR: Number, _id: false }],
    declaredValueINR: Number,
    flagged: [{ name: String, level: String, _id: false }],
    submittedAt: Date,
  },
  status: { type: String, enum: SHIPMENT_STATUS, default: 'draft', index: true },
  carrier: { type: String, trim: true },
  trackingNumber: { type: String, trim: true },
  labelUrl: String,
  events: [{ status: String, note: String, at: { type: Date, default: Date.now }, _id: false }],
  paidAt: Date,
  deliveredAt: Date,
  retention: retentionDefinition,
}, baseOptions);
shipmentSchema.index({ user: 1, createdAt: -1 });
shipmentSchema.index({ status: 1, updatedAt: -1 });
// Admin shipment list (no status filter) sorts by updatedAt; reports range on createdAt.
shipmentSchema.index({ updatedAt: -1 });
shipmentSchema.index({ createdAt: -1 });
addRetentionIndexes(shipmentSchema);
export type ShipmentDoc = InferSchemaType<typeof shipmentSchema>;
export const Shipment = getModel('Shipment', shipmentSchema);
