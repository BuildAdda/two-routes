'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Navigation } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { isExternalHref } from '@/lib/format';
import { CurrencySwitch } from './Currency';

type NavLink = Navigation['header'][number];

function NavAnchor({
  link,
  className,
  current,
  onClick,
}: {
  link: NavLink;
  className: string;
  current?: boolean;
  onClick?: () => void;
}) {
  const newTab = link.newTab || isExternalHref(link.href);
  if (newTab) {
    return (
      <a href={link.href} className={className} target="_blank" rel="noopener noreferrer" onClick={onClick}>
        {link.label}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link
      href={link.href}
      className={className}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
    >
      {link.label}
    </Link>
  );
}

const isUsableLink = (l: NavLink | null | undefined): l is NavLink => Boolean(l?.href && l.label);

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Sticky site header. Links come from Admin → Navigation; the mobile menu traps focus, closes on Esc and locks page scroll. */
export function Header({ navigation, logo }: { navigation: Navigation; logo: ReactNode }) {
  const pathname = usePathname() ?? '/';
  const [open, setOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Hint cookie set by the API at login (the real session cookie is httpOnly).
  useEffect(() => setLoggedIn(document.cookie.split('; ').some((c) => c === 'tr_li=1')), [pathname]);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    toggleRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const { body } = document;
    const prevOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);

  const isCurrent = (href: string) =>
    !isExternalHref(href) && href !== '/' && (pathname === href || pathname.startsWith(`${href}/`));
  // Admin-edited lists: skip half-filled links instead of rendering broken anchors.
  const headerLinks = useMemo(() => (navigation?.header ?? []).filter(isUsableLink), [navigation?.header]);
  const mobileLinks = useMemo(
    () => [...headerLinks, ...(navigation?.mobileExtra ?? []).filter(isUsableLink)],
    [headerLinks, navigation?.mobileExtra],
  );
  const cta = {
    loggedInLabel: navigation?.headerCta?.loggedInLabel || 'My account',
    loggedOutLabel: navigation?.headerCta?.loggedOutLabel || 'Sign up free',
  };

  return (
    <>
      <header
        data-site-header
        className={cn(
          'sticky top-0 z-header border-b bg-white/95 transition-shadow duration-300 supports-[backdrop-filter]:bg-white/75 supports-[backdrop-filter]:backdrop-blur-xl supports-[backdrop-filter]:backdrop-saturate-150',
          scrolled ? 'border-line/70 shadow-soft' : 'border-transparent',
        )}
      >
        <div className="container flex h-16 items-center justify-between gap-3">
          {logo}
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {headerLinks.map((item) => (
              <NavAnchor
                key={`${item.href}-${item.label}`}
                link={item}
                current={isCurrent(item.href)}
                className={cn(
                  'inline-flex min-h-[40px] items-center rounded-full px-3.5 text-sm font-medium transition',
                  isCurrent(item.href) ? 'bg-teal-50 text-teal' : 'text-ink-soft hover:bg-navy-50 hover:text-navy',
                )}
              />
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <CurrencySwitch className="hidden sm:inline-flex" />
            {loggedIn ? (
              <Link
                href="/account"
                className="hidden min-h-[44px] items-center rounded-full bg-navy px-4 text-sm font-semibold text-white sm:inline-flex"
              >
                {cta.loggedInLabel}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold text-navy hover:bg-navy-50 sm:inline-flex"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="hidden min-h-[44px] items-center rounded-full bg-gradient-to-r from-teal to-teal-500 px-5 text-sm font-semibold text-white shadow-glow transition hover:-translate-y-0.5 sm:inline-flex"
                >
                  {cta.loggedOutLabel}
                </Link>
              </>
            )}
            <button
              ref={toggleRef}
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-navy hover:bg-navy-50 lg:hidden"
              aria-label="Open menu"
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen(true)}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {open && (
        <div
          id="mobile-menu"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-menu flex flex-col bg-white lg:hidden"
        >
          <div className="container flex h-16 shrink-0 items-center justify-between border-b border-line">
            {logo}
            <button
              type="button"
              onClick={close}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-navy hover:bg-navy-50"
              aria-label="Close menu"
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <nav
            aria-label="Mobile"
            className="container flex-1 overflow-y-auto overscroll-contain py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          >
            <ul className="flex flex-col gap-1">
              {mobileLinks.map((item) => (
                <li key={`${item.href}-${item.label}`}>
                  <NavAnchor
                    link={item}
                    current={isCurrent(item.href)}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'flex min-h-[48px] items-center rounded-xl px-3 text-base font-medium hover:bg-navy-50',
                      isCurrent(item.href) ? 'text-teal' : 'text-navy',
                    )}
                  />
                </li>
              ))}
            </ul>
            <div className="mt-4 px-3">
              <CurrencySwitch />
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 px-3">
              {loggedIn ? (
                <Link href="/account" className="btn btn-primary col-span-2">
                  {cta.loggedInLabel}
                </Link>
              ) : (
                <>
                  <Link href="/login" className="btn btn-outline">
                    Log in
                  </Link>
                  <Link href="/signup" className="btn btn-accent">
                    {cta.loggedOutLabel}
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
