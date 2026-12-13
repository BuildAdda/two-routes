// Shapes returned by the API (lean Mongo documents use `_id`).

export interface Parcel {
  _id: string;
  trackingNumber: string;
  store?: string;
  description: string;
  status: string;
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  photos: string[];
  receivedAt?: string;
  createdAt: string;
  shipment?: string | null;
}

export interface Address {
  _id: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface PriceLine {
  key: string;
  label: string;
  amountINR: number;
}

export interface Shipment {
  _id: string;
  id?: string;
  code: string;
  status: string;
  service: string;
  insurance?: boolean;
  repack?: boolean;
  weightKg?: number;
  chargeableKg?: number;
  volumetricKg?: number;
  address?: { fullName?: string; line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; country?: string };
  price?: {
    lines: PriceLine[];
    subtotalINR: number;
    gstINR: number;
    totalINR: number;
    dutyEstimateINR?: number;
    paidINR?: number;
    balanceDueINR?: number;
    finalised?: boolean;
  };
  customs?: {
    purpose?: string;
    items?: { description: string; hsCode?: string; category: string; quantity: number; valueINR: number }[];
    declaredValueINR?: number;
    submittedAt?: string;
    flagged?: { name: string; level: string }[];
  };
  carrier?: string;
  trackingNumber?: string;
  events: { status: string; note?: string; at: string }[];
  parcels?: Parcel[] | string[];
  createdAt: string;
}

export interface Payment {
  _id: string;
  purpose: string;
  gateway: string;
  currency: 'INR' | 'USD';
  amount: number;
  amountINR: number;
  status: string;
  refundedINR?: number;
  createdAt: string;
  shipment?: { code: string } | null;
}

export interface Invoice {
  _id: string;
  number: string;
  totalINR: number;
  currency: string;
  totalInCurrency?: number;
  issuedAt: string;
}

export interface Ticket {
  _id: string;
  code: string;
  subject: string;
  category: string;
  status: string;
  shipmentCode?: string;
  lastMessageAt: string;
  createdAt: string;
  messages?: { _id: string; from: 'customer' | 'staff' | 'system'; authorName?: string; body: string; attachments?: string[]; at: string }[];
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  readAt?: string | null;
  createdAt: string;
}

export interface CheckoutResult {
  paymentId: string;
  gateway: 'mock' | 'razorpay' | 'stripe' | 'wallet';
  status: string;
  amount: number;
  currency: 'INR' | 'USD';
  /** amount is in paise; Razorpay is INR-only (the API forces currency INR). */
  razorpay?: { orderId: string; keyId: string; amount?: number; currency?: string };
  redirectUrl?: string;
}
