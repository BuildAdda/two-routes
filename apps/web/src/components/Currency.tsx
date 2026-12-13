'use client';

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { convertFromINR, formatMoney, type Currency, type FxInfo } from '@tworoutes/shared';
import { api } from '@tworoutes/ui/api';
import { cn } from '@tworoutes/ui';
import { formatShortDateTime } from '@/lib/format';

interface CurrencyState {
  currency: Currency;
  setCurrency: (c: Currency) => void;
  fx: FxInfo | null;
  format: (amountINR: number) => string;
}

const CurrencyContext = createContext<CurrencyState | null>(null);
const STORAGE_KEY = 'tr_currency';

/** Accepts the /public/fx payload only when the rate is usable (a bad rate would make every price throw). */
function validFx(raw: unknown): FxInfo | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const fx = raw as Partial<FxInfo>;
  if (typeof fx.inrPerUsd !== 'number' || !Number.isFinite(fx.inrPerUsd) || fx.inrPerUsd <= 0) return null;
  const markupPct = typeof fx.markupPct === 'number' && Number.isFinite(fx.markupPct) ? fx.markupPct : 0;
  return { inrPerUsd: fx.inrPerUsd, markupPct, source: fx.source ?? '', updatedAt: fx.updatedAt ?? '' };
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>('INR');
  const [fx, setFx] = useState<FxInfo | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'USD' || saved === 'INR') setCurrencyState(saved);
    } catch (err) {
      console.warn('Saved currency could not be read (storage blocked); using INR', err);
    }
    const controller = new AbortController();
    api<unknown>('/public/fx', { signal: controller.signal })
      .then((raw) => {
        const valid = validFx(raw);
        if (!valid) console.warn('FX rate response is invalid; showing INR prices', raw);
        setFx(valid);
      })
      .catch((err: unknown) => {
        if (!(err instanceof Error && err.name === 'AbortError')) console.warn('FX rate unavailable', err);
      });
    return () => controller.abort();
  }, []);

  const setCurrency = useCallback((c: Currency) => {
    setCurrencyState(c);
    try {
      window.localStorage.setItem(STORAGE_KEY, c);
    } catch (err) {
      console.warn('Could not save currency choice', err);
    }
  }, []);

  const format = useCallback(
    (amountINR: number) => {
      const amount = Number.isFinite(amountINR) ? amountINR : 0;
      if (currency === 'USD' && fx) return formatMoney(convertFromINR(amount, 'USD', fx.inrPerUsd, fx.markupPct), 'USD');
      return formatMoney(amount, 'INR');
    },
    [currency, fx],
  );

  const value = useMemo(() => ({ currency, setCurrency, fx, format }), [currency, setCurrency, fx, format]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyState {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used inside CurrencyProvider');
  return ctx;
}

/** ₹ / $ toggle used in the header and calculator. */
export function CurrencySwitch({ className }: { className?: string }) {
  const { currency, setCurrency } = useCurrency();
  return (
    <div role="group" aria-label="Currency" className={cn('inline-flex rounded-full border border-line bg-white p-0.5 text-sm font-semibold', className)}>
      {(['INR', 'USD'] as const).map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={currency === c}
          onClick={() => setCurrency(c)}
          className={cn('inline-flex h-9 items-center rounded-full px-3 transition', currency === c ? 'bg-navy text-white' : 'text-navy hover:bg-navy-50')}
        >
          {c === 'INR' ? '₹ INR' : '$ USD'}
        </button>
      ))}
    </div>
  );
}

/** Price in the chosen currency + ⓘ that shows the live rate. */
export function Money({ inr, className, showInfo = true }: { inr: number; className?: string; showInfo?: boolean }) {
  const { format, currency } = useCurrency();
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span>{format(inr)}</span>
      {showInfo && currency === 'USD' && <RateInfo />}
    </span>
  );
}

export function RateInfo() {
  const { fx } = useCurrency();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const tipId = useId();
  const updated = formatShortDateTime(fx?.updatedAt);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label="Show exchange rate"
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="relative inline-flex h-6 w-6 items-center justify-center rounded-full border border-line text-sm font-bold text-ink-mute before:absolute before:-inset-2.5 before:content-[''] hover:text-navy"
      >
        i
      </button>
      {open && (
        <span id={tipId} role="tooltip" className="absolute bottom-full right-0 z-30 mb-2 w-60 animate-fade-in rounded-xl border border-line bg-white p-3 text-left text-sm font-normal text-ink shadow-pop">
          {fx ? (
            <>
              <span className="block font-semibold text-navy">1 USD = ₹{fx.inrPerUsd.toFixed(2)}</span>
              <span className="mt-1 block text-ink-mute">Live rate{updated ? ` · updated ${updated}` : ''}</span>
              {fx.markupPct > 0 && <span className="mt-1 block text-ink-mute">Includes {fx.markupPct}% conversion margin.</span>}
              <span className="mt-1 block text-ink-mute">The rate is locked for 30 minutes at checkout.</span>
            </>
          ) : (
            'Loading rate…'
          )}
        </span>
      )}
    </span>
  );
}
