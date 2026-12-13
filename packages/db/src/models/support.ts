import {
  CHAT_CHANNELS,
  CHAT_MODES,
  LEAD_SOURCES,
  LEAD_STATUS,
  NOTIFICATION_TYPES,
  TICKET_CATEGORIES,
  TICKET_STATUS,
} from '@tworoutes/shared';
import { Schema, type InferSchemaType } from 'mongoose';
import { addRetentionIndexes, baseOptions, getModel, retentionDefinition } from '../base';

// ----- Support ticket -----
const ticketSchema = new Schema({
  code: { type: String, required: true, unique: true, trim: true }, // TKT-10023
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  subject: { type: String, required: true, trim: true },
  category: { type: String, enum: TICKET_CATEGORIES, required: true },
  shipmentCode: { type: String, trim: true },
  status: { type: String, enum: TICKET_STATUS, default: 'open', index: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  messages: [
    {
      from: { type: String, enum: ['customer', 'staff', 'system'], required: true },
      author: { type: Schema.Types.ObjectId, ref: 'User' },
      authorName: String,
      body: { type: String, required: true },
      attachments: [String],
      at: { type: Date, default: Date.now },
    },
  ],
  lastMessageAt: { type: Date, default: Date.now, index: true },
  retention: retentionDefinition,
}, baseOptions);
// Ticket lists (admin by status, customer by user) sort by last activity; auto-close uses status + lastMessageAt.
ticketSchema.index({ status: 1, lastMessageAt: -1 });
ticketSchema.index({ user: 1, lastMessageAt: -1 });
addRetentionIndexes(ticketSchema);
export type TicketDoc = InferSchemaType<typeof ticketSchema>;
export const Ticket = getModel('Ticket', ticketSchema);

// ----- Chat: one conversation (web widget or WhatsApp) -----
const chatSessionSchema = new Schema({
  channel: { type: String, enum: CHAT_CHANNELS, required: true },
  mode: { type: String, enum: CHAT_MODES, default: 'bot', index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  visitorId: { type: String, index: true }, // anonymous web visitors
  waPhone: { type: String, index: true }, // WhatsApp number
  name: { type: String, trim: true },
  email: { type: String, lowercase: true, trim: true },
  agent: { type: Schema.Types.ObjectId, ref: 'User' },
  unreadForAgent: { type: Number, default: 0, min: 0 },
  lastMessageAt: { type: Date, default: Date.now, index: true },
  lastMessagePreview: String,
  retention: retentionDefinition,
}, baseOptions);
// Agent inbox: filter by mode, unread first, newest first. Auto-close: mode + lastMessageAt.
chatSessionSchema.index({ mode: 1, unreadForAgent: -1, lastMessageAt: -1 });
addRetentionIndexes(chatSessionSchema);
export const ChatSession = getModel('ChatSession', chatSessionSchema);

const chatMessageSchema = new Schema({
  session: { type: Schema.Types.ObjectId, ref: 'ChatSession', required: true, index: true },
  from: { type: String, enum: ['visitor', 'bot', 'agent', 'system'], required: true },
  agent: { type: Schema.Types.ObjectId, ref: 'User' },
  text: { type: String, required: true },
  meta: Schema.Types.Mixed,
}, baseOptions);
chatMessageSchema.index({ session: 1, createdAt: 1 });
export const ChatMessage = getModel('ChatMessage', chatMessageSchema);

// ----- Lead: contact form, support form, chat hand-off -----
const leadSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  phone: { type: String, trim: true },
  subject: { type: String, trim: true },
  message: { type: String, required: true, trim: true },
  source: { type: String, enum: LEAD_SOURCES, required: true, index: true },
  status: { type: String, enum: LEAD_STATUS, default: 'new', index: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
  notes: [{ text: String, by: Schema.Types.ObjectId, byName: String, at: Date, _id: false }],
  ip: String,
}, baseOptions);
leadSchema.index({ createdAt: -1 });
export type LeadDoc = InferSchemaType<typeof leadSchema>;
export const Lead = getModel('Lead', leadSchema);

// ----- In-app notification -----
const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: NOTIFICATION_TYPES, required: true },
  title: { type: String, required: true, trim: true },
  body: { type: String, required: true, trim: true },
  link: { type: String, trim: true },
  readAt: Date,
}, baseOptions);
notificationSchema.index({ user: 1, createdAt: -1 });
// Unread badge count: { user, readAt: null }.
notificationSchema.index({ user: 1, readAt: 1 });
// In-app alerts older than 180 days are removed automatically.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });
export const Notification = getModel('Notification', notificationSchema);
