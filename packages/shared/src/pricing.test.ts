import { describe, expect, it } from 'vitest';
import { calculateQuote, chargeableWeight, checkRestricted, combineParcels, convertFromINR, freightFor } from './pricing';
import { SAMPLE_RATE_CARD } from './sampleRateCard';

describe('price engine', () => {
  it('matches the worked example from the client checklist (₹3,670 / $43.52)', () => {
    const quote = calculateQuote(
      {
        country: 'US',
        postalCode: '10001',
        weightKg: 1.8,
        lengthCm: 30,
        widthCm: 20,
        heightCm: 15,
        declaredValueINR: 5000,
        insurance: true,
      },
      SAMPLE_RATE_CARD,
    );
    expect(quote.volumetricKg).toBe(1.8);
    expect(quote.chargeableKg).toBe(2);
    const express = quote.services.find((s) => s.service === 'express')!;
    expect(express.available).toBe(true);
    expect(express.subtotalINR).toBe(3110);
    expect(express.gstINR).toBe(560);
    expect(express.totalINR).toBe(3670);
    expect(convertFromINR(express.totalINR, 'USD', 84.32)).toBe(43.52);
  });

  it('uses volumetric weight when it is heavier and rounds up to the slab', () => {
    expect(chargeableWeight(1, 2.1, SAMPLE_RATE_CARD)).toBe(2.5);
    expect(chargeableWeight(0.1, 0.1, SAMPLE_RATE_CARD)).toBe(0.5);
  });

  it('charges per kg above the last slab', () => {
    const rate = SAMPLE_RATE_CARD.rates[0]!;
    const last = rate.slabs[rate.slabs.length - 1]!;
    expect(freightFor(rate, 31.2)).toBe(last.priceINR + 2 * rate.perKgAboveINR);
  });

  it('blocks parcels over the size limit and unknown countries', () => {
    const big = calculateQuote(
      { country: 'US', weightKg: 80, lengthCm: 10, widthCm: 10, heightCm: 10 },
      SAMPLE_RATE_CARD,
    );
    expect(big.services.every((s) => !s.available)).toBe(true);
    const nowhere = calculateQuote({ country: 'ZZ', weightKg: 1, lengthCm: 10, widthCm: 10, heightCm: 10 }, SAMPLE_RATE_CARD);
    expect(nowhere.zone).toBeNull();
  });

  it('adds the remote area fee for listed postal prefixes', () => {
    const q = calculateQuote(
      { country: 'US', postalCode: '99501', weightKg: 1, lengthCm: 10, widthCm: 10, heightCm: 10 },
      SAMPLE_RATE_CARD,
    );
    expect(q.services[0]!.lines.some((l) => l.key === 'remote')).toBe(true);
  });

  it('flags restricted items', () => {
    const list = [{ name: 'Lithium battery', keywords: ['power bank'], countries: ['*'], level: 'block' as const }];
    expect(checkRestricted('Xiaomi power bank 10000mAh', 'US', list)).toHaveLength(1);
    expect(checkRestricted('', 'US', list)).toHaveLength(0);
  });
});

describe('combineParcels', () => {
  it('keeps total weight and volume', () => {
    const box = combineParcels([
      { weightKg: 0.8, lengthCm: 30, widthCm: 25, heightCm: 6 },
      { weightKg: 1.0, lengthCm: 20, widthCm: 15, heightCm: 12 },
    ]);
    expect(box.weightKg).toBe(1.8);
    expect(box.lengthCm).toBe(30);
    expect(box.widthCm).toBe(25);
    expect(box.heightCm).toBe(Math.ceil((30 * 25 * 6 + 20 * 15 * 12) / (30 * 25)));
  });

  it('counts storage days from the oldest parcel', () => {
    const now = Date.UTC(2026, 0, 31);
    const box = combineParcels([{ weightKg: 1, lengthCm: 10, widthCm: 10, heightCm: 10, receivedAt: new Date(Date.UTC(2026, 0, 1)) }], now);
    expect(box.storageDays).toBe(30);
  });

  it('rejects unmeasured parcels', () => {
    expect(() => combineParcels([{ weightKg: 1 }])).toThrow(/not been measured/);
    expect(() => combineParcels([])).toThrow();
  });
});

