'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ADMIN_MODULES, ROLE_MODULES, type AdminModule, type SessionUser, type StaffRole } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { api } from '@tworoutes/ui/api';
import { FeedbackProvider } from './feedback';
import { NavIcon } from './NavIcon';

const StaffContext = createContext<{ user: SessionUser; can: (m: AdminModule) => boolean } | null>(null);

export function useStaff() {
  const ctx = useContext(StaffContext);
  if (!ctx) throw new Error('useStaff must be used inside AdminShell');
  return ctx;
}

/** Modules only the owner may open, whatever ROLE_MODULES says. */
const OWNER_ONLY: AdminModule[] = ['lanes'];

export function AdminShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    drawer.current?.querySelector<HTMLElement>('a,button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const allowed = useMemo(() => {
    const set = new Set(ROLE_MODULES[user.role as StaffRole] ?? []);
    if (user.role !== 'owner') for (const m of OWNER_ONLY) set.delete(m);
    return set;
  }, [user.role]);
  // Stable references: pages memoise on `can` (e.g. the Navigation tabs), so it must not change every render.
  const can = useCallback((m: AdminModule) => allowed.has(m), [allowed]);
  const staffValue = useMemo(() => ({ user, can }), [user, can]);
  const [loggingOut, setLoggingOut] = useState(false);
  const groups = useMemo(() => {
    const map = new Map<string, (typeof ADMIN_MODULES)[number][]>();
    for (const m of ADMIN_MODULES) {
      if (!allowed.has(m.key)) continue;
      map.set(m.group, [...(map.get(m.group) ?? []), m]);
    }
    return [...map.entries()];
  }, [allowed]);

  const isActive = (path: string) => (path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`));

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch (err) {
      // The session cookie may already be gone; send the user to the login page either way.
      console.warn('[admin] logout request failed', err);
    }
    router.replace('/login');
    router.refresh();
  }

  // Longest matching path wins, so '/' only matches the dashboard itself.
  const current = ADMIN_MODULES.find((m) => isActive(m.path));
  const initials =
    (user.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'A';

  const brand = (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg px-2 py-1">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy text-sm font-bold text-white" aria-hidden="true">
        TR
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-bold text-navy">
          Two<span className="text-teal">Routes</span>
        </span>
        <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-mute">Admin</span>
      </span>
    </Link>
  );

  const nav = (
    <nav aria-label="Admin" className="space-y-5">
      {groups.map(([group, items]) => (
        <div key={group}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-mute">{group}</p>
          <ul className="mt-1.5 space-y-0.5">
            {items.map((m) => {
              const active = isActive(m.path);
              return (
                <li key={m.key}>
                  <Link
                    href={m.path}
                    aria-current={active ? 'page' : undefined}
                    title={m.label}
                    className={cn(
                      'group flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                      active ? 'bg-navy text-white shadow-card' : 'text-ink-soft hover:bg-surface hover:text-navy',
                    )}
                  >
                    <NavIcon name={m.key} className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-white' : 'text-ink-mute group-hover:text-navy')} />
                    <span className="min-w-0 truncate">{m.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <StaffContext.Provider value={staffValue}>
      <FeedbackProvider>
        <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
          <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-white lg:flex">
            <div className="flex h-16 shrink-0 items-center border-b border-line px-4">{brand}</div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 [scrollbar-width:thin]">{nav}</div>
          </aside>
          <div className="flex min-w-0 flex-col">
            <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-3 backdrop-blur sm:px-5 lg:px-8">
              <button
                ref={menuButton}
                type="button"
                className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-navy hover:bg-surface lg:hidden"
                aria-label="Open menu"
                aria-expanded={open}
                aria-controls="admin-drawer"
                onClick={() => setOpen(true)}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="hidden text-ink-mute sm:inline">{current?.group ?? 'Admin'}</span>
                <span className="hidden text-line sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="truncate font-semibold text-navy">{current?.label ?? 'Admin panel'}</span>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
                <span className="hidden text-right text-sm leading-tight sm:block">
                  <span className="block max-w-[14rem] truncate font-semibold text-navy">{user.name}</span>
                  <span className="text-xs capitalize text-ink-mute">{user.role}</span>
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-700" aria-hidden="true">
                  {initials}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  disabled={loggingOut}
                  className="flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm font-medium text-navy hover:border-navy disabled:opacity-60"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                  </svg>
                  <span className="hidden sm:inline">{loggingOut ? 'Logging out…' : 'Log out'}</span>
                  <span className="sr-only sm:hidden">Log out</span>
                </button>
              </div>
            </header>
            <main className="mx-auto w-full max-w-[1600px] flex-1 px-3 py-5 sm:px-5 lg:px-8 lg:py-7">{children}</main>
          </div>
        </div>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu" id="admin-drawer">
            <button type="button" tabIndex={-1} className="absolute inset-0 bg-navy/40" aria-label="Close menu" onClick={() => setOpen(false)} />
            <div ref={drawer} className="absolute inset-y-0 left-0 w-[85vw] max-w-xs overflow-y-auto bg-white p-3 shadow-pop">
              <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                {brand}
                <button type="button" onClick={() => setOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-lg text-navy hover:bg-surface" aria-label="Close menu">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
              {nav}
            </div>
          </div>
        )}
      </FeedbackProvider>
    </StaffContext.Provider>
  );
}
