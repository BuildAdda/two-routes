// Zod schemas shared by forms (web/admin) and request validation (api).
import { z } from 'zod';
import {
  BANNER_PLACEMENTS,
  CURRENCIES,
  CUSTOMS_PURPOSES,
  KYC_STATUS,
  LEAD_STATUS,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
  PAYMENT_GATEWAYS,
  SERVICE_CODES,
  SHIPMENT_STATUS,
  STAFF_ROLES,
  TICKET_CATEGORIES,
  TICKET_STATUS,
  USER_STATUS,
} from './constants';
import { signupConsentSchema } from './storefront';
import { SLUG_RX, countryCode, optionalCountryCode, optionalText, trimmed } from './zod-helpers';

export const objectId = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const email = z.string().trim().toLowerCase().max(254, 'Email is too long').email('Enter a valid email');
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number');
const password = z
  .string()
  .min(8, 'At least 8 characters')
  .max(72)
  .regex(/[A-Za-z]/, 'Add a letter')
  .regex(/[0-9]/, 'Add a number');
const money = z.coerce.number().min(0).max(10_000_000);
/** Sort position in admin lists. */
const sortOrder = z.coerce.number().int().min(0).max(9999).default(0);
/** Uploaded file / image reference (URL or storage key). */
const fileRef = z.string().trim().min(1).max(500);

// ---------- Common ----------
export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().max(40).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  /** Secondary filter some lists offer (e.g. payment purpose). */
  type: z.string().trim().max(40).optional(),
  /** Sort key from the endpoint's allow-list; a leading "-" means newest/largest first. */
  sort: z
    .string()
    .trim()
    .regex(/^-?[a-zA-Z]{1,30}$/, 'Invalid sort')
    .optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

// ---------- Auth ----------
export const registerSchema = z
  .object({
    name: trimmed(2, 80),
    email,
    phone,
    password,
  })
  .merge(signupConsentSchema);
export const loginSchema = z.object({ identifier: trimmed(3, 120), password: z.string().min(1).max(72) });
export const otpPurpose = z.enum(['verify', 'login', 'reset']);
export const otpRequestSchema = z.object({ identifier: trimmed(3, 120), purpose: otpPurpose });
export const otpVerifySchema = z.object({
  identifier: trimmed(3, 120),
  purpose: otpPurpose,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
});
export const resetPasswordSchema = z.object({
  identifier: trimmed(3, 120),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
  password,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: password,
});

// ---------- Customer profile ----------
export const profileSchema = z.object({
  name: trimmed(2, 80),
  phone,
  currency: z.enum(CURRENCIES),
  whatsappOptIn: z.boolean(),
  notificationPrefs: z.object({ email: z.boolean(), whatsapp: z.boolean(), inApp: z.boolean() }),
});
export const addressSchema = z.object({
  label: trimmed(1, 40),
  fullName: trimmed(2, 80),
  phone,
  line1: trimmed(3, 160),
  line2: optionalText(160),
  city: trimmed(2, 80),
  state: trimmed(2, 80),
  postalCode: trimmed(2, 12),
  country: countryCode,
  isDefault: z.boolean().default(false),
});
export type AddressInput = z.infer<typeof addressSchema>;

// ---------- Parcels ----------
export const preAlertSchema = z.object({
  store: trimmed(2, 80),
  trackingNumber: trimmed(4, 60),
  description: trimmed(2, 200),
  expectedValueINR: money.optional(),
});
export const receiveParcelSchema = z.object({
  suiteId: z
    .string()
    .trim()
    .toUpperCase()
    .max(12)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  trackingNumber: trimmed(4, 60),
  store: optionalText(80),
  description: trimmed(2, 200),
  weightKg: z.coerce.number().positive().max(100),
  lengthCm: z.coerce.number().positive().max(300),
  widthCm: z.coerce.number().positive().max(300),
  heightCm: z.coerce.number().positive().max(300),
  shelf: optionalText(20),
  photos: z.array(fileRef).max(10).default([]),
});
export const assignParcelSchema = z.object({ suiteId: z.string().trim().toUpperCase().min(3).max(12) });

