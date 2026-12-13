import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { AppError } from './http';
import { logger } from './logger';
import { redis } from './redis';

const TTL_SEC = 10 * 60;
const MAX_ATTEMPTS = 5;

const hash = (code: string) => createHash('sha256').update(code).digest();

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s()-]/g, '');
}

export function normalizeIdentifier(identifier: string): { email?: string; phone?: string } {
  const value = identifier.trim();
  return value.includes('@') ? { email: value.toLowerCase() } : { phone: normalizePhone(value) };
}

const RESEND_COOLDOWN_SEC = 60;

/** Same key for "+91 98765 43210" and "+919876543210", or any e-mail casing. */
function canonical(identifier: string): string {
  const n = normalizeIdentifier(identifier);
  return n.email ?? n.phone ?? identifier.trim().toLowerCase();
}
const key = (purpose: string, identifier: string) => `otp:${purpose}:${canonical(identifier)}`;

/**
 * Per-account resend guard (on top of the per-IP rate limit): one new code per minute
 * per purpose + identifier, so nobody can flood a customer's inbox/WhatsApp.
 * Returns false while the cooldown is active.
 */
export async function claimOtpSend(purpose: string, identifier: string): Promise<boolean> {
  const res = await redis.set(`otp-cooldown:${purpose}:${canonical(identifier)}`, '1', 'EX', RESEND_COOLDOWN_SEC, 'NX');
  return res === 'OK';
}

/** Creates a 6-digit code (hashed in Redis, expires in 10 minutes). */
export async function issueOtp(purpose: string, identifier: string): Promise<string> {
  const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
  await redis.set(key(purpose, identifier), JSON.stringify({ h: hash(code).toString('hex'), a: 0 }), 'EX', TTL_SEC);
  return code;
}

interface StoredOtp {
  h: string;
  a: number;
}

/** Corrupt/unexpected Redis values count as "no code" instead of crashing with a 500. */
function parseStored(raw: string): StoredOtp | null {
  try {
    const value = JSON.parse(raw) as Partial<StoredOtp> | null;
    if (typeof value?.h === 'string' && /^[a-f0-9]{64}$/.test(value.h) && typeof value.a === 'number') return { h: value.h, a: value.a };
  } catch (err) {
    logger.warn({ err }, 'Stored OTP is not valid JSON');
    return null;
  }
  logger.warn('Stored OTP has an unexpected shape');
  return null;
}

/** Throws on wrong/expired code; the code is single-use. */
export async function consumeOtp(purpose: string, identifier: string, code: string): Promise<void> {
  const k = key(purpose, identifier);
  const raw = await redis.get(k);
  if (!raw) throw AppError.badRequest('The code has expired. Please request a new one.');
  const stored = parseStored(raw);
  if (!stored) {
    await redis.del(k);
    throw AppError.badRequest('The code has expired. Please request a new one.');
  }
  if (stored.a >= MAX_ATTEMPTS) {
    await redis.del(k);
    throw AppError.tooMany('Too many wrong attempts. Please request a new code.');
  }
  const matches = timingSafeEqual(Buffer.from(stored.h, 'hex'), hash(code));
  if (!matches) {
    const ttl = await redis.ttl(k);
    await redis.set(k, JSON.stringify({ ...stored, a: stored.a + 1 }), 'EX', Math.max(ttl, 1));
    throw AppError.badRequest('Wrong code. Please check and try again.');
  }
  await redis.del(k);
}
