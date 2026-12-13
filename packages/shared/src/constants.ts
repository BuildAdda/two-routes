// Single source of truth for enums used by web, admin, api and worker.

export const ROLES = ['customer', 'owner', 'warehouse', 'support', 'accounts', 'content'] as const;
export type Role = (typeof ROLES)[number];
export type StaffRole = Exclude<Role, 'customer'>;
export const STAFF_ROLES: StaffRole[] = ['owner', 'warehouse', 'support', 'accounts', 'content'];

/** Admin panel modules (M1–M19 in the Project Flow guide). */
export const ADMIN_MODULES = [
  { key: 'dashboard', label: 'Dashboard & Analytics', group: 'Operations', path: '/' },
  { key: 'inbound', label: 'Inbound Receiving', group: 'Operations', path: '/inbound' },
  { key: 'unidentified', label: 'Unidentified Parcels', group: 'Operations', path: '/unidentified' },
  { key: 'packing', label: 'Consolidation & Packing', group: 'Operations', path: '/packing' },
  { key: 'shipments', label: 'Shipments & Labels', group: 'Operations', path: '/shipments' },
  { key: 'customers', label: 'Customers & KYC', group: 'Business & finance', path: '/customers' },
  { key: 'rates', label: 'Rate Cards & Currency', group: 'Business & finance', path: '/rates' },
  { key: 'lanes', label: 'Shipping Countries', group: 'Business & finance', path: '/lanes' },
  { key: 'payments', label: 'Payments, Refunds & Wallet', group: 'Business & finance', path: '/payments' },
  { key: 'invoices', label: 'GST Invoices', group: 'Business & finance', path: '/invoices' },
  { key: 'reports', label: 'Reports', group: 'Business & finance', path: '/reports' },
  { key: 'storefront', label: 'Website Pages & Policies', group: 'Content & control', path: '/storefront' },
  { key: 'navigation', label: 'Menus, Branding & SEO', group: 'Content & control', path: '/navigation' },
  { key: 'media', label: 'Image Library (Google Drive)', group: 'Content & control', path: '/media' },
  { key: 'cms', label: 'Blog, FAQs & Stores', group: 'Content & control', path: '/cms' },
  { key: 'prohibited', label: 'Prohibited Items List', group: 'Content & control', path: '/prohibited' },
  { key: 'templates', label: 'Email & WhatsApp Templates', group: 'Content & control', path: '/templates' },
  { key: 'staff', label: 'Staff, Roles & Activity Log', group: 'Content & control', path: '/staff' },
  { key: 'inbox', label: 'Chat Inbox & Tickets', group: 'Engagement & data', path: '/inbox' },
  { key: 'banners', label: 'Banner Manager', group: 'Engagement & data', path: '/banners' },
  { key: 'leads', label: 'Leads & Enquiries', group: 'Engagement & data', path: '/leads' },
  { key: 'archive', label: 'Records & Archive', group: 'Engagement & data', path: '/archive' },
  { key: 'routing', label: 'Email Routing & Alerts', group: 'Engagement & data', path: '/routing' },
] as const;
export type AdminModule = (typeof ADMIN_MODULES)[number]['key'];

const ALL_MODULES = ADMIN_MODULES.map((m) => m.key) as AdminModule[];

/** Which staff role can open which admin module. Owner sees everything. */
export const ROLE_MODULES: Record<StaffRole, AdminModule[]> = {
  owner: ALL_MODULES,
  warehouse: ['dashboard', 'inbound', 'unidentified', 'packing', 'shipments'],
  support: ['dashboard', 'customers', 'shipments', 'inbox', 'leads'],
  accounts: ['dashboard', 'customers', 'rates', 'payments', 'invoices', 'reports'],
  content: ['dashboard', 'storefront', 'navigation', 'media', 'cms', 'prohibited', 'templates', 'banners'],
};

export function canAccess(role: Role, module: AdminModule): boolean {
  if (role === 'customer') return false;
  // Null-safe: a role string from old data that is not in ROLE_MODULES gets no access.
  return ROLE_MODULES[role]?.includes(module) ?? false;
}

export const PARCEL_STATUS = ['expected', 'in_locker', 'unidentified', 'packing', 'shipped', 'returned', 'disposed'] as const;
export type ParcelStatus = (typeof PARCEL_STATUS)[number];

export const SHIPMENT_STATUS = [
  'draft',
  'awaiting_payment',
  'paid',
  'packing',
  'ready',
  'shipped',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUS)[number];