// ---------- Quote / shipments ----------
export const quoteInputSchema = z.object({
  country: countryCode,
  /** Origin country; empty = default origin lane. */
  origin: optionalCountryCode,
  postalCode: z.string().trim().max(12).optional(),
  weightKg: z.coerce.number().positive().max(500),
  lengthCm: z.coerce.number().positive().max(500),
  widthCm: z.coerce.number().positive().max(500),
  heightCm: z.coerce.number().positive().max(500),
  category: z.string().trim().max(60).optional(),
  declaredValueINR: money.optional(),
  insurance: z.coerce.boolean().optional(),
});
export const shipmentCreateSchema = z.object({
  parcelIds: z.array(objectId).min(1, 'Select at least one parcel').max(20),
  addressId: objectId,
  service: z.enum(SERVICE_CODES),
  insurance: z.boolean().default(false),
  repack: z.boolean().default(false),
  /** Origin country; empty = default origin lane. */
  originCountry: optionalCountryCode,
});
export const customsItemSchema = z.object({
  description: trimmed(2, 120),
  hsCode: optionalText(12),
  category: trimmed(2, 60),
  quantity: z.coerce.number().int().min(1).max(999),
  valueINR: money,
});
export const customsSchema = z.object({
  purpose: z.enum(CUSTOMS_PURPOSES),
  items: z.array(customsItemSchema).min(1, 'Add at least one item').max(50),
});
export const shipmentStatusSchema = z.object({
  status: z.enum(SHIPMENT_STATUS),
  note: optionalText(300),
  carrier: optionalText(60),
  trackingNumber: optionalText(60),
});
export const packSchema = z.object({
  weightKg: z.coerce.number().positive().max(100),
  lengthCm: z.coerce.number().positive().max(300),
  widthCm: z.coerce.number().positive().max(300),
  heightCm: z.coerce.number().positive().max(300),
});

// ---------- Payments ----------
export const payShipmentSchema = z.object({
  gateway: z.enum(PAYMENT_GATEWAYS),
  currency: z.enum(CURRENCIES),
});
export const walletTopupSchema = z.object({
  amountINR: z.coerce.number().int().min(100).max(500_000),
  gateway: z.enum(['mock', 'razorpay', 'stripe']),
});
export const refundSchema = z.object({
  amountINR: z.coerce.number().positive().max(10_000_000),
  reason: trimmed(3, 200),
  toWallet: z.boolean(),
});
export const walletAdjustSchema = z.object({
  amountINR: z.coerce
    .number()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((n) => n !== 0, 'Amount cannot be zero'),
  reason: trimmed(3, 200),
});

// ---------- Support ----------
export const ticketCreateSchema = z.object({
  subject: trimmed(3, 120),
  category: z.enum(TICKET_CATEGORIES),
  message: trimmed(5, 4000),
  shipmentCode: optionalText(30),
  attachments: z.array(fileRef).max(5).default([]),
});
export const ticketReplySchema = z.object({
  message: trimmed(1, 4000),
  attachments: z.array(fileRef).max(5).default([]),
});
export const ticketUpdateSchema = z.object({
  status: z.enum(TICKET_STATUS).optional(),
  assignedTo: objectId.nullable().optional(),
});

export const contactSchema = z.object({
  name: trimmed(2, 80),
  email,
  phone: phone.optional().or(z.literal('').transform(() => undefined)),
  subject: trimmed(3, 120),
  message: trimmed(10, 4000),
  source: z.enum(['contact', 'support']).default('contact'),
  website: z.string().max(0, 'Spam detected').optional(), // honeypot: must stay empty
});
export const leadUpdateSchema = z.object({
  status: z.enum(LEAD_STATUS).optional(),
  assignedTo: objectId.nullable().optional(),
  note: optionalText(1000),
});

// ---------- Content (admin) ----------
const seo = z.object({ title: optionalText(70), description: optionalText(170) }).default({});
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(SLUG_RX, 'Use lower-case words joined by hyphens');

