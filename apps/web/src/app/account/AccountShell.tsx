'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { SessionUser } from '@tworoutes/shared';
import { cn } from '@tworoutes/ui';
import { api } from '@tworoutes/ui/api';
import { ChatWidget } from '@/components/ChatWidget';
import { CurrencySwitch } from '@/components/Currency';
import { usePublicSettings, originLabel } from '@/lib/usePublicSettings';
import { ReacceptDialog, type ReacceptInfo } from './ReacceptDialog';

const NAV = [
  { href: '/account', label: 'Dashboard', icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
  { href: '/account/address', label: 'My address', icon: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' },
  { href: '/account/locker', label: 'Parcel locker', icon: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10' },
  { href: '/account/expected', label: 'Expected parcels', icon: 'M12 8v4l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z' },
  { href: '/account/shipments', label: 'Shipments & tracking', icon: 'M3 7h11v10H3zM14 10h4l3 3v4h-7M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z' },
  { href: '/account/wallet', label: 'Wallet', icon: 'M3 7h18v12H3zM16 13h2M3 7l3-4h12l3 4' },
  { href: '/account/payments', label: 'Payments & invoices', icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
  { href: '/account/tickets', label: 'Support tickets', icon: 'M4 5h16v11H8l-4 4z' },
  { href: '/account/messages', label: 'Messages', icon: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z' },
  { href: '/account/notifications', label: 'Notifications', icon: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4' },
  { href: '/account/records', label: 'Records & downloads', icon: 'M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3' },
  { href: '/account/profile', label: 'Profile & addresses', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' },
];
/** Mobile bottom bar: short labels so each fits one line. */
const BOTTOM: Record<string, string> = { '/account': 'Home', '/account/locker': 'Locker', '/account/shipments': 'Shipments', '/account/wallet': 'Wallet' };

const UserContext = createContext<SessionUser | null>(null);
export function useUser(): SessionUser {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser must be used inside AccountShell');
  return user;
}

function Icon({ d }: { d: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function AccountShell({ user, children, reaccept, logo }: { user: SessionUser; children: ReactNode; reaccept: ReacceptInfo | null; logo: ReactNode }) {
  const pathname = usePathname() ?? '/account';
  const settings = usePublicSettings();
  const origin = originLabel(settings.data?.lanes);
  const labelFor = (item: (typeof NAV)[number]) => (item.href === '/account/address' ? `My ${origin.adjective} address` : item.label);
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [pathname]);
  // Drawer: lock page scroll, close on Esc.
  useEffect(() => {
    if (!menu) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const isActive = (href: string) => (href === '/account' ? pathname === '/account' : pathname.startsWith(href));

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch (err) {
      console.warn('Logout request failed; clearing view anyway', err);
    }
    router.replace('/login');
    router.refresh();
  }

  const nav = (
    <nav aria-label="Account" className="space-y-0.5">
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(item.href) ? 'page' : undefined}
          className={cn('flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium', isActive(item.href) ? 'bg-navy text-white' : 'text-ink-soft hover:bg-navy-50')}
        >
          <Icon d={item.icon} />
          {labelFor(item)}
        </Link>
      ))}
      <button type="button" onClick={logout} className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50">
        <Icon d="M15 12H3m0 0l4-4m-4 4l4 4M9 4h10v16H9" />
        Log out
      </button>
    </nav>
  );

  return (
    <UserContext.Provider value={user}>
      <div className="min-h-dvh bg-surface pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="sticky top-0 z-header border-b border-line bg-white">
          <div className="flex h-14 items-center justify-between gap-3 px-4 lg:px-6">
            {logo}
            <div className="flex items-center gap-3">
              <CurrencySwitch className="hidden sm:inline-flex" />
              <span className="hidden min-w-0 text-right text-sm leading-tight sm:block">
                <span className="block max-w-[12rem] truncate font-semibold text-navy">{user.name}</span>
                <span className="text-ink-mute">Suite {user.suiteId}</span>
              </span>
              <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-navy hover:bg-navy-50 lg:hidden" aria-label="Open menu" aria-expanded={menu} onClick={() => setMenu(true)}>
                <Icon d="M4 7h16M4 12h16M4 17h16" />
              </button>
            </div>
          </div>
        </header>

        <div className="lg:grid lg:grid-cols-[260px_1fr]">
          <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] overflow-y-auto border-r border-line bg-white p-4 lg:block">{nav}</aside>
          <main id="main" className="min-w-0 px-4 py-5 sm:px-6 lg:py-8">
            {!user.emailVerified && (
              <div className="mb-4 rounded-xl border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-ink">
                Please verify your email.{' '}
                <Link href={`/verify?id=${encodeURIComponent(user.email)}&purpose=verify`} className="font-semibold underline">
                  Verify now
                </Link>
              </div>
            )}
            {children}
          </main>
        </div>

        {menu && (
          <div className="fixed inset-0 z-menu lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <button type="button" className="absolute inset-0 bg-navy/40" aria-label="Close menu" onClick={() => setMenu(false)} />
            <div className="absolute inset-y-0 right-0 w-[85%] max-w-xs overflow-y-auto bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-pop">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-navy">Suite {user.suiteId}</span>
                <CurrencySwitch />
              </div>
              {nav}
            </div>
          </div>
        )}

        <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-header grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {NAV.filter((n) => n.href in BOTTOM).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={cn('flex h-14 flex-col items-center justify-center gap-0.5 text-sm font-medium', isActive(item.href) ? 'text-teal' : 'text-ink-mute')}
            >
              <Icon d={item.icon} />
              {BOTTOM[item.href]}
            </Link>
          ))}
        </nav>
        <ChatWidget raised />
        {reaccept && <ReacceptDialog info={reaccept} onLogout={logout} />}
      </div>
    </UserContext.Provider>
  );
}
