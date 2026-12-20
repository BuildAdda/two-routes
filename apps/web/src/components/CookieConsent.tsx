'use client';

import Link from 'next/link';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { OPEN_COOKIE_SETTINGS } from '@/lib/events';

const KEY = 'tr_cookie_consent';
type Choice = 'all' | 'essential';

function readChoice(): Choice | null {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'all' || v === 'essential' ? v : null;
  } catch (err) {
    console.warn('Cookie choice could not be read (storage blocked)', err);
    return null;
  }
}

/**
 * Cookie notice. Without a GA id the site only uses essential cookies and this is a
 * simple notice. With a GA id, Google Analytics loads ONLY after the visitor accepts.
 */
export function CookieConsent({ gaMeasurementId }: { gaMeasurementId?: string }) {
  const gaId = gaMeasurementId && /^G-[A-Z0-9]{4,20}$/i.test(gaMeasurementId) ? gaMeasurementId : undefined;
  const [choice, setChoice] = useState<Choice | null>(null);
  const [open, setOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readChoice();
    setChoice(saved);
    setOpen(saved === null);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen);
  }, []);

  // Publish the bar height so floating buttons (chat) sit above it, never under it.
  useEffect(() => {
    const root = document.documentElement;
    const el = barRef.current;
    if (!open || !el) {
      root.style.setProperty('--cookie-h', '0px');
      return;
    }
    const update = () => root.style.setProperty('--cookie-h', `${el.offsetHeight}px`);
    update();
    // Old browsers without ResizeObserver: fall back to window resizes.
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    if (ro) ro.observe(el);
    else window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
      root.style.setProperty('--cookie-h', '0px');
    };
  }, [open]);

  function save(value: Choice) {
    try {
      window.localStorage.setItem(KEY, value);
    } catch (err) {
      console.warn('Cookie choice could not be saved; it applies to this visit only', err);
    }
    setChoice(value);
    setOpen(false);
  }

  return (
    <>
      {gaId && choice === 'all' && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`}
          </Script>
        </>
      )}
      {open && (
        <div
          ref={barRef}
          role="region"
          aria-label="Cookie notice"
          className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-cookie animate-fade-in rounded-2xl border border-line bg-white/95 py-2 pl-4 pr-2 shadow-float backdrop-blur-xl sm:inset-x-auto sm:left-5 sm:max-w-md"
        >
          <div className={gaId ? 'flex flex-col gap-3 py-2' : 'flex items-center gap-3'}>
            <p className="text-[13px] leading-5 text-ink-soft">
              {gaId
                ? 'We use essential cookies to run this site and, with your permission, analytics cookies to improve it.'
                : 'We only use essential cookies needed to run this site (login, currency choice).'}{' '}
              <Link href="/cookie-policy" className="font-medium text-teal underline">
                Cookie policy
              </Link>
            </p>
            <div className="flex shrink-0 justify-end gap-2">
              {gaId ? (
                <>
                  <button type="button" onClick={() => save('essential')} className="btn btn-outline flex-1 px-4 text-sm md:flex-none">
                    Essential only
                  </button>
                  <button type="button" onClick={() => save('all')} className="btn btn-primary flex-1 px-4 text-sm md:flex-none">
                    Accept all
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => save('essential')} className="btn btn-primary px-5 text-sm">
                  OK
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
