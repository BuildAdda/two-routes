import { CURRENCIES, PAYMENT_GATEWAYS, PAYMENT_STATUS } from '@tworoutes/shared';
import { Schema, type InferSchemaType } from 'mongoose';
import { baseOptions, getModel } from '../base';

// ----- Payment: one gateway order (shipment payment or wallet top-up) -----
const paymentSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  purpose: { type: String, enum: ['shipment', 'wallet_topup'], required: true },
  shipment: { type: Schema.Types.ObjectId, ref: 'Shipment', index: true },
  gateway: { type: String, enum: PAYMENT_GATEWAYS, required: true },
  currency: { type: String, enum: CURRENCIES, required: true },
  amount: { type: Number, required: true, min: 0 }, // in `currency`
  amountINR: { type: Number, required: true, min: 0 },
  fxRate: Number, // INR per USD locked at checkout
  fxLockedUntil: Date,
  status: { type: String, enum: PAYMENT_STATUS, default: 'created', index: true },
  gatewayOrderId: { type: String, index: true },
  gatewayPaymentId: { type: String, index: { sparse: true } },
  refundedINR: { type: Number, default: 0, min: 0 },
  refunds: [{ amountINR: { type: Number, min: 0 }, reason: { type: String, trim: true }, toWallet: Boolean, by: Schema.Types.ObjectId, at: Date, gatewayRefundId: String, gatewayStatus: String, _id: false }],
  failureReason: String,
  paidAt: Date,
  customerHidden: { type: Boolean, default: false }, // set when the related shipment is archived
}, baseOptions);
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ user: 1, createdAt: -1 });
export type PaymentDoc = InferSchemaType<typeof paymentSchema>;
export const Payment = getModel('Payment', paymentSchema);

// ----- Wallet ledger: every credit/debit, balance stored on user -----
const walletTxnSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['credit', 'debit'], required: true },
  amountINR: { type: Number, required: true, min: 0 },
  balanceAfterINR: { type: Number, required: true },
  reason: { type: String, required: true, trim: true },
  payment: { type: Schema.Types.ObjectId, ref: 'Payment' },
  shipment: { type: Schema.Types.ObjectId, ref: 'Shipment' },
  by: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
walletTxnSchema.index({ user: 1, createdAt: -1 });
export const WalletTxn = getModel('WalletTxn', walletTxnSchema);

// ----- GST invoice -----
const invoiceSchema = new Schema({
  number: { type: String, required: true, unique: true, trim: true }, // TR/2026-27/000123
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  shipment: { type: Schema.Types.ObjectId, ref: 'Shipment', index: true },
  payment: { type: Schema.Types.ObjectId, ref: 'Payment', index: true },
  billTo: { name: String, email: String, phone: String, address: String },
  lines: [{ label: String, amountINR: Number, _id: false }],
  subtotalINR: Number,
  gstPct: Number,
  gstINR: Number,
  totalINR: Number,
  currency: { type: String, enum: CURRENCIES },
  totalInCurrency: Number,
  fxRate: Number,
  issuedAt: { type: Date, default: Date.now },
  emailedAt: Date,
  // Invoices are kept for tax law even after the shipment is archived; only hidden from the customer.
  customerHidden: { type: Boolean, default: false },
}, baseOptions);
// Admin and customer invoice lists sort by issue date; reports range on it.
invoiceSchema.index({ issuedAt: -1 });
invoiceSchema.index({ user: 1, issuedAt: -1 });
export type InvoiceDoc = InferSchemaType<typeof invoiceSchema>;
export const Invoice = getModel('Invoice', invoiceSchema);

// ----- Rate card: the whole price config, versioned. One card is active at a time;
// zones per country come from shipping lanes (LaneCountry.zone). -----
const rateCardSchema = new Schema({
  name: { type: String, required: true, trim: true },
  active: { type: Boolean, default: false, index: true },
  config: { type: Schema.Types.Mixed, required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, baseOptions);
rateCardSchema.index({ active: 1, updatedAt: -1 });
export const RateCard = getModel('RateCard', rateCardSchema);
