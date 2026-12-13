import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Paginated } from '@tworoutes/shared';

/** Expected errors (bad input, not found, forbidden). Anything else is a 500. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string, details?: Record<string, string[]>) {
    return new AppError(400, 'BAD_REQUEST', message, details);
  }
  static unauthorized(message = 'Please log in') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'You do not have access to this') {
    return new AppError(403, 'FORBIDDEN', message);
  }
  static notFound(what = 'Record') {
    return new AppError(404, 'NOT_FOUND', `${what} not found`);
  }
  static conflict(message: string) {
    return new AppError(409, 'CONFLICT', message);
  }
  static tooMany(message = 'Too many requests, please wait a moment') {
    return new AppError(429, 'RATE_LIMITED', message);
  }
}

/** Wraps async handlers so every rejection reaches the error middleware. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export function ok<T>(res: Response, data: T, status = 200): Response {
  return res.status(status).json({ ok: true, data });
}

export function paginated<T>(items: T[], total: number, page: number, limit: number): Paginated<T> {
  // Guard against limit 0 (Infinity pages) and negative totals from bad callers.
  const pages = limit > 0 ? Math.ceil(Math.max(total, 0) / limit) : 1;
  return { items, total, page, limit, pages: Math.max(pages, 1) };
}

/** Documents to skip for a 1-based page (never negative). */
export function pageSkip(page: number, limit: number): number {
  return Math.max(Math.trunc(page) - 1, 0) * Math.max(Math.trunc(limit), 0);
}

type SortSpec = Record<string, 1 | -1>;

/**
 * Turn a "key" / "-key" sort param into a Mongo sort, using only the endpoint's allow-list (key -> field).
 * Unknown or missing keys fall back to the default; _id is added so equal values page in a stable order.
 */
export function listSort(
  sort: string | undefined,
  allowed: Record<string, string>,
  fallback: SortSpec,
): SortSpec {
  const raw = sort?.trim() ?? '';
  const desc = raw.startsWith('-');
  const key = desc ? raw.slice(1) : raw;
  const field = key && Object.prototype.hasOwnProperty.call(allowed, key) ? allowed[key] : undefined;
  const base: SortSpec = field ? { [field]: desc ? -1 : 1 } : { ...fallback };
  if (!('_id' in base)) base._id = field ? (desc ? -1 : 1) : -1;
  return base;
}

/** Mongo range for an optional from/to pair (either end may be missing); undefined when neither is a valid date. */
export function dateRangeFilter(
  from?: Date | null,
  to?: Date | null,
): { $gte?: Date; $lte?: Date } | undefined {
  const valid = (d?: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime());
  const range: { $gte?: Date; $lte?: Date } = {};
  if (valid(from)) range.$gte = from;
  if (valid(to)) range.$lte = to;
  return range.$gte || range.$lte ? range : undefined;
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Read a validated value placed on req by the validate middleware. */
export function body<T>(req: Request): T {
  return req.body as T;
}
export function query<T>(req: Request): T {
  return (req as Request & { validatedQuery: T }).validatedQuery;
}