/** Allowed next states — the API refuses any other transition. */
export const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  draft: ['awaiting_payment', 'cancelled'],
  awaiting_payment: ['paid', 'draft', 'cancelled'],
  paid: ['packing', 'cancelled'],
  packing: ['ready'],
  ready: ['shipped'],
  shipped: ['in_transit', 'delivered'],
  in_transit: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: [],
  cancelled: [],
};

export const PAYMENT_STATUS = ['created', 'paid', 'failed', 'refunded', 'partially_refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUS)[number];
export const PAYMENT_GATEWAYS = ['mock', 'razorpay', 'stripe', 'wallet'] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

export const TICKET_STATUS = ['open', 'pending', 'resolved', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUS)[number];
export const TICKET_CATEGORIES = ['parcel', 'shipment', 'payment', 'account', 'other'] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const LEAD_STATUS = ['new', 'contacted', 'converted', 'closed'] as const;
export type LeadStatus = (typeof LEAD_STATUS)[number];
export const LEAD_SOURCES = ['contact', 'support', 'chat', 'whatsapp', 'calculator'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const CHAT_CHANNELS = ['web', 'whatsapp'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];
export const CHAT_MODES = ['bot', 'agent', 'closed'] as const;
export type ChatMode = (typeof CHAT_MODES)[number];

export const SERVICE_CODES = ['express', 'standard', 'economy'] as const;
export type ServiceCode = (typeof SERVICE_CODES)[number];

export const CURRENCIES = ['INR', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const BANNER_PLACEMENTS = ['home_hero', 'home_strip', 'dashboard'] as const;
export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number];

export const NOTIFICATION_TYPES = [
  'parcel_received',
  'shipment_update',
  'payment',
  'ticket',
  'records_notice',
  'system',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Account status (customers and staff). */
export const USER_STATUS = ['active', 'blocked'] as const;
export type UserStatus = (typeof USER_STATUS)[number];

export const KYC_STATUS = ['none', 'pending', 'verified', 'rejected'] as const;
export type KycStatus = (typeof KYC_STATUS)[number];

/** Customs declaration purpose on a shipment. */
export const CUSTOMS_PURPOSES = ['gift', 'personal', 'sample', 'commercial'] as const;
export type CustomsPurpose = (typeof CUSTOMS_PURPOSES)[number];

/** Records that go through the retention / archive lifecycle. */
export const RECORD_KINDS = ['shipment', 'ticket', 'chat'] as const;
export const RETENTION_STAGES = ['active', 'notified', 'final', 'removed'] as const;
export type RetentionStage = (typeof RETENTION_STAGES)[number];

export const QUEUES = {
  email: 'email',
  whatsapp: 'whatsapp',
  scheduled: 'scheduled',
} as const;

/** Default retention rules; editable in admin settings (retention.*). */
export const RETENTION_DEFAULTS = { activeDays: 60, noticeDays: 30, downloadDays: 7 } as const;

/**
 * v2.1 priced countries. Kept only as a static fallback (names/zones) for code that
 * runs without the API. Runtime source of truth = shipping lanes (GET /api/public/lanes).
 */
export const COUNTRIES = [
  { code: 'US', name: 'United States', zone: 'Z2' },
  { code: 'CA', name: 'Canada', zone: 'Z2' },
  { code: 'GB', name: 'United Kingdom', zone: 'Z1' },
  { code: 'IE', name: 'Ireland', zone: 'Z1' },
  { code: 'DE', name: 'Germany', zone: 'Z1' },
  { code: 'FR', name: 'France', zone: 'Z1' },
  { code: 'NL', name: 'Netherlands', zone: 'Z1' },
  { code: 'IT', name: 'Italy', zone: 'Z1' },
  { code: 'AE', name: 'United Arab Emirates', zone: 'Z0' },
  { code: 'SA', name: 'Saudi Arabia', zone: 'Z0' },
  { code: 'QA', name: 'Qatar', zone: 'Z0' },
  { code: 'SG', name: 'Singapore', zone: 'Z0' },
  { code: 'MY', name: 'Malaysia', zone: 'Z0' },
  { code: 'AU', name: 'Australia', zone: 'Z3' },
  { code: 'NZ', name: 'New Zealand', zone: 'Z3' },
  { code: 'JP', name: 'Japan', zone: 'Z3' },
  { code: 'IN', name: 'India', zone: 'DOM' },
] as const;
export type CountryCode = (typeof COUNTRIES)[number]['code'];
export const DESTINATION_COUNTRIES = COUNTRIES.filter((c) => c.code !== 'IN');

export const SUITE_PREFIX = 'TR';
export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 100;

/** Redis key where the worker stores the live USD→INR rate. */
export const FX_REDIS_KEY = 'fx:usd_inr';
