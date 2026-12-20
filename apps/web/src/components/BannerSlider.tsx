'use client';

import { getImageProps } from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@tworoutes/ui';
import { imageSource } from '@/lib/images';
import { useReducedMotion } from '@/lib/useReducedMotion';

export interface BannerItem {
  id: string;
  title: string;
  subtitle?: string;
  ctaText?: string;
  ctaUrl?: string;
  imageDesktop: string;
  imageMobile?: string;
  alt?: string;
  autoScrollSec?: number;
}

/** Art-directed banner image: separate mobile/desktop files, optimised by next/image when the host allows it. */
function BannerPicture({ banner, eager }: { banner: BannerItem; eager: boolean }) {
  const mobileSrc = banner.imageMobile || banner.imageDesktop;
  const common = { alt: banner.alt ?? '', fill: true as const, sizes: '100vw', priority: eager };
  const {
    props: { srcSet: desktopSet },
  } = getImageProps({ ...common, ...imageSource(banner.imageDesktop) });
  const { props: mobileProps } = getImageProps({ ...common, ...imageSource(mobileSrc) });
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={desktopSet ?? banner.imageDesktop} />
      {/* alt comes from getImageProps */}
      {/* getImageProps does not set fetchpriority for `priority`; the first slide is the LCP image. */}
      <img
        {...mobileProps}
        fetchPriority={eager ? 'high' : undefined}
        className={cn('object-cover md:object-center lg:object-right', banner.imageMobile ? 'object-top' : 'object-center')}
      />
    </picture>
  );
}

const Arrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** Banners from Admin → Banner Manager. Auto-scroll keeps running under the mouse (the hero is most of the
 *  first screen, so hover-pause made it look broken); it pauses while a keyboard user is inside it, when the
 *  user presses pause, and under reduced motion. */
