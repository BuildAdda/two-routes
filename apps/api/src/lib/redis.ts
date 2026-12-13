import { Redis } from 'ioredis';
import { env } from '../config/env';
import { logger } from './logger';

function create(name: string, opts: { forQueue?: boolean } = {}): Redis {
  const client = new Redis(env.REDIS_URL, {
    // BullMQ needs maxRetriesPerRequest = null on its connections.
    maxRetriesPerRequest: opts.forQueue ? null : 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });
  client.on('error', (err) => logger.error({ err, name }, 'Redis error'));
  return client;
}

export const redis = create('main');
export const queueConnection = create('queue', { forQueue: true });

/** Cache-aside helper. Falls back to the loader if Redis fails. */
export async function cached<T>(key: string, ttlSec: number, loader: () => Promise<T>): Promise<T> {
  try {
    const hit = await redis.get(key);
    if (hit) return JSON.parse(hit) as T;
  } catch (err) {
    logger.warn({ err, key }, 'Cache read failed, using database');
  }
  const value = await loader();
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSec);
  } catch (err) {
    logger.warn({ err, key }, 'Cache write failed');
  }
  return value;
}

// Patterns are scanned one at a time; SCAN is cursor-based so the loop must be sequential.
/* eslint-disable no-await-in-loop */
export async function bust(...patterns: string[]): Promise<void> {
  try {
    for (const pattern of patterns) {
      if (!pattern.includes('*')) {
        await redis.del(pattern);
        continue;
      }
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
        cursor = next;
        if (keys.length > 0) await redis.del(...keys);
      } while (cursor !== '0');
    }
  } catch (err) {
    logger.warn({ err, patterns }, 'Cache bust failed');
  }
}
/* eslint-enable no-await-in-loop */
