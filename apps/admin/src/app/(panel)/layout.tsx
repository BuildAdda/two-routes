import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { getStaffUser } from '@/lib/server';
import { AdminShell } from '@/components/AdminShell';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await getStaffUser();
  if (!user) redirect('/login');
  return <AdminShell user={user}>{children}</AdminShell>;
}
