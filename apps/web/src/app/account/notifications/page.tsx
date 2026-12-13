'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Paginated } from '@tworoutes/shared';
import { Button, Card, Checkbox, EmptyState, Loading, PageHeader, Pagination, cn, relativeTime } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { NotificationItem } from '@/lib/types';

interface Profile {
  name: string;
  phone: string;
  currency: 'INR' | 'USD';
  whatsappOptIn: boolean;
  notificationPrefs: { email: boolean; whatsapp: boolean; inApp: boolean };
}

export default function NotificationsPage() {
  const [page, setPage] = useState(1);
  const list = useApi<Paginated<NotificationItem>>(`/me/notifications?page=${page}`);
  const profile = useApi<Profile>('/me/profile');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function markAll() {
    try {
      await api('/me/notifications/read-all', { method: 'POST' });
      list.reload();
    } catch (err) {
      console.error('Marking all notifications read failed', err);
      setMsg(errorMessage(err));
    }
  }

  async function open(n: NotificationItem) {
    if (!n.readAt) {
      try {
        await api(`/me/notifications/${encodeURIComponent(n._id)}/read`, { method: 'POST' });
      } catch (err) {
        console.warn('Mark read failed', err);
      }
    }
  }

  async function savePrefs(next: Profile['notificationPrefs'], whatsappOptIn: boolean) {
    if (!profile.data) return;
    setSaving(true);
    setMsg(null);
    try {
      const { name, phone, currency } = profile.data;
      profile.setData(await api<Profile>('/me/profile', { method: 'PUT', body: { name, phone, currency, whatsappOptIn, notificationPrefs: next } }));
      setMsg('Preferences saved');
    } catch (err) {
      console.error('Saving notification preferences failed', err);
      setMsg(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const prefs = profile.data?.notificationPrefs;
  const whatsappOptIn = profile.data?.whatsappOptIn ?? false;
  const items = list.data?.items ?? [];

  return (
    <>
      <PageHeader title="Notifications" actions={<Button variant="secondary" size="sm" onClick={markAll}>Mark all as read</Button>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          {list.loading && !list.data && <Loading />}
          {list.error && <LoadError message={list.error} onRetry={list.reload} />}
          {list.data && items.length === 0 && <EmptyState title="No notifications" />}
          <ul className="space-y-2">
            {items.map((n) => {
              const body = (
                <div className={cn('rounded-xl border bg-white p-4', n.readAt ? 'border-line' : 'border-teal/40')}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-navy">{n.title}</p>
                    {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-teal" aria-label="Unread" />}
                  </div>
                  <p className="mt-0.5 text-sm text-ink-soft">{n.body}</p>
                  <p className="mt-1 text-sm text-ink-mute">{relativeTime(n.createdAt)}</p>
                </div>
              );
              return (
                <li key={n._id}>
                  {n.link ? (
                    <Link href={n.link} onClick={() => open(n)}>
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
          {list.data && <Pagination page={list.data.page} pages={list.data.pages} onChange={setPage} />}
        </div>
        <Card className="h-fit">
          <h2 className="font-semibold text-navy">Alert preferences</h2>
          {prefs ? (
            <div className="mt-4 space-y-3">
              <Checkbox name="inApp" label="In-app alerts" checked={prefs.inApp} disabled={saving} onChange={(e) => savePrefs({ ...prefs, inApp: e.target.checked }, whatsappOptIn)} />
              <Checkbox name="email" label="Email" checked={prefs.email} disabled={saving} onChange={(e) => savePrefs({ ...prefs, email: e.target.checked }, whatsappOptIn)} />
              <Checkbox
                name="whatsapp"
                label="WhatsApp"
                checked={prefs.whatsapp && whatsappOptIn}
                disabled={saving}
                onChange={(e) => savePrefs({ ...prefs, whatsapp: e.target.checked }, e.target.checked)}
              />
              {msg && <p className="text-sm text-ink-mute">{msg}</p>}
            </div>
          ) : profile.error ? (
            <div className="mt-4">
              <LoadError message={profile.error} onRetry={profile.reload} />
            </div>
          ) : (
            <Loading />
          )}
        </Card>
      </div>
    </>
  );
}