export const cmsPageSchema = z.object({
  slug,
  title: trimmed(2, 120),
  body: z.string().max(100_000),
  seo,
  published: z.boolean(),
});
export const blogPostSchema = z.object({
  slug,
  title: trimmed(2, 140),
  excerpt: trimmed(10, 300),
  body: z.string().max(100_000),
  coverImage: optionalText(500),
  /** Alt text for the cover image (v2.2). */
  coverAlt: optionalText(160),
  category: trimmed(2, 40),
  tags: z.array(z.string().trim().max(30)).max(10).default([]),
  seo,
  published: z.boolean(),
});
export const faqSchema = z.object({
  question: trimmed(5, 200),
  answer: trimmed(5, 4000),
  category: trimmed(2, 40),
  order: sortOrder,
  published: z.boolean(),
});
export const storeSchema = z.object({
  name: trimmed(2, 80),
  url: z.string().trim().max(500).url('Enter a full link, e.g. https://www.amazon.in'),
  logo: optionalText(500),
  category: trimmed(2, 40),
  order: sortOrder,
  published: z.boolean(),
});
export const prohibitedSchema = z.object({
  name: trimmed(2, 80),
  keywords: z.array(z.string().trim().max(40)).max(30).default([]),
  /** ISO codes or "*" (all countries); normalised to upper case so lookups match. */
  countries: z.array(z.string().trim().max(2).toUpperCase()).min(1).max(250).default(['*']),
  level: z.enum(['block', 'warn']),
  note: optionalText(300),
});
export const bannerSchema = z.object({
  title: trimmed(2, 120),
  subtitle: optionalText(200),
  ctaText: optionalText(30),
  ctaUrl: optionalText(500),
  imageDesktop: trimmed(1, 500),
  imageMobile: trimmed(1, 500),
  /** Alt text for the banner image (v2.2). */
  imageAlt: optionalText(160),
  placement: z.enum(BANNER_PLACEMENTS),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  order: sortOrder,
  autoScrollSec: z.coerce.number().int().min(0).max(30).default(5),
  active: z.boolean(),
});
export const templateSchema = z.object({
  key: z
    .string()
    .trim()
    .max(60)
    .regex(/^[a-z0-9_.]+$/, 'Use lower-case letters, digits, dots and underscores'),
  channel: z.enum(['email', 'whatsapp']),
  subject: optionalText(150),
  body: trimmed(1, 10_000),
  active: z.boolean(),
});
export const staffSchema = z.object({
  name: trimmed(2, 80),
  email,
  phone,
  role: z.enum(STAFF_ROLES as [string, ...string[]]),
  password: password.optional(),
  status: z.enum(USER_STATUS).default('active'),
});
export const customerAdminUpdateSchema = z.object({
  status: z.enum(USER_STATUS).optional(),
  kycStatus: z.enum(KYC_STATUS).optional(),
});

// ---------- Settings ----------
export const siteSettingsSchema = z.object({
  companyName: trimmed(2, 120),
  legalName: optionalText(160),
  gstin: optionalText(20),
  supportEmail: email,
  contactEmail: email,
  phone: trimmed(5, 30),
  whatsapp: trimmed(5, 30),
  officeAddress: trimmed(5, 400),
  warehouseAddress: z.object({
    line1: trimmed(3, 160),
    line2: optionalText(160),
    city: trimmed(2, 80),
    state: trimmed(2, 80),
    postalCode: trimmed(4, 10),
    phone: trimmed(5, 30),
  }),
  social: z.record(z.string().trim().max(500).url()).default({}),
  mapEmbedUrl: optionalText(1000),
});
export const routingSettingsSchema = z.object({
  ownerEmails: z.array(email).min(1).max(5),
  contactForwardTo: z.array(email).min(1).max(5),
  supportForwardTo: z.array(email).min(1).max(5),
  alertOnNewLead: z.boolean(),
  alertOnNewTicket: z.boolean(),
  alertOnPayment: z.boolean(),
});
export const retentionSettingsSchema = z.object({
  activeDays: z.coerce.number().int().min(7).max(3650),
  noticeDays: z.coerce.number().int().min(1).max(365),
  downloadDays: z.coerce.number().int().min(1).max(60),
});

export const chatMessageSchema = z.object({ text: trimmed(1, 2000) });
