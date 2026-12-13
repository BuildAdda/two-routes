import rateLimit from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { redis } from '../lib/redis';

/** Redis-backed limits so they work across several API containers. */
function limiter(prefix: string, windowMs: number, limit: number) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    store: new RedisStore({
      prefix: `rl:${prefix}:`,
      sendCommand: (command: string, ...args: string[]) => redis.call(command, ...args) as Promise<RedisReply>,
    }),
    handler: (_req, res) => {
      res.status(429).json({ ok: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, please wait a moment' } });
    },
  });
}

export const apiLimiter = limiter('api', 60_000, 300);
export const authLimiter = limiter('auth', 15 * 60_000, 20);
export const otpLimiter = limiter('otp', 15 * 60_000, 6);
export const formLimiter = limiter('form', 60 * 60_000, 10);
export const quoteLimiter = limiter('quote', 60_000, 60);
