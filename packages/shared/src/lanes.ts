// Pure shipping-lane rules shared by the API (validation, quotes) and tests.
// Lane rows come from the LaneCountry collection; nothing here touches the DB.
import { z } from 'zod';
import type { PublicLanes } from './storefront';

export interface LaneLike {
  code: string;
  name: string;
  isOrigin?: boolean | null;
  isDestination?: boolean | null;
  zone?: string | null;
  active?: boolean | null;
  order?: number | null;
  note?: string | null;
}

const byOrder = (a: LaneLike, b: LaneLike) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name);

export const isActiveOrigin = (l: LaneLike | undefined | null): boolean => Boolean(l && l.active !== false && l.isOrigin);
export const isActiveDestination = (l: LaneLike | undefined | null): boolean => Boolean(l && l.active !== false && l.isDestination);

/** Admin-side rule check on the full list after a change. Returns error messages (empty = OK). */
export function validateLaneRules(lanes: LaneLike[]): string[] {
  const errors: string[] = [];
  if (!lanes.some(isActiveOrigin)) {
    errors.push('At least one active origin country must remain (customers need a country to ship from).');
  }
  const seen = new Set<string>();
  for (const l of lanes) {
    const code = l.code.toUpperCase();
    if (seen.has(code)) errors.push(`Country ${code} is listed twice.`);
    seen.add(code);
  }
  return errors;
}

/** Country → zone map used by the price engine. Only active destinations with a zone. */
export function buildCountryZones(lanes: LaneLike[]): Record<string, string> {
  const zones: Record<string, string> = {};
  for (const l of lanes) {
    const zone = l.zone?.trim();
    if (isActiveDestination(l) && zone) zones[l.code.toUpperCase()] = zone;
  }
  return zones;
}

/** Read-only view for the website (only active rows). */
export function toPublicLanes(lanes: LaneLike[]): PublicLanes {
  const sorted = [...lanes].sort(byOrder);
  const origins = sorted.filter(isActiveOrigin).map((l) => ({ code: l.code, name: l.name }));
  const destinations = sorted.filter(isActiveDestination).map((l) => {
    const zone = l.zone?.trim() || undefined;
    return { code: l.code, name: l.name, zone, note: l.note ?? undefined, quotable: Boolean(zone) };
  });
  return { origins, destinations, defaultOrigin: origins[0]?.code ?? null };
}

export type LaneCheck =
  | { ok: true; origin: string; destination: string; zone: string | null; quotable: boolean }
  | { ok: false; message: string };

/**
 * Quote / shipment rule: origin must be an active origin (defaults to the first one),
 * destination an active destination, and the two must differ.
 * A destination without a zone is allowed but not quotable ("contact us for a quote").
 */
export function checkLane(lanes: LaneLike[], destination: string, origin?: string | null): LaneCheck {
  const map = new Map(lanes.map((l) => [l.code.toUpperCase(), l]));
  const dest = destination.trim().toUpperCase();
  const fallbackOrigin = toPublicLanes(lanes).defaultOrigin;
  const from = (origin?.trim().toUpperCase() || fallbackOrigin) ?? '';
  if (!from) return { ok: false, message: 'Shipping is not available right now. Please contact us.' };
  const originLane = map.get(from);
  if (!isActiveOrigin(originLane)) return { ok: false, message: `We do not ship from ${originLane?.name ?? from}.` };
  const destLane = map.get(dest);
  if (!isActiveDestination(destLane)) return { ok: false, message: `We do not ship to ${destLane?.name ?? dest} yet.` };
  if (from === dest) return { ok: false, message: 'The origin and destination country cannot be the same.' };
  const zone = destLane?.zone?.trim() || null;
  return { ok: true, origin: from, destination: dest, zone, quotable: Boolean(zone) };
}

export const CONTACT_FOR_QUOTE_MESSAGE = 'We ship to this country but online prices are not available yet. Please contact us for a quote.';

// ---------- Admin input ----------
export const LANE_ROLES = ['origin', 'destination'] as const;
export const laneListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  role: z.enum(LANE_ROLES).optional(),
  active: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true' || v === '1')),
});
export const laneBulkSchema = z.object({
  codes: z.array(z.string().trim().length(2).toUpperCase()).min(1).max(300),
  set: z
    .object({
      isDestination: z.boolean().optional(),
      isOrigin: z.boolean().optional(),
      active: z.boolean().optional(),
      zone: z.string().trim().max(20).optional(),
    })
    .refine((s) => Object.values(s).some((v) => v !== undefined), 'Choose at least one change'),
});
export type LaneBulkInput = z.infer<typeof laneBulkSchema>;
