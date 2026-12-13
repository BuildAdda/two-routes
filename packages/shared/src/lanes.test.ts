import { describe, expect, it } from 'vitest';
import { ISO_COUNTRIES, buildSeedLanes, countryName } from './countries';
import { buildCountryZones, checkLane, laneBulkSchema, toPublicLanes, validateLaneRules, type LaneLike } from './lanes';
import { laneCountrySchema } from './storefront';

const lanes: LaneLike[] = [
  { code: 'IN', name: 'India', isOrigin: true, isDestination: false, active: true, order: 0 },
  { code: 'US', name: 'United States', isOrigin: false, isDestination: true, zone: 'Z2', active: true, order: 1 },
  { code: 'GB', name: 'United Kingdom', isOrigin: false, isDestination: true, zone: 'Z1', active: false, order: 2 },
  { code: 'KE', name: 'Kenya', isOrigin: false, isDestination: true, zone: '', active: true, order: 3 },
];

describe('seed lanes', () => {
  it('covers every ISO country once, India is the only origin and not a destination', () => {
    const seed = buildSeedLanes();
    expect(ISO_COUNTRIES).toHaveLength(249);
    expect(new Set(seed.map((l) => l.code)).size).toBe(249);
    expect(seed.filter((l) => l.isOrigin).map((l) => l.code)).toEqual(['IN']);
    expect(seed.find((l) => l.code === 'IN')?.isDestination).toBe(false);
    expect(seed.filter((l) => l.isDestination)).toHaveLength(248);
    expect(seed.find((l) => l.code === 'US')?.zone).toBe('Z2');
    expect(seed.find((l) => l.code === 'KE')?.zone).toBeUndefined();
    expect(seed.filter((l) => l.zone)).toHaveLength(16);
  });

  it('keeps zones from an older rate card when given', () => {
    expect(buildSeedLanes({ KE: 'Z4' }).find((l) => l.code === 'KE')?.zone).toBe('Z4');
  });

  it('every seed row passes the shared lane schema', () => {
    for (const lane of buildSeedLanes()) expect(laneCountrySchema.safeParse(lane).success).toBe(true);
  });

  it('looks up names', () => {
    expect(countryName('us')).toBe('United States');
    expect(countryName('ZZ')).toBe('ZZ');
    expect(countryName(undefined)).toBe('');
  });
});

describe('lane rules', () => {
  it('requires at least one active origin', () => {
    expect(validateLaneRules(lanes)).toEqual([]);
    const noOrigin = lanes.map((l) => (l.code === 'IN' ? { ...l, active: false } : l));
    expect(validateLaneRules(noOrigin)[0]).toMatch(/active origin/);
    expect(validateLaneRules([...lanes, { code: 'us', name: 'Dup' }])[0]).toMatch(/twice/);
  });

  it('builds zones only for active destinations with a zone', () => {
    expect(buildCountryZones(lanes)).toEqual({ US: 'Z2' });
  });

  it('public view hides inactive rows and marks zone-less destinations as not quotable', () => {
    const pub = toPublicLanes(lanes);
    expect(pub.defaultOrigin).toBe('IN');
    expect(pub.origins).toEqual([{ code: 'IN', name: 'India' }]);
    expect(pub.destinations.map((d) => d.code)).toEqual(['US', 'KE']);
    expect(pub.destinations.find((d) => d.code === 'KE')?.quotable).toBe(false);
  });

  it('checks quote lanes', () => {
    expect(checkLane(lanes, 'US')).toMatchObject({ ok: true, origin: 'IN', zone: 'Z2', quotable: true });
    expect(checkLane(lanes, 'ke')).toMatchObject({ ok: true, quotable: false, zone: null });
    expect(checkLane(lanes, 'GB')).toMatchObject({ ok: false });
    expect(checkLane(lanes, 'IN')).toMatchObject({ ok: false });
    expect(checkLane(lanes, 'US', 'US')).toMatchObject({ ok: false });
    const both = lanes.map((l) => (l.code === 'US' ? { ...l, isOrigin: true } : l));
    expect(checkLane(both, 'US', 'US')).toMatchObject({ ok: false, message: expect.stringMatching(/same/) });
    expect(checkLane([], 'US')).toMatchObject({ ok: false });
  });

  it('validates bulk changes', () => {
    expect(laneBulkSchema.safeParse({ codes: ['us'], set: { active: false } }).success).toBe(true);
    expect(laneBulkSchema.safeParse({ codes: ['us'], set: {} }).success).toBe(false);
    expect(laneBulkSchema.safeParse({ codes: [], set: { active: true } }).success).toBe(false);
  });
});
