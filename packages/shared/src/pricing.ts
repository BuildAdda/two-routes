// Parcel price engine. Pure functions only: the same code runs in the browser
// (calculator), in the API (checkout, admin receive) and in tests.
// All rate-card money is INR; conversion to USD happens at the very end.

import type { ServiceCode } from './constants';
import type { PriceRule } from './storefront';

export interface WeightSlab {
  uptoKg: number;
  priceINR: number;
}

export interface ServiceRate {
  zone: string;
  service: ServiceCode;
  slabs: WeightSlab[]; // sorted ascending by uptoKg
  perKgAboveINR: number; // charged per started kg above the last slab
}

export interface RateCardConfig {
  volumetricDivisor: number;
  roundingStepKg: number;
  minChargeableKg: number;
  maxWeightKg: number;
  maxLengthCm: number;
  services: { code: ServiceCode; name: string; etaDays: string; active: boolean }[];
  /**
   * Legacy (v2.1): country code -> zone. Since v2.2 the zone lives on the shipping
   * lane (LaneCountry.zone) and the API passes lane zones to calculateQuote; this
   * map is only used when no zones are passed (tests, old cards).
   */
  countryZones?: Record<string, string>;
  rates: ServiceRate[];
  fuelPct: number;
  handlingFeeINR: number;
  consolidationFeePerParcelINR: number;
  repackFeeINR: number;
  photoFeeINR: number;
  storageFreeDays: number;
  storageFeePerDayINR: number;
  insurancePct: number;
  insuranceMinINR: number;
  gstPct: number;
  markupPct: number;
  remoteArea: { country: string; postalPrefixes: string[]; feeINR: number }[];
  oversize: { lengthCm: number; weightKg: number; feeINR: number };
  dutyEstimates: { country: string; category: string; pct: number }[];
  fxMarkupPct: number;
  /** Owner-defined extra lines (v2.2). Applied after built-in lines, before markup/discount/GST. */
  priceRules?: PriceRule[];
}

export interface QuoteInput {
  country: string;
  /** Origin country code (v2.2). Validated against lanes by the API; informational here. */
  origin?: string;
  postalCode?: string;
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  category?: string;
  declaredValueINR?: number;
  insurance?: boolean;
  parcelCount?: number;
  repack?: boolean;
  photos?: number;
  storageDays?: number;
  discountPct?: number;
}

export interface QuoteLine {
  key: string;
  label: string;
  amountINR: number;
}

export interface ServiceQuote {
  service: ServiceCode;
  name: string;
  etaDays: string;
  available: boolean;
  reason?: string;
  lines: QuoteLine[];
  subtotalINR: number;
  gstINR: number;
  totalINR: number;
  dutyEstimateINR?: number;
}

export interface Quote {
  zone: string | null;
  /** false when the destination has no zone yet ("contact us for a quote"). */
  quotable?: boolean;
  volumetricKg: number;
  chargeableKg: number;
  warnings: string[];
  services: ServiceQuote[];
}

const rupees = (n: number): number => Math.round(n);
const round2 = (n: number): number => Math.round(n * 100) / 100;
const num = (n: number | null | undefined, fallback = 0): number => (typeof n === 'number' && Number.isFinite(n) ? n : fallback);

export function volumetricWeight(l: number, w: number, h: number, divisor: number): number {
  if (divisor <= 0) throw new Error('Volumetric divisor must be positive');
  return round2((l * w * h) / divisor);
}

export function chargeableWeight(actualKg: number, volumetricKg: number, cfg: RateCardConfig): number {
  const heavier = Math.max(actualKg, volumetricKg, num(cfg.minChargeableKg));
  const step = num(cfg.roundingStepKg) > 0 ? cfg.roundingStepKg : 0.5;
  // Small epsilon avoids 2.0000000001 rounding up to the next step.
  return round2(Math.ceil(heavier / step - 1e-9) * step);
}

export function freightFor(rate: ServiceRate, kg: number): number {
  const slabs = rate.slabs ?? [];
  if (slabs.length === 0) throw new Error(`No slabs for ${rate.zone}/${rate.service}`);
  const slab = slabs.find((s) => kg <= s.uptoKg);
  if (slab) return num(slab.priceINR);
  const last = slabs[slabs.length - 1];
  if (!last) throw new Error(`No slabs for ${rate.zone}/${rate.service}`);
  return num(last.priceINR) + Math.ceil(kg - num(last.uptoKg) - 1e-9) * num(rate.perKgAboveINR);
}

function isRemote(cfg: RateCardConfig, country: string, postalCode?: string): number {
  if (!postalCode) return 0;
  const code = postalCode.trim().toUpperCase();
  const match = (cfg.remoteArea ?? []).find(
    (r) => r.country === country && (r.postalPrefixes ?? []).some((p) => code.startsWith(p.toUpperCase())),
  );
  return match ? num(match.feeINR) : 0;
}

