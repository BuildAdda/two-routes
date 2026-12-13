import type { NextFunction, Request, Response } from 'express';
import { User } from '@tworoutes/db';
import { canAccess, type AdminModule, type Role } from '@tworoutes/shared';
import { AppError } from '../lib/http';
import { SESSION_COOKIE, verifySession } from '../lib/session';

export interface AuthUser {
  id: string;
  sid: string;
  role: Role;
  name: string;
  email: string;
  phone: string;
  suiteId?: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

function readToken(req: Request): string | undefined {
  // cookie-parser may decode "j:" cookies into objects; only a plain string is a token.
  const cookie: unknown = (req.cookies as Record<string, unknown> | undefined)?.[SESSION_COOKIE];
  if (typeof cookie === 'string' && cookie) return cookie;
  const header = req.headers.authorization?.trim();
  if (!header) return undefined;
  const [scheme, value] = header.split(/\s+/, 2);
  return scheme?.toLowerCase() === 'bearer' && value ? value : undefined;
}

export async function loadUser(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const payload = await verifySession(token);
  if (!payload) return null;
  const user = await User.findById(payload.sub).select('name email phone role suiteId status').lean();
  if (!user || user.status !== 'active') return null;
  return {
    id: String(user._id),
    sid: payload.sid,
    role: user.role as Role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    suiteId: user.suiteId ?? undefined,
  };
}

/** Attaches req.user when a valid session exists; never fails. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    req.user = (await loadUser(readToken(req))) ?? undefined;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await loadUser(readToken(req));
    if (!user) throw AppError.unauthorized();
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireCustomer(req: Request, _res: Response, next: NextFunction): void {
  if (req.user?.role !== 'customer') return next(AppError.forbidden('Customer account required'));
  next();
}

/** Staff only; passes when the role may open ANY of the modules. */
export function requireAnyModule(...modules: AdminModule[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const role = req.user?.role;
    if (!role || role === 'customer') return next(AppError.forbidden('Staff account required'));
    if (!modules.some((m) => canAccess(role, m))) return next(AppError.forbidden(`Your role cannot open ${modules.join(' / ')}`));
    next();
  };
}

/** Staff only, and only for modules their role allows. */
export function requireModule(module: AdminModule) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const role = req.user?.role;
    if (!role || role === 'customer') return next(AppError.forbidden('Staff account required'));
    if (!canAccess(role, module)) return next(AppError.forbidden(`Your role cannot open ${module}`));
    next();
  };
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) return next(AppError.forbidden());
    next();
  };
}

/** Typed accessor; requireAuth guarantees presence. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}