describe('admin price rules', () => {
  const base = { country: 'US', weightKg: 1.8, lengthCm: 30, widthCm: 20, heightCm: 15 };
  const rule = (r: Partial<import('./storefront').PriceRule>): import('./storefront').PriceRule => ({
    key: 'x',
    label: 'Extra',
    type: 'fixed',
    value: 0,
    countries: [],
    services: [],
    active: true,
    ...r,
  });
  const express = (q: ReturnType<typeof calculateQuote>) => q.services.find((s) => s.service === 'express')!;
  const plain = express(calculateQuote(base, SAMPLE_RATE_CARD));
  const freight = plain.lines.find((l) => l.key === 'freight')!.amountINR;

  it('applies fixed, per-kg, % of freight and % of subtotal lines before GST', () => {
    const cfg = {
      ...SAMPLE_RATE_CARD,
      priceRules: [
        rule({ key: 'pickup', label: 'Pickup', type: 'fixed', value: 100 }),
        rule({ key: 'perkg', label: 'Per kg', type: 'per_kg', value: 50 }),
        rule({ key: 'peak', label: 'Peak', type: 'pct_freight', value: 10 }),
        rule({ key: 'safety', label: 'Safety', type: 'pct_subtotal', value: 1 }),
      ],
    };
    const q = express(calculateQuote(base, cfg));
    const line = (k: string) => q.lines.find((l) => l.key === `rule:${k}`)?.amountINR;
    expect(line('pickup')).toBe(100);
    expect(line('perkg')).toBe(100); // 2 kg chargeable
    expect(line('peak')).toBe(Math.round(freight * 0.1));
    expect(line('safety')).toBe(Math.round(plain.subtotalINR * 0.01));
    const extra = 100 + 100 + Math.round(freight * 0.1) + Math.round(plain.subtotalINR * 0.01);
    expect(q.subtotalINR).toBe(plain.subtotalINR + extra);
    expect(q.gstINR).toBe(Math.round(q.subtotalINR * 0.18));
  });

  it('filters by country, service, weight range and active flag', () => {
    const cfg = {
      ...SAMPLE_RATE_CARD,
      priceRules: [
        rule({ key: 'uk', value: 500, countries: ['GB'] }),
        rule({ key: 'eco', value: 500, services: ['economy'] }),
        rule({ key: 'heavy', value: 500, minChargeableKg: 10 }),
        rule({ key: 'light', value: 500, maxChargeableKg: 1 }),
        rule({ key: 'off', value: 500, active: false }),
        rule({ key: 'us', value: 70, countries: ['US'], services: ['express'], minChargeableKg: 2, maxChargeableKg: 2 }),
      ],
    };
    const q = calculateQuote(base, cfg);
    const ex = express(q);
    expect(ex.lines.filter((l) => l.key.startsWith('rule:')).map((l) => l.key)).toEqual(['rule:us']);
    const eco = q.services.find((s) => s.service === 'economy')!;
    expect(eco.lines.some((l) => l.key === 'rule:eco')).toBe(true);
  });

  it('applies markup after rules and allows negative (discount) rules', () => {
    const cfg = { ...SAMPLE_RATE_CARD, markupPct: 10, priceRules: [rule({ key: 'promo', value: -200 })] };
    const q = express(calculateQuote(base, cfg));
    expect(q.lines.find((l) => l.key === 'rule:promo')?.amountINR).toBe(-200);
    expect(q.subtotalINR).toBe(plain.subtotalINR - 200 + Math.round((plain.subtotalINR - 200) * 0.1));
  });

  it('uses lane zones when given and still works with an old card without rules/zones', () => {
    const { countryZones: _zones, priceRules: _rules, ...old } = SAMPLE_RATE_CARD;
    const q = calculateQuote({ ...base, country: 'KE' }, old as typeof SAMPLE_RATE_CARD, { KE: 'Z2' });
    expect(q.zone).toBe('Z2');
    expect(express(q).available).toBe(true);
    const none = calculateQuote(base, old as typeof SAMPLE_RATE_CARD);
    expect(none.quotable).toBe(false);
    expect(none.services.every((s) => !s.available)).toBe(true);
  });

  it('does not crash on an empty rate card', () => {
    const q = calculateQuote(base, {} as typeof SAMPLE_RATE_CARD, { US: 'Z2' });
    expect(q.services).toEqual([]);
    expect(q.chargeableKg).toBe(2);
  });
});