/** Does an admin price rule apply to this destination / service / chargeable weight? */
export function priceRuleApplies(rule: PriceRule, country: string, service: ServiceCode, chargeableKg: number): boolean {
  if (rule.active === false) return false;
  const countries = rule.countries ?? [];
  if (countries.length > 0 && !countries.map((c) => c.toUpperCase()).includes(country.toUpperCase())) return false;
  const services = rule.services ?? [];
  if (services.length > 0 && !services.includes(service)) return false;
  if (typeof rule.minChargeableKg === 'number' && chargeableKg < rule.minChargeableKg) return false;
  if (typeof rule.maxChargeableKg === 'number' && chargeableKg > rule.maxChargeableKg) return false;
  return true;
}

/**
 * Amount of one rule. `freight` = freight line; `baseSubtotal` = sum of the built-in
 * lines (before any rule), so the result does not depend on rule order.
 */
export function priceRuleAmount(rule: PriceRule, ctx: { freight: number; baseSubtotal: number; chargeableKg: number }): number {
  const value = num(rule.value);
  switch (rule.type) {
    case 'fixed':
      return value;
    case 'per_kg':
      return value * ctx.chargeableKg;
    case 'pct_freight':
      return (ctx.freight * value) / 100;
    case 'pct_subtotal':
      return (ctx.baseSubtotal * value) / 100;
    default:
      return 0;
  }
}

/**
 * Price for every active service.
 * `zones` (country → zone) comes from the shipping lanes; when omitted the legacy
 * `cfg.countryZones` is used. Safe with old / partial rate cards (missing fields = 0 / empty).
 */
export function calculateQuote(input: QuoteInput, cfg: RateCardConfig, zones?: Record<string, string>): Quote {
  const warnings: string[] = [];
  const zoneMap = zones ?? cfg.countryZones ?? {};
  const country = input.country.toUpperCase();
  const zone = zoneMap[country] || null;
  const divisor = num(cfg.volumetricDivisor) > 0 ? cfg.volumetricDivisor : 5000;
  const volumetricKg = volumetricWeight(input.lengthCm, input.widthCm, input.heightCm, divisor);
  const chargeableKg = chargeableWeight(input.weightKg, volumetricKg, cfg);

  const longest = Math.max(input.lengthCm, input.widthCm, input.heightCm);
  const maxWeight = num(cfg.maxWeightKg, Infinity);
  const maxLength = num(cfg.maxLengthCm, Infinity);
  const overLimit = input.weightKg > maxWeight || longest > maxLength;
  if (overLimit) warnings.push('This parcel is above our size or weight limit. Please contact us for a custom quote.');
  if (!zone) warnings.push('Online prices are not available for this country yet. Please contact us for a quote.');

  const priceRules = cfg.priceRules ?? [];
  const activeServices = (cfg.services ?? []).filter((s) => s.active);
  const services: ServiceQuote[] = activeServices.map((svc) => {
    const empty: ServiceQuote = {
      service: svc.code,
      name: svc.name,
      etaDays: svc.etaDays,
      available: false,
      lines: [],
      subtotalINR: 0,
      gstINR: 0,
      totalINR: 0,
    };
    if (!zone || overLimit) return { ...empty, reason: warnings[0] };
    const rate = (cfg.rates ?? []).find((r) => r.zone === zone && r.service === svc.code);
    if (!rate || (rate.slabs ?? []).length === 0) return { ...empty, reason: 'Service not available for this country' };

    const lines: QuoteLine[] = [];
    const add = (key: string, label: string, amount: number): void => {
      const value = rupees(amount);
      if (value !== 0) lines.push({ key, label, amountINR: value });
    };

    const freight = freightFor(rate, chargeableKg);
    const fuelPct = num(cfg.fuelPct);
    add('freight', `Freight (${chargeableKg} kg, ${svc.name})`, freight);
    add('fuel', `Fuel surcharge ${fuelPct}%`, (freight * fuelPct) / 100);
    add('remote', 'Remote area fee', isRemote(cfg, country, input.postalCode));
    const oversizeCfg = cfg.oversize;
    const oversize = Boolean(oversizeCfg) && (longest > num(oversizeCfg?.lengthCm, Infinity) || input.weightKg > num(oversizeCfg?.weightKg, Infinity));
    add('oversize', 'Oversize / overweight fee', oversize ? num(oversizeCfg?.feeINR) : 0);
    add('handling', 'Handling fee', num(cfg.handlingFeeINR));
    const extraParcels = Math.max((input.parcelCount ?? 1) - 1, 0);
    add('consolidation', `Consolidation (${extraParcels} extra)`, extraParcels * num(cfg.consolidationFeePerParcelINR));
    add('repack', 'Repacking', input.repack ? num(cfg.repackFeeINR) : 0);
    add('photos', 'Extra photos', (input.photos ?? 0) * num(cfg.photoFeeINR));
    const paidDays = Math.max((input.storageDays ?? 0) - num(cfg.storageFreeDays), 0);
    add('storage', `Storage (${paidDays} days)`, paidDays * num(cfg.storageFeePerDayINR));
    if (input.insurance && input.declaredValueINR) {
      const insurancePct = num(cfg.insurancePct);
      const premium = Math.max((input.declaredValueINR * insurancePct) / 100, num(cfg.insuranceMinINR));
      add('insurance', `Insurance ${insurancePct}%`, premium);
    }

    // Owner-defined rules: after built-in lines, before markup / discount / GST.
    const baseSubtotal = lines.reduce((sum, l) => sum + l.amountINR, 0);
    for (const rule of priceRules) {
      if (!priceRuleApplies(rule, country, svc.code, chargeableKg)) continue;
      add(`rule:${rule.key}`, rule.label, priceRuleAmount(rule, { freight, baseSubtotal, chargeableKg }));
    }

    let subtotal = lines.reduce((sum, l) => sum + l.amountINR, 0);
    const markupPct = num(cfg.markupPct);
    if (markupPct > 0) {
      // Markup is folded into freight so customers see clean lines.
      const markup = rupees((subtotal * markupPct) / 100);
      const freightLine = lines.find((l) => l.key === 'freight');
      if (freightLine) freightLine.amountINR += markup;
      subtotal += markup;
    }
    if (input.discountPct && input.discountPct > 0) {
      const discount = -rupees((subtotal * Math.min(input.discountPct, 100)) / 100);
      lines.push({ key: 'discount', label: `Discount ${input.discountPct}%`, amountINR: discount });
      subtotal += discount;
    }

    const gst = rupees((subtotal * num(cfg.gstPct)) / 100);
    const duty = (cfg.dutyEstimates ?? []).find(
      (d) => d.country === country && (d.category === input.category || d.category === '*'),
    );
    const dutyEstimateINR =
      duty && input.declaredValueINR ? rupees((input.declaredValueINR * duty.pct) / 100) : undefined;

    return {
      ...empty,
      available: true,
      lines,
      subtotalINR: subtotal,
      gstINR: gst,
      totalINR: subtotal + gst,
      dutyEstimateINR,
    };
  });

  return { zone, quotable: Boolean(zone), volumetricKg, chargeableKg, warnings, services };
}

