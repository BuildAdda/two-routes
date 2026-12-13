'use client';

import Link from 'next/link';
import { Card, EmptyState, Loading, PageHeader, Stat, StatusBadge, relativeTime } from '@tworoutes/ui';
import { Money } from '@/components/Currency';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { NotificationItem } from '@/lib/types';
import { useUser } from './AccountShell';

/** Every part may be missing if the API is partly degraded; the page shows zeros/empty lists instead of crashing. */
interface Dashboard {
  user?: { walletBalanceINR?: number; suiteId?: string; name?: string };
  counts?: Partial<{ inLocker: number; expected: number; activeShipments: number; unread: number; openTickets: number }>;
  activeShipments?: { _id: string; code: string; status: string; address?: { country?: string }; price?: { totalINR?: number; balanceDueINR?: number } }[];
  recentNotifications?: NotificationItem[];
}

export default function DashboardPage() {
  const me = useUser();
  const { data, error, loading, reload } = useApi<Dashboard>('/me/dashboard');

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return null;

  const counts = data.counts ?? {};
  const activeShipments = data.activeShipments ?? [];
  const notifications = data.recentNotifications ?? [];
  const firstName = me.name?.trim().split(/\s+/)[0] || 'there';

  return (
    <>
      <PageHeader
        title={`Hi, ${firstName}`}
        subtitle={`Your Suite ID is ${me.suiteId}`}
        actions={
          <Link href="/account/locker" className="inline-flex h-10 items-center rounded-full bg-navy px-5 text-sm font-semibold text-white hover:bg-navy-600">
            Ship my parcels
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href="/account/locker">
          <Stat label="In locker" value={counts.inLocker ?? 0} hint="Ready to ship" tone="teal" />
        </Link>
        <Link href="/account/expected">
          <Stat label="Expected" value={counts.expected ?? 0} hint="On the way to us" />
        </Link>
        <Link href="/account/shipments">
          <Stat label="Active shipments" value={counts.activeShipments ?? 0} />
        </Link>
        <Link href="/account/wallet">
          <Stat label="Wallet" value={<Money inr={data.user?.walletBalanceINR ?? 0} />} tone="orange" />
        </Link>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-navy">Shipments on the way</h2>
            <Link href="/account/shipments" className="text-sm text-teal">
              View all
            </Link>
          </div>
          {activeShipments.length === 0 ? (
            <EmptyState title="No active shipments" text="Select parcels in your locker to create one." />
          ) : (
            <ul className="divide-y divide-line">
              {activeShipments.map((s) => (
                <li key={s._id}>
                  <Link href={`/account/shipments/${s._id}`} className="flex items-center justify-between gap-3 py-3">
                    <span>
                      <span className="block font-medium text-navy">{s.code}</span>
                      <span className="text-sm text-ink-mute">To {s.address?.country ?? '-'}</span>
                    </span>
                    <span className="text-right">
                      <StatusBadge status={s.status} />
                      {(s.price?.balanceDueINR ?? 0) > 0 && <span className="mt-1 block text-sm text-orange-700">Balance due</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-navy">Latest alerts</h2>
            <Link href="/account/notifications" className="text-sm text-teal">
              {(counts.unread ?? 0) > 0 ? `${counts.unread} unread` : 'View all'}
            </Link>
          </div>
          {notifications.length === 0 ? (
            <EmptyState title="No alerts yet" />
          ) : (
            <ul className="space-y-3">
              {notifications.map((n) => (
                <li key={n._id} className="text-sm">
                  <p className="font-medium text-navy">{n.title}</p>
                  <p className="text-ink-soft">{n.body}</p>
                  <p className="text-sm text-ink-mute">{relativeTime(n.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
