'use client';

import Link from 'next/link';
import { useId, useMemo, useState, type FormEvent } from 'react';
import { quoteInputSchema, type FxInfo, type PublicLanes, type Quote } from '@tworoutes/shared';
import { Alert, Button, Input, Select, cn } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { sortByName } from '@/lib/format';
import { validateForm } from '@/lib/validation';
import { CurrencySwitch, Money } from './Currency';

interface Props {
  lanes: PublicLanes;
  /** ISO code to preselect (ship-to pages). */
  initialCountry?: string;
  compact?: boolean;
  /** Labelled-by id for the surrounding section heading. */
  headingId?: string;
  /** Heading shown inside the card (used when the card floats over a banner, where an outside heading would sit on the art). */
  title?: string;
}

const CATEGORIES = ['Clothing', 'Cosmetics', 'Books', 'Electronics', 'Food (packed)', 'Jewellery', 'Gifts', 'Other'];
const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c, label: c }));

/** Friendlier wording for the shared schema's generic number messages. */
const FIELD_HINTS: Record<string, string> = {
  weightKg: 'Enter a weight between 0.1 and 500 kg',
  lengthCm: 'Box sides must be between 1 and 500 cm',
  widthCm: 'Box sides must be between 1 and 500 cm',
  heightCm: 'Box sides must be between 1 and 500 cm',
  declaredValueINR: 'Enter a valid item value',
  country: 'Choose a country',
};

type QuoteResult = { quote: Quote; fx: FxInfo };
const isQuoteResult = (v: unknown): v is QuoteResult =>
  typeof v === 'object' && v !== null && typeof (v as QuoteResult).quote === 'object' && (v as QuoteResult).quote !== null;