/** INR -> target currency. `inrPerUsd` is the live mid rate; markup makes USD slightly higher. */
export function convertFromINR(amountINR: number, currency: 'INR' | 'USD', inrPerUsd: number, fxMarkupPct = 0): number {
  if (currency === 'INR') return amountINR;
  if (!Number.isFinite(inrPerUsd) || inrPerUsd <= 0) throw new Error('Invalid FX rate');
  return round2((amountINR / inrPerUsd) * (1 + fxMarkupPct / 100));
}

export function formatMoney(amount: number, currency: 'INR' | 'USD'): string {
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'INR' ? 0 : 2,
    minimumFractionDigits: currency === 'INR' ? 0 : 2,
  }).format(amount);
}

/** Simple keyword match against the admin-managed prohibited items list. */
export function checkRestricted(
  text: string,
  country: string,
  items: { name: string; keywords?: string[] | null; countries?: string[] | null; level: 'block' | 'warn' }[],
): { level: 'block' | 'warn'; name: string }[] {
  const haystack = (text ?? '').toLowerCase();
  if (!haystack.trim()) return [];
  const target = (country ?? '').trim().toUpperCase();
  const hits: { level: 'block' | 'warn'; name: string }[] = [];
  for (const item of items ?? []) {
    // Old rows may have no countries field (treated as "all") or lower-case codes.
    const countries = (item.countries ?? ['*']).map((c) => c.toUpperCase());
    const appliesHere = countries.includes('*') || countries.includes(target);
    if (!appliesHere) continue;
    const words = [item.name, ...(item.keywords ?? [])]
      .filter((w): w is string => typeof w === 'string')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);
    if (words.some((w) => haystack.includes(w))) hits.push({ level: item.level, name: item.name });
  }
  return hits;
}

export interface BoxMeasure {
  weightKg?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  receivedAt?: Date | string | null;
}

/**
 * Estimated single box for several parcels: total weight, same total volume,
 * footprint of the largest parcel. Used for the price shown before packing.
 * Throws if a parcel has not been measured yet.
 */
export function combineParcels(parcels: BoxMeasure[], now = Date.now()) {
  if (parcels.length === 0) throw new Error('No parcels selected');
  let weightKg = 0;
  let volume = 0;
  let maxL = 0;
  let maxW = 0;
  let storageDays = 0;
  for (const p of parcels) {
    const l = p.lengthCm ?? 0;
    const w = p.widthCm ?? 0;
    const h = p.heightCm ?? 0;
    if (!p.weightKg || !l || !w || !h) throw new Error('A selected parcel has not been measured yet');
    weightKg += p.weightKg;
    volume += l * w * h;
    maxL = Math.max(maxL, l);
    maxW = Math.max(maxW, w);
    if (p.receivedAt) storageDays = Math.max(storageDays, Math.floor((now - new Date(p.receivedAt).getTime()) / 86_400_000));
  }
  return { weightKg: round2(weightKg), lengthCm: maxL, widthCm: maxW, heightCm: Math.ceil(volume / (maxL * maxW)), storageDays };
}
