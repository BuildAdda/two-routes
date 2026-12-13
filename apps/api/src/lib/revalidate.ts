// Tells the Next.js website to drop cached pages after content changes.
// POST ${WEB_URL}/api/revalidate  header x-revalidate-secret, body { tags }.
// Never throws: a failed revalidation only means the web shows old content until its TTL.
import type { RevalidateTag } from '@tworoutes/shared';
import { env } from '../config/env';
import { logger } from './logger';

const TIMEOUT_MS = 5_000;

export function revalidateUrl(): string {
  const base = (env.WEB_INTERNAL_URL ?? env.WEB_URL).replace(/\/+$/, '');
  return `${base}/api/revalidate`;
}

/** Fire-and-log. Awaitable so tests/seed can wait, but callers never need a try/catch. */
export async function revalidate(tags: (RevalidateTag | string)[]): Promise<boolean> {
  const unique = [...new Set(tags.filter(Boolean))];
  if (unique.length === 0) return true;
  if (!env.REVALIDATE_SECRET) {
    logger.debug({ tags: unique }, 'Revalidate skipped: REVALIDATE_SECRET not set');
    return false;
  }
  try {
    const response = await fetch(revalidateUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': env.REVALIDATE_SECRET },
      body: JSON.stringify({ tags: unique }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      logger.warn({ tags: unique, status: response.status }, 'Web revalidation was refused');
      return false;
    }
    return true;
  } catch (err) {
    logger.warn({ err, tags: unique }, 'Web revalidation failed (site will refresh after its cache time)');
    return false;
  }
}

/** Same as revalidate() but does not delay the HTTP response. */
export function revalidateLater(tags: (RevalidateTag | string)[]): void {
  void revalidate(tags);
}
