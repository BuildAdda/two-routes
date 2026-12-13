import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { getSession } from '@/lib/server-api';
import { getSiteSettings } from '@/lib/site';
import { AccountShell } from './AccountShell';

export const metadata: Metadata = { title: 'My account', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const [session, settings] = await Promise.all([getSession(), getSiteSettings()]);
  if (!session) redirect('/login?next=/account');
  if (session.user.role !== 'customer') redirect('/login');
  const reaccept = session.needsReaccept
    ? {
        policies:
          session.reacceptPolicies.length > 0
            ? session.reacceptPolicies
            : settings.policies.filter((p) => p.slug === 'terms' || p.slug === 'privacy').map((p) => ({ slug: p.slug, title: p.title, version: p.version })),
      }
    : null;
  return (
    <AccountShell user={session.user} reaccept={reaccept} logo={<Logo image={settings.branding.logo} name={settings.site.companyName} />}>
      {children}
    </AccountShell>
  );
}
