// Sample rate card used for seeding and tests. Real values come from the client's
// rate card (Checklist section I) and are edited in Admin → Rate Cards.
import { COUNTRIES, SERVICE_CODES, type ServiceCode } from './constants';
import type { RateCardConfig, ServiceRate } from './pricing';

const ZONE_BASE: Record<string, number> = { Z0: 900, Z1: 1100, Z2: 1300, Z3: 1400 };
const SERVICE_FACTOR: Record<ServiceCode, number> = { express: 1, standard: 0.8, economy: 0.65 };

function buildRates(): ServiceRate[] {
  const rates: ServiceRate[] = [];
  for (const [zone, perKg] of Object.entries(ZONE_BASE)) {
    for (const service of SERVICE_CODES) {
      const slabs = [];
      // 0.5 kg steps up to 30 kg. Express Z2 at 2.0 kg = ₹2,600 (Checklist worked example).
      for (let step = 1; step <= 60; step += 1) {
        const uptoKg = step * 0.5;
        slabs.push({ uptoKg, priceINR: Math.round(uptoKg * perKg * SERVICE_FACTOR[service]) });
      }
      rates.push({ zone, service, slabs, perKgAboveINR: Math.round(perKg * SERVICE_FACTOR[service] * 0.9) });
    }
  }
  return rates;
}

export const SAMPLE_RATE_CARD: RateCardConfig = {
  volumetricDivisor: 5000,
  roundingStepKg: 0.5,
  minChargeableKg: 0.5,
  maxWeightKg: 70,
  maxLengthCm: 150,
  services: [
    { code: 'express', name: 'Express', etaDays: '4–6 days', active: true },
    { code: 'standard', name: 'Standard', etaDays: '7–10 days', active: true },
    { code: 'economy', name: 'Economy', etaDays: '12–15 days', active: true },
  ],
  countryZones: Object.fromEntries(COUNTRIES.filter((c) => c.zone !== 'DOM').map((c) => [c.code, c.zone])),
  rates: buildRates(),
  fuelPct: 10,
  handlingFeeINR: 150,
  consolidationFeePerParcelINR: 100,
  repackFeeINR: 150,
  photoFeeINR: 50,
  storageFreeDays: 30,
  storageFeePerDayINR: 20,
  insurancePct: 2,
  insuranceMinINR: 50,
  gstPct: 18,
  markupPct: 0,
  remoteArea: [{ country: 'US', postalPrefixes: ['995', '996', '997', '998', '999', '967', '968'], feeINR: 800 }],
  oversize: { lengthCm: 120, weightKg: 30, feeINR: 1500 },
  dutyEstimates: [
    { country: 'US', category: '*', pct: 10 },
    { country: 'GB', category: '*', pct: 20 },
    { country: 'CA', category: '*', pct: 13 },
    { country: 'AU', category: '*', pct: 10 },
  ],
  fxMarkupPct: 0,
  priceRules: [],
};
