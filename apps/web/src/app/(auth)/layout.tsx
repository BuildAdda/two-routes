import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { getSiteSettings } from '@/lib/site';

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const { branding, site } = await getSiteSettings();
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="container flex h-16 items-center justify-between gap-3">
        <Logo image={branding.logo} name={site.companyName} priority />
        <Link href="/" className="inline-flex min-h-[44px] items-center text-sm text-ink-soft hover:text-navy">
          ← Back to site
        </Link>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center px-3 py-4 xs:px-4 sm:items-center sm:py-12">
        <div className="w-full max-w-md rounded-2xl border border-line bg-white p-4 shadow-card xs:p-5 sm:p-8">{children}</div>
      </main>
      <footer className="container flex flex-wrap justify-center gap-x-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-sm text-ink-mute">
        <Link href="/terms" className="inline-flex min-h-[44px] items-center hover:text-navy">
          Terms
        </Link>
        <Link href="/privacy" className="inline-flex min-h-[44px] items-center hover:text-navy">
          Privacy
        </Link>
        <Link href="/contact" className="inline-flex min-h-[44px] items-center hover:text-navy">
          Help
        </Link>
      </footer>
    </div>
  );
}
