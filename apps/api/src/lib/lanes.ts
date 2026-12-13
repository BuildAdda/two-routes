// Shipping lanes service: cached read of LaneCountry rows + helpers used by quotes,
// shipments, addresses, customs and public settings.
import { LaneCountry } from '@tworoutes/db';
import {
  buildCountryZones,
  buildSeedLanes,
  checkLane,
  isActiveDestination,
  toPublicLanes,
  type LaneLike,
  type PublicLanes,
} from '@tworoutes/shared';
import { AppError } from './http';
import { logger } from './logger';
import { bust, cached } from './redis';

export const LANES_CACHE = 'cache:lanes';
const TTL_SEC = 600;

export interface LaneRow extends LaneLike {
  id: string;
  warehouseAddress?: { line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; phone?: string } | null;
}

/** All lane rows (active + inactive), sorted by order then name. Cached in Redis. */
export async function getLanes(): Promise<LaneRow[]> {
  return cached(LANES_CACHE, TTL_SEC, async () => {
    const rows = await LaneCountry.find().sort({ order: 1, name: 1 }).lean();
    if (rows.length === 0) {
      // Fresh database before the seed: fall back to the default lanes so the site still works.
      logger.warn('No shipping lanes in the database yet; using built-in defaults (run the seed)');
      return buildSeedLanes().map((l) => ({ ...l, id: `default:${l.code}` }));
    }
    return rows.map((r) => ({
      id: String(r._id),
      code: r.code,
      name: r.name,
      isOrigin: r.isOrigin ?? false,
      isDestination: r.isDestination ?? false,
      zone: r.zone ?? undefined,
      active: r.active ?? true,
      order: r.order ?? 0,
      note: r.note ?? undefined,
      warehouseAddress: r.warehouseAddress ?? undefined,
    }));
  });
}

export async function clearLanesCache(): Promise<void> {
  // Public settings embed lanes + countries, so they go too.
  await bust(LANES_CACHE, 'cache:public:settings', 'cache:public:sitemap');
}

export async function getPublicLanes(): Promise<PublicLanes> {
  return toPublicLanes(await getLanes());
}

/** Country → zone map for the price engine (lane.zone is the single source of truth). */
export async function getLaneZones(): Promise<Record<string, string>> {
  return buildCountryZones(await getLanes());
}

/** Throws a clear 400 when the lane is not allowed. Non-quotable destinations pass (quotable=false). */
export async function requireLane(destination: string, origin?: string | null) {
  const result = checkLane(await getLanes(), destination, origin);
  if (!result.ok) throw AppError.badRequest(result.message);
  return result;
}

/** Addresses: country must be an active destination. */
export async function requireDestination(country: string): Promise<void> {
  const code = country.trim().toUpperCase();
  const lane = (await getLanes()).find((l) => l.code === code);
  if (!isActiveDestination(lane)) {
    throw AppError.badRequest(`We do not deliver to ${lane?.name ?? code} yet. Please choose another country.`);
  }
}
