import { randomBytes } from 'node:crypto';
import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import { ROLES, objectId, type Role } from '@tworoutes/shared';
import { z } from 'zod';
import { env, isProd } from '../config/env';
import { logger } from './logger';
import { redis } from './redis';

export const SESSION_COOKIE = 'tr_session';
/** Non-secret hint so static pages can show "My account" without a server round-trip. */
export const LOGGED_IN_HINT = 'tr_li';
const ttlSec = env.SESSION_DAYS * 24 * 3600;

/** Shape check: a validly-signed token must still carry the fields we rely on. */
const tokenPayloadSchema = z.object({
  sub: objectId,
  role: z.enum(ROLES),
  sid: z.string().regex(/^[a-f0-9]{32}$/),
});

type TokenPayload = z.infer<typeof tokenPayloadSchema>;

/** Session = signed JWT in an httpOnly cookie + a Redis key so logout/blocking works instantly. */
export async function createSession(res: Response, userId: string, role: Role): Promise<string> {
  const sid = randomBytes(16).toString('hex');
  await redis.set(`session:${sid}`, userId, 'EX', ttlSec);
  await redis.sadd(`user-sessions:${userId}`, sid);
  await redis.expire(`user-sessions:${userId}`, ttlSec);
  const token = jwt.sign({ sub: userId, role, sid } satisfies TokenPayload, env.JWT_SECRET, { expiresIn: ttlSec });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE || isProd,
    sameSite: 'lax',
    maxAge: ttlSec * 1000,
    path: '/',
  });
  res.cookie(LOGGED_IN_HINT, role === 'customer' ? '1' : 'staff', { httpOnly: false, secure: env.COOKIE_SECURE || isProd, sameSite: 'lax', maxAge: ttlSec * 1000, path: '/' });
  return token;
}

export async function verifySession(token: string): Promise<TokenPayload | null> {
  let payload: TokenPayload;
  try {
    const parsed = tokenPayloadSchema.safeParse(jwt.verify(token, env.JWT_SECRET));
    if (!parsed.success) {
      logger.warn('Session token has an unexpected payload; treating as logged out');
      return null;
    }
    payload = parsed.data;
  } catch (err) {
    // Expired, malformed or tampered token: treat as logged out (expected, so debug only).
    if (err instanceof jwt.JsonWebTokenError) {
      logger.debug({ reason: err.message }, 'Session token rejected');
      return null;
    }
    throw err;
  }
  try {
    const owner = await redis.get(`session:${payload.sid}`);
    return owner === payload.sub ? payload : null;
  } catch (err) {
    // Redis unavailable: fail closed (logged out) but make the outage visible.
    logger.error({ err }, 'Session lookup failed');
    return null;
  }
}

export async function destroySession(res: Response, sid?: string): Promise<void> {
  if (sid) await redis.del(`session:${sid}`);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.clearCookie(LOGGED_IN_HINT, { path: '/' });
}

/** Used when a user is blocked or changes password. */
export async function destroyAllSessions(userId: string): Promise<void> {
  const sids = await redis.smembers(`user-sessions:${userId}`);
  if (sids.length > 0) await redis.del(...sids.map((s) => `session:${s}`));
  await redis.del(`user-sessions:${userId}`);
}
