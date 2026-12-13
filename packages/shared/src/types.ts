// API response shapes shared between server and clients.

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiError {
  ok: false;
  error: { code: string; message: string; details?: Record<string, string[]> };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: import('./constants').Role;
  suiteId?: string;
  currency: import('./constants').Currency;
  emailVerified: boolean;
}

export interface FxInfo {
  inrPerUsd: number;
  source: string;
  updatedAt: string;
  markupPct: number;
}
