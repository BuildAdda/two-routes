'use client';

import { useEffect } from 'react';

/**
 * Fades `[data-reveal]` elements in as they scroll into view. `data-reveal-delay="120"` staggers siblings.
 *
 * Uses the Web Animations API (`el.animate`) and never touches attributes, classes or inline styles: blocks
 * streamed in by Suspense may hydrate after this runs, and any DOM attribute change before that would be a
 * hydration mismatch. Content is never hidden by CSS, so without JS (or with reduced motion) it simply shows.
 * Watches the DOM too, so blocks that stream in later or arrive on client navigation are picked up.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    if (typeof Element.prototype.animate !== 'function') return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          const el = e.target as HTMLElement;
          el.animate(
            [
              { opacity: 0, transform: 'translateY(24px)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 700, delay: Number(el.dataset.revealDelay) || 0, easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'backwards' },
          );
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0 },
    );
    const seen = new WeakSet<Element>();
    const scan = () => {
      document.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        // Already on screen when found: leave it alone (no flash of content above the fold).
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) return;
        io.observe(el);
      });
    };
    scan();
    let raf = 0;
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(scan);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}