export function BannerSlider({
  banners: input,
  firstIsH1 = true,
  secondary,
  trust = [],
}: {
  banners: BannerItem[];
  firstIsH1?: boolean;
  /** Second button on every slide (e.g. "Check rates"); hidden when it repeats the slide's own CTA. */
  secondary?: { label: string; href: string };
  /** Short highlight chips along the bottom of the hero (desktop). */
  trust?: string[];
}) {
  // CMS data: drop anything that cannot be shown instead of crashing the hero.
  const banners = useMemo(() => (Array.isArray(input) ? input : []).filter((b) => b?.id && b.title && b.imageDesktop), [input]);
  const [rawIndex, setIndex] = useState(0);
  const [keyboardPause, setKeyboardPause] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const reducedMotion = useReducedMotion();
  const touchX = useRef<number | null>(null);
  const count = banners.length;
  // Stays valid if the list gets shorter (no effect needed).
  const index = count > 0 ? Math.min(rawIndex, count - 1) : 0;
  const go = useCallback((i: number) => {
    if (count > 0) setIndex(((i % count) + count) % count);
  }, [count]);
  const paused = keyboardPause || userPaused || reducedMotion;
  const rawSec = banners[index]?.autoScrollSec;
  const seconds = typeof rawSec === 'number' && Number.isFinite(rawSec) ? rawSec : 5;
  const slideMs = Math.max(seconds, 3) * 1000;

  useEffect(() => {
    if (count <= 1 || paused || seconds <= 0) return;
    const timer = window.setTimeout(() => go(index + 1), slideMs);
    return () => window.clearTimeout(timer);
  }, [index, paused, count, seconds, slideMs, go]);

  if (count === 0) return null;

  const track = (id: string) => {
    // Click counter must never block navigation; failures are only logged.
    fetch(`/api/public/banners/${encodeURIComponent(id)}/click`, { method: 'POST', keepalive: true }).catch(
      (err: unknown) => console.warn('Banner click not tracked', id, err),
    );
  };

  // v2 white hero. The banner art is made for this: desktop files are 3:1 with an empty white left third for
  // the text, phone files are 4:5 fading to white at the bottom. So the art is shown at its own ratio (never
  // cropped into the photo): phone 4:5 with the text below, tablet 3:1 with the text below, desktop full-bleed
  // at 3:1 (at least 30rem tall; any extra crop comes off the empty white left side) with the text on the left.
  return (
    <section
      data-hero={firstIsH1 ? '' : undefined}
      aria-roledescription="carousel"
      aria-label="Offers"
      className="relative"
      // Only keyboard focus pauses; a mouse click on a dot leaves focus on it and must not stop the slideshow.
      onFocus={(e) => {
        try {
          setKeyboardPause(e.target.matches(':focus-visible'));
        } catch (err) {
          console.warn('Banner focus check failed', err);
          setKeyboardPause(false);
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKeyboardPause(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        if (start !== null && end !== undefined && Math.abs(end - start) > 40)
          go(index + (end < start ? 1 : -1));
        touchX.current = null;
      }}
    >
      <div className="relative overflow-hidden bg-white">
        <div
          className={cn('relative flex', !reducedMotion && 'transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]')}
          style={{ transform: `translateX(-${index * 100}%)` }}
          aria-live={paused ? 'polite' : 'off'}
        >
          {banners.map((b, i) => (
            <div
              key={b.id}
              className="relative flex w-full shrink-0 flex-col lg:block lg:h-[clamp(30rem,33.34vw,42rem)]"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              <div className="relative aspect-[4/5] w-full md:aspect-[3/1] lg:absolute lg:inset-0 lg:aspect-auto">
                <BannerPicture banner={b} eager={i === 0} />
                <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-white to-transparent md:h-1/6 lg:inset-y-0 lg:left-0 lg:right-auto lg:h-auto lg:w-[60%] lg:bg-gradient-to-r lg:from-white lg:from-40% lg:via-white/80 lg:to-transparent" />
              </div>
              <div className="relative -mt-10 flex flex-1 flex-col pb-20 md:mt-0 md:pt-6 lg:absolute lg:inset-0 lg:mt-0 lg:justify-center lg:pb-16 lg:pt-0">
                <div className="container">
                  <div
                    className={cn(
                      'max-w-xl text-navy lg:max-w-[34rem]',
                      !reducedMotion && 'transition duration-700 ease-out',
                      i === index ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0',
                    )}
                  >
                    {i === 0 && firstIsH1 ? (
                      <h1 className="h1-fluid text-navy">{b.title}</h1>
                    ) : (
                      <p className="h1-fluid text-navy">{b.title}</p>
                    )}
                    {b.subtitle && <p className="lead-fluid mt-4 max-w-lg text-ink-soft">{b.subtitle}</p>}
                    <div className="mt-8 flex flex-col gap-3 xs:flex-row xs:flex-wrap">
                      {b.ctaText && b.ctaUrl && (
                        <Link href={b.ctaUrl} onClick={() => track(b.id)} className="btn btn-accent">
                          {b.ctaText} <Arrow />
                        </Link>
                      )}
                      {secondary && secondary.href !== b.ctaUrl && (
                        <Link href={secondary.href} className="btn btn-outline">
                          {secondary.label}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {trust.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-6 hidden lg:block">
            <ul className="container flex flex-wrap gap-2" aria-label="Highlights">
              {trust.map((t) => (
                <li key={t} className="inline-flex items-center gap-2 rounded-full border border-line bg-white/90 px-3.5 py-1.5 text-sm text-ink-soft shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        )}

        {count > 1 && (
          <div className="absolute inset-x-0 bottom-3 lg:bottom-5">
            <div className="container flex items-center justify-center gap-1 lg:justify-end">
              <button
                type="button"
                onClick={() => setUserPaused((p) => !p)}
                aria-label={userPaused ? 'Play slideshow' : 'Pause slideshow'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-navy hover:bg-navy-50 lg:bg-white/90 lg:shadow-sm"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  {userPaused ? <path d="M7 4l13 8-13 8z" /> : <path d="M6 4h4v16H6zM14 4h4v16h-4z" />}
                </svg>
              </button>
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Show slide ${i + 1}`}
                  aria-current={i === index}
                  onClick={() => go(i)}
                  className="inline-flex h-11 min-w-[24px] items-center justify-center"
                >
                  <span className={cn('relative block h-1.5 overflow-hidden rounded-full bg-navy/15 transition-all duration-300', i === index ? 'w-10' : 'w-4')}>
                    {i === index && (
                      <span
                        key={`${index}-${paused ? 'p' : 'r'}`}
                        className="absolute inset-y-0 left-0 rounded-full bg-teal"
                        style={
                          paused
                            ? { width: '100%' }
                            : { width: '0%', animation: `hero-progress ${slideMs}ms linear forwards` }
                        }
                      />
                    )}
                  </span>
                </button>
              ))}
              {[
                { label: 'Previous slide', step: -1, d: 'M15 18l-6-6 6-6' },
                { label: 'Next slide', step: 1, d: 'M9 6l6 6-6 6' },
              ].map((a) => (
                <button
                  key={a.label}
                  type="button"
                  aria-label={a.label}
                  onClick={() => go(index + a.step)}
                  className="ml-1 hidden h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-navy shadow-sm transition hover:border-navy lg:inline-flex"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={a.d} />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
