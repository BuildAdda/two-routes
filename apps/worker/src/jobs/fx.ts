import type { Redis } from 'ioredis';
import { getSetting, setSetting } from '@tworoutes/db';
import { FX_REDIS_KEY } from '@tworoutes/shared';
import { env } from '../env';
import { logger } from '../logger';

/** Sanity range: a broken feed must never silently mis-price everything. */
const MIN_INR_PER_USD = 50;
const MAX_INR_PER_USD = 200;

/** Fetches USD→INR, stores it in Redis (read by the API) and as the last known rate in Mongo. */
export async function refreshFxRate(redis: Redis): Promise<number> {
  const response = await fetch(env.FX_API_URL, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`FX API returned ${response.status}`);
  const data = (await response.json()) as { rates?: Record<string, unknown> | null; result?: string } | null;
  const inr = data?.rates?.INR;
  if (typeof inr !== 'number' || !Number.isFinite(inr) || inr < MIN_INR_PER_USD || inr > MAX_INR_PER_USD) {
    throw new Error(`FX API gave an invalid INR rate: ${String(inr)}`);
  }

  const updatedAt = new Date().toISOString();
  const source = new URL(env.FX_API_URL).hostname;
  await redis.set(FX_REDIS_KEY, JSON.stringify({ inrPerUsd: inr, source, updatedAt }), 'EX', 24 * 3600);
  const current = await getSetting('fx');
  await setSetting('fx', { ...current, lastRate: inr, lastSource: source, lastUpdatedAt: updatedAt });
  logger.info({ inr }, 'FX rate updated');
  return inr;
}