/** Same price engine as checkout (runs on the API). Only shows lanes the owner has switched on. */
export function QuoteCalculator({ lanes, initialCountry, compact = false, headingId, title }: Props) {
  const destinations = useMemo(() => sortByName((lanes?.destinations ?? []).filter((d) => d?.code)), [lanes?.destinations]);
  const origins = useMemo(() => (lanes?.origins ?? []).filter((o) => o?.code), [lanes?.origins]);
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const preferred = initialCountry?.toUpperCase();
  const initial =
    destinations.find((d) => d.code === preferred)?.code ??
    destinations.find((d) => d.code === 'US' && d.quotable)?.code ??
    destinations.find((d) => d.quotable)?.code ??
    destinations[0]?.code ??
    '';
  const [country, setCountry] = useState(initial);
  const [result, setResult] = useState<QuoteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const selected = destinations.find((d) => d.code === country);
  const boxError = errors.lengthCm ?? errors.widthCm ?? errors.heightCm;
  const quotable = Boolean(selected?.quotable);
  const originName = origins.find((o) => o.code === lanes?.defaultOrigin)?.name ?? origins[0]?.name;
  const countryOptions = useMemo(
    () => destinations.map((c) => ({ value: c.code, label: c.quotable ? c.name : `${c.name} (quote on request)` })),
    [destinations],
  );

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!quotable) return;
    const form = new FormData(e.currentTarget);
    const num = (k: string, fallback: number) => {
      const v = Number(form.get(k));
      return Number.isFinite(v) && v > 0 ? v : fallback;
    };
    const origin = String(form.get('origin') ?? '') || undefined;
    const body = {
      country,
      ...(origin ? { origin } : {}),
      postalCode: String(form.get('postalCode') ?? '') || undefined,
      weightKg: num('weightKg', 0),
      lengthCm: num('lengthCm', 10),
      widthCm: num('widthCm', 10),
      heightCm: num('heightCm', 10),
      category: String(form.get('category') ?? '') || undefined,
      declaredValueINR: num('declaredValueINR', 0) || undefined,
      insurance: form.get('insurance') === 'on',
    };
    if (!body.weightKg) {
      setErrors({ weightKg: 'Enter the parcel weight' });
      return;
    }
    const checked = validateForm(quoteInputSchema, body);
    if (!checked.ok) {
      setErrors(Object.fromEntries(Object.keys(checked.errors).map((k) => [k, FIELD_HINTS[k] ?? checked.errors[k] ?? 'Check this value'])));
      return;
    }
    setLoading(true);
    setError(null);
    setErrors({});
    try {
      const res = await api<unknown>('/public/quote', { body });
      if (!isQuoteResult(res)) throw new Error('We could not calculate a price right now. Please try again.');
      setResult(res);
    } catch (err) {
      console.error('Quote failed', { country, err });
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  if (destinations.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
        <Alert tone="info">
          Online prices are not available right now.{' '}
          <Link href="/contact" className="font-semibold underline">
            Contact us for a quote
          </Link>
          .
        </Alert>
      </div>
    );
  }

  return (
    <div className={cn('rounded-3xl border border-line bg-white shadow-float', compact ? 'p-5 sm:p-7' : 'p-5 sm:p-8')} aria-labelledby={headingId}>
      {title && (
        <h2 id={headingId} className="mb-3 text-xl font-bold text-navy sm:text-2xl">
          {title}
        </h2>
      )}
      <form onSubmit={onSubmit} noValidate className={cn('grid gap-3 sm:grid-cols-2', compact ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
        {origins.length > 1 ? (
          <Select
            id={fid('origin')}
            name="origin"
            label="Ship from"
            options={origins.map((o) => ({ value: o.code, label: o.name }))}
            defaultValue={lanes.defaultOrigin ?? origins[0]?.code}
          />
        ) : null}
        <Select
          id={fid('country')}
          name="country"
          label={originName && origins.length <= 1 ? `Ship from ${originName} to` : 'Ship to'}
          options={countryOptions}
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setResult(null);
            setError(null);
          }}
          error={errors.country}
          className={cn(origins.length <= 1 && 'sm:col-span-2 lg:col-span-1')}
        />
        <Input id={fid('weightKg')} name="weightKg" label="Weight (kg)" type="number" inputMode="decimal" step="0.1" min="0.1" required defaultValue="1" error={errors.weightKg} disabled={!quotable} />
        {!compact && <Input id={fid('postalCode')} name="postalCode" maxLength={12} error={errors.postalCode} label="ZIP / postal code" placeholder="Optional" autoComplete="postal-code" disabled={!quotable} />}
        {!compact && <Select id={fid('category')} name="category" label="Item type" options={CATEGORY_OPTIONS} placeholder="Select" disabled={!quotable} />}
        {!compact && (
          <fieldset className="sm:col-span-2 lg:col-span-2" disabled={!quotable}>
            <legend className="mb-1.5 text-sm font-medium text-ink">Box size (cm)</legend>
            <div className="grid grid-cols-3 gap-2">
              <Input id={fid('lengthCm')} name="lengthCm" aria-label="Length in cm" placeholder="L" type="number" inputMode="decimal" defaultValue="30" />
              <Input id={fid('widthCm')} name="widthCm" aria-label="Width in cm" placeholder="W" type="number" inputMode="decimal" defaultValue="20" />
              <Input id={fid('heightCm')} name="heightCm" aria-label="Height in cm" placeholder="H" type="number" inputMode="decimal" defaultValue="15" />
            </div>
            {boxError && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {boxError}
              </p>
            )}
          </fieldset>
        )}
        {!compact && <Input id={fid('declaredValueINR')} name="declaredValueINR" label="Item value (₹)" type="number" inputMode="numeric" placeholder="For insurance" error={errors.declaredValueINR} disabled={!quotable} />}
        {!compact && (
          <label className="flex min-h-[44px] items-center gap-3 self-end text-sm text-ink-soft">
            <input type="checkbox" name="insurance" className="h-5 w-5 rounded border-line text-teal" disabled={!quotable} /> Add insurance
          </label>
        )}
        <div className={cn('flex items-end', compact ? '' : 'sm:col-span-2 lg:col-span-4')}>
          {quotable ? (
            <Button type="submit" variant="accent" block loading={loading}>
              Get price
            </Button>
          ) : (
            <Link href={`/contact?subject=${encodeURIComponent(`Quote for ${selected?.name ?? country}`)}`} className="btn btn-primary w-full">
              Contact us for a quote
            </Link>
          )}
        </div>
      </form>

      {!quotable && selected && (
        <div className="mt-4">
          <Alert tone="info">
            We ship to {selected.name}, but online prices are not ready yet. Send us your parcel details and we will reply with a quote.
            {selected.note ? <span className="mt-1 block">{selected.note}</span> : null}
          </Alert>
        </div>
      )}

      {error && (
        <div className="mt-4">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      {result?.quote && quotable && (
        <div className="mt-5 animate-fade-in border-t border-line pt-5" aria-live="polite">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-soft">
              Chargeable weight <b className="text-navy">{result.quote.chargeableKg} kg</b>
              <span className="text-ink-mute"> (volumetric {result.quote.volumetricKg} kg)</span>
            </p>
            <CurrencySwitch />
          </div>
          {(result.quote.warnings ?? []).map((w) => (
            <div key={w} className="mb-3">
              <Alert tone="warning">{w}</Alert>
            </div>
          ))}
          <ul className="grid gap-3 md:grid-cols-3">
            {(result.quote.services ?? []).map((s) => (
              <li key={s.service} className={cn('rounded-2xl border p-4 transition', s.available ? 'border-line hover:border-teal hover:shadow-soft' : 'border-dashed border-line opacity-70')}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold text-navy">{s.name}</p>
                  <p className="text-sm text-ink-mute">{s.etaDays}</p>
                </div>
                {s.available ? (
                  <>
                    <p className="mt-2 text-2xl font-bold text-navy">
                      <Money inr={s.totalINR} />
                    </p>
                    <p className="text-sm text-ink-mute">incl. GST</p>
                    {!compact && (
                      <button
                        type="button"
                        className="mt-1 inline-flex min-h-[44px] items-center text-sm font-medium text-teal"
                        onClick={() => setOpen(open === s.service ? null : s.service)}
                        aria-expanded={open === s.service}
                        aria-controls={fid(`lines-${s.service}`)}
                      >
                        {open === s.service ? 'Hide' : 'See'} price details
                      </button>
                    )}
                    {open === s.service && (
                      <dl id={fid(`lines-${s.service}`)} className="mt-1 space-y-1 text-sm">
                        {(s.lines ?? []).map((l) => (
                          <div key={l.key} className="flex justify-between gap-2">
                            <dt className="text-ink-soft">{l.label}</dt>
                            <dd>
                              <Money inr={l.amountINR} showInfo={false} />
                            </dd>
                          </div>
                        ))}
                        <div className="flex justify-between gap-2">
                          <dt className="text-ink-soft">GST</dt>
                          <dd>
                            <Money inr={s.gstINR} showInfo={false} />
                          </dd>
                        </div>
                        {s.dutyEstimateINR !== undefined && (
                          <div className="flex justify-between gap-2 border-t border-line pt-1 text-ink-mute">
                            <dt>Est. import duty (paid by receiver)</dt>
                            <dd>
                              <Money inr={s.dutyEstimateINR} showInfo={false} />
                            </dd>
                          </div>
                        )}
                      </dl>
                    )}
                  </>
                ) : (
                  <p className="mt-2 text-sm text-ink-mute">{s.reason ?? 'Not available'}</p>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-mute">Estimate. Final price is set after our warehouse weighs your packed box.</p>
            <Link href="/signup" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-teal">
              Start shipping →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
