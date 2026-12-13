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
        className={cn('object-cover md:object-center', banner.imageMobile ? 'object-top' : 'object-center')}
      />
    </picture>
  );
}

/** Banners from Admin → Banner Manager. Auto-scroll keeps running under the mouse (the hero is most of the
 *  first screen, so hover-pause made it look broken); it pauses while a keyboard user is inside it, when the
 *  user presses pause, and under reduced motion. */
export function BannerSlider({ banners: input, firstIsH1 = true }: { banners: BannerItem[]; firstIsH1?: boolean }) {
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

  useEffect(() => {
    const raw = banners[index]?.autoScrollSec;
    const seconds = typeof raw === 'number' && Number.isFinite(raw) ? raw : 5;
    if (count <= 1 || paused || seconds <= 0) return;
    const timer = window.setTimeout(() => go(index + 1), Math.max(seconds, 3) * 1000);
    return () => window.clearTimeout(timer);
  }, [index, paused, count, banners, go]);

  if (count === 0) return null;

  const track = (id: string) => {
    // Click counter must never block navigation; failures are only logged.
    fetch(`/api/public/banners/${encodeURIComponent(id)}/click`, { method: 'POST', keepalive: true }).catch(
      (err: unknown) => console.warn('Banner click not tracked', id, err),
    );
  };

  // Minimalism (UI Style Guide v2.2, page 7): a light rounded card inside the page width, dark light-weight text
  // over a white fade on the left (desktop), art on top + text below (phone), arrows + dots.
  return (
    <section
      data-hero={firstIsH1 ? '' : undefined}
      aria-roledescription="carousel"
      aria-label="Offers"
      className="container relative pt-4 sm:pt-6"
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
      <div className="relative overflow-hidden rounded-2xl border border-line bg-surface">
        <div
          className={cn('flex', !reducedMotion && 'transition-transform duration-[400ms] ease-out')}
          style={{ transform: `translateX(-${index * 100}%)` }}
          aria-live={paused ? 'polite' : 'off'}
        >
          {banners.map((b, i) => (
            <div
              key={b.id}
              className="relative flex w-full shrink-0 flex-col bg-white lg:block lg:h-[26rem]"
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              {/* Phone (mobile art 4:5) and tablet (wide art 3:1): art on top, text below it — never text over the art.
                Desktop (lg+): text over the left side of the wide art, which is designed with room for it. */}
              <div className="relative aspect-[5/4] max-h-[60svh] w-full md:aspect-[3/1] md:max-h-none lg:absolute lg:inset-0 lg:aspect-auto">
                <BannerPicture banner={b} eager={i === 0} />
                <div className="absolute inset-x-0 bottom-0 h-1/5 bg-gradient-to-t from-white to-transparent lg:inset-0 lg:h-auto lg:bg-gradient-to-r lg:from-white lg:via-white/80 lg:to-transparent" />
              </div>
              <div className="relative flex flex-1 flex-col px-5 pb-16 pt-2 sm:px-8 lg:absolute lg:inset-y-0 lg:left-0 lg:justify-center lg:px-14 lg:pb-0 lg:pt-0">
                <div className="max-w-md text-navy">
                  {i === 0 && firstIsH1 ? (
                    <h1 className="h1-fluid">{b.title}</h1>
                  ) : (
                    <p className="h1-fluid">{b.title}</p>
                  )}
                  {b.subtitle && <p className="lead-fluid mt-3 text-ink-soft">{b.subtitle}</p>}
                  {b.ctaText && b.ctaUrl && (
                    <Link href={b.ctaUrl} onClick={() => track(b.id)} className="btn btn-accent mt-6">
                      {b.ctaText}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {count > 1 && (
          <>
            {[
              { label: 'Previous slide', step: -1, side: 'left-3', d: 'M15 18l-6-6 6-6' },
              { label: 'Next slide', step: 1, side: 'right-3', d: 'M9 6l6 6-6 6' },
            ].map((a) => (
              <button
                key={a.label}
                type="button"
                aria-label={a.label}
                onClick={() => go(index + a.step)}
                className={cn(
                  'absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white/90 text-navy shadow-card transition hover:bg-white lg:inline-flex',
                  a.side,
                )}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={a.d} />
                </svg>
              </button>
            ))}
            <div className="absolute bottom-3 left-0 right-0 flex items-center justify-center gap-1 lg:bottom-4">
              <button
                type="button"
                onClick={() => setUserPaused((p) => !p)}
                aria-label={userPaused ? 'Play slideshow' : 'Pause slideshow'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-navy hover:bg-navy-50"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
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
                  className="inline-flex h-11 min-w-[28px] items-center justify-center"
                >
                  <span
                    className={cn(
                      'block h-2 rounded-full transition-all',
                      i === index ? 'w-6 bg-navy' : 'w-2 bg-navy/25',
                    )}
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
