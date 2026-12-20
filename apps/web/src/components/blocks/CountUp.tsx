'use client';

import { useEffect, useRef } from 'react';

/**
 * Renders the CMS value as-is (so SEO, no-JS and hydration all see the real text), then, when it scrolls into
 * view, counts the first number in it up from 0: "190+" → 0…190+, "Up to 70%" → Up to 0…70%.
 * Text is changed directly on the DOM node after hydration, so React's markup never differs.
 */
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    const m = value.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
    if (!el || !m || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    const [, pre = '', num = '0', post = ''] = m;
    const target = Number(num);
    const decimals = num.includes('.') ? (num.split('.')[1] ?? '').length : 0;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const dur = 1400;
        const tick = (t: number) => {
          const k = Math.min(1, (t - start) / dur);
          const eased = 1 - Math.pow(1 - k, 3);
          el.textContent = `${pre}${(target * eased).toFixed(decimals)}${post}`;
          if (k < 1) raf = requestAnimationFrame(tick);
        };
        el.textContent = `${pre}${(0).toFixed(decimals)}${post}`;
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = value;
    };
  }, [value]);
  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}
