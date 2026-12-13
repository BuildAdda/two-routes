'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Paginated } from '@tworoutes/shared';
import { Button, EmptyState, Loading, PageHeader, StatusBadge, cn, formatDate } from '@tworoutes/ui';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Parcel } from '@/lib/types';

const DAY = 86_400_000;
const FREE_DAYS = 30;

export default function LockerPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Paginated<Parcel>>('/me/parcels?limit=100');
  const [selected, setSelected] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);

  // Photo viewer: close with Esc like the other dialogs.
  useEffect(() => {
    if (!photo) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPhoto(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [photo]);

  // Tells the chat bubble to move above the "Ship now" bar while it is shown.
  const hasBar = selected.length > 0;
  useEffect(() => {
    if (hasBar) document.body.dataset.actionbar = '1';
    else delete document.body.dataset.actionbar;
    return () => {
      delete document.body.dataset.actionbar;
    };
  }, [hasBar]);

  const parcels = data?.items ?? [];
  const shippable = parcels.filter((p) => p.status === 'in_locker' && !p.shipment);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const totalKg = shippable.filter((p) => selected.includes(p._id)).reduce((sum, p) => sum + (p.weightKg ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Parcel locker"
        subtitle="Parcels we received for you. Select one or more to ship (combining saves money)."
        actions={
          <Link href="/account/expected" className="inline-flex h-10 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-navy">
            + Add expected parcel
          </Link>
        }
      />
      {loading && !data && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && parcels.length === 0 && (
        <EmptyState
          title="Your locker is empty"
          text="Shop at any online store using your TwoRoutes address. Parcels appear here when they reach our warehouse."
          action={
            <Link href="/account/address" className="rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white">
              See my address
            </Link>
          }
        />
      )}

      <ul className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3', hasBar && 'pb-24')}>
        {parcels.map((p) => {
          const canSelect = shippable.includes(p);
          const receivedMs = p.receivedAt ? new Date(p.receivedAt).getTime() : Number.NaN;
          const days = Number.isNaN(receivedMs) ? 0 : Math.max(Math.floor((Date.now() - receivedMs) / DAY), 0);
          const isSelected = selected.includes(p._id);
          const cover = p.photos?.[0];
          return (
            <li key={p._id}>
              <div className={cn('flex h-full gap-3 rounded-2xl border bg-white p-3', isSelected ? 'border-teal ring-2 ring-teal/20' : 'border-line')}>
                <button
                  type="button"
                  onClick={() => cover && setPhoto(cover)}
                  disabled={!cover}
                  className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface"
                  aria-label={cover ? `View photo of ${p.description}` : 'No photo'}
                >
                  {cover ? <img src={cover} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="text-sm text-ink-mute">No photo</span>}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-medium text-navy">{p.description}</p>
                    {canSelect ? (
                      <label className="-m-3 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                        <input type="checkbox" checked={isSelected} onChange={() => toggle(p._id)} aria-label={`Select ${p.description}`} className="h-5 w-5 rounded border-line text-teal" />
                      </label>
                    ) : (
                      <StatusBadge status={p.shipment ? 'packing' : p.status} />
                    )}
                  </div>
                  <p className="text-sm text-ink-mute">{p.store ?? 'Store'} · {p.trackingNumber}</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {p.weightKg} kg · {p.lengthCm}×{p.widthCm}×{p.heightCm} cm
                  </p>
                  <p className={cn('mt-1 text-sm', days > FREE_DAYS ? 'text-orange-700' : 'text-ink-mute')}>
                    Received {formatDate(p.receivedAt)} · {days} day{days === 1 ? '' : 's'} stored
                    {days > FREE_DAYS ? ' (storage fee applies)' : ''}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white p-3 shadow-pop lg:bottom-0 lg:left-[260px]">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <p className="text-sm">
              <b>{selected.length}</b> parcel{selected.length > 1 ? 's' : ''} · {totalKg.toFixed(2)} kg
            </p>
            <Button variant="accent" onClick={() => router.push(`/account/ship?parcels=${encodeURIComponent(selected.join(','))}`)}>
              Ship {selected.length > 1 ? 'together' : 'now'} →
            </Button>
          </div>
        </div>
      )}

      {photo && (
        <div role="dialog" aria-modal="true" aria-label="Parcel photo" className="fixed inset-0 z-50 flex items-center justify-center bg-navy/80 p-4" onClick={() => setPhoto(null)}>
          <img src={photo} alt="Parcel" className="max-h-[85dvh] max-w-full rounded-xl" />
        </div>
      )}
    </>
  );
}
