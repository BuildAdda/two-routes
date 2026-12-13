'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { combineParcels, shipmentCreateSchema, type Paginated, type Quote, type ServiceCode } from '@tworoutes/shared';
import { Alert, Button, Card, Checkbox, EmptyState, Loading, PageHeader, cn } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Money } from '@/components/Currency';
import { isObjectId, validateForm } from '@/lib/validation';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import { usePublicSettings } from '@/lib/usePublicSettings';
import type { Address, Parcel } from '@/lib/types';

/** Same box estimate the API uses (shared code). */
function combined(parcels: Parcel[]) {
  const { weightKg, lengthCm, widthCm, heightCm } = combineParcels(parcels);
  return { weightKg, lengthCm, widthCm, heightCm };
}

export function ShipmentBuilder() {
  const router = useRouter();
  const params = useSearchParams();
  const ids = useMemo(() => (params.get('parcels') ?? '').split(',').map((id) => id.trim()).filter(isObjectId), [params]);
  const parcelsApi = useApi<Paginated<Parcel>>('/me/parcels?limit=100');
  const addressesApi = useApi<Address[]>('/me/addresses');
  const [addressId, setAddressId] = useState('');
  const [service, setService] = useState<ServiceCode>('express');
  const [insurance, setInsurance] = useState(false);
  const [repack, setRepack] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const settings = usePublicSettings();
  const destinations = settings.data?.lanes.destinations;

  const parcels = useMemo(() => (parcelsApi.data?.items ?? []).filter((p) => ids.includes(p._id) && p.status === 'in_locker' && !p.shipment), [parcelsApi.data, ids]);
  const addresses = addressesApi.data ?? [];
  const address = addresses.find((a) => a._id === addressId);
  // Only lanes the owner has switched on: inactive countries can't ship; non-quotable ones need a manual quote.
  const dest = address && destinations ? destinations.find((d) => d.code === address.country) : undefined;
  const laneState: 'unknown' | 'inactive' | 'contact' | 'ok' = !address || !destinations ? 'unknown' : !dest ? 'inactive' : dest.quotable ? 'ok' : 'contact';

  useEffect(() => {
    if (addressId) return;
    const preferred = addresses.find((a) => a.isDefault) ?? addresses[0];
    if (preferred) setAddressId(preferred._id);
  }, [addresses, addressId]);

  // Live estimate for all services whenever the address changes.
  useEffect(() => {
    if (!address || parcels.length === 0 || laneState === 'inactive' || laneState === 'contact') {
      setQuote(null);
      return;
    }
    const box = combined(parcels);
    const controller = new AbortController();
    api<{ quote: Quote }>('/public/quote', { body: { country: address.country, postalCode: address.postalCode, ...box }, signal: controller.signal })
      .then((r) => setQuote(r?.quote ?? null))
      .catch((err: unknown) => {
        if ((err as Error).name === 'AbortError') return;
        console.error('Shipment estimate failed', err);
        setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [address, parcels, laneState]);

  async function create() {
    setError(null);
    const check = validateForm(shipmentCreateSchema, { parcelIds: parcels.map((p) => p._id), addressId, service, insurance, repack });
    if (!check.ok) {
      setError(check.errors.addressId ? 'Please choose a delivery address.' : (Object.values(check.errors)[0] ?? 'Please check the shipment details.'));
      return;
    }
    setCreating(true);
    try {
      const shipment = await api<{ id: string }>('/me/shipments', { body: { parcelIds: check.data.parcelIds, addressId, service, insurance, repack } });
      if (!isObjectId(shipment?.id)) throw new Error('The shipment was created but its id was not returned. Please open Shipments to continue.');
      router.push(`/account/shipments/${shipment.id}/customs`);
    } catch (err) {
      console.error('Create shipment failed', err);
      setError(errorMessage(err));
      setCreating(false);
    }
  }

  if (parcelsApi.loading || addressesApi.loading) return <Loading />;
  if (parcelsApi.error) return <LoadError message={parcelsApi.error} onRetry={parcelsApi.reload} />;
  if (parcels.length === 0) {
    return (
      <EmptyState
        title="No parcels selected"
        text="Go to your locker and select the parcels you want to ship."
        action={
          <Link href="/account/locker" className="rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white">
            Open locker
          </Link>
        }
      />
    );
  }

  const box = combined(parcels);
  return (
    <>
      <PageHeader title="Create shipment" subtitle="Step 1 of 3 · Choose address and service. Next: customs form, then payment." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 font-semibold text-navy">Parcels ({parcels.length})</h2>
            <ul className="divide-y divide-line text-sm">
              {parcels.map((p) => (
                <li key={p._id} className="flex justify-between gap-3 py-2">
                  <span className="truncate">{p.description}</span>
                  <span className="shrink-0 text-ink-mute">{p.weightKg} kg</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-ink-mute">
              Combined estimate: {box.weightKg} kg · {box.lengthCm}×{box.widthCm}×{box.heightCm} cm
            </p>
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-navy">Deliver to</h2>
              <Link href="/account/profile#addresses" className="inline-flex min-h-[44px] items-center text-sm font-medium text-teal">
                + New address
              </Link>
            </div>
            {addressesApi.error ? (
              <LoadError message={addressesApi.error} onRetry={addressesApi.reload} />
            ) : addresses.length === 0 ? (
              <Alert tone="warning">
                Please <Link href="/account/profile#addresses" className="font-semibold underline">add a delivery address</Link> first.
              </Alert>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {addresses.map((a) => (
                  <label key={a._id} className={cn('cursor-pointer rounded-xl border p-3 text-sm', addressId === a._id ? 'border-teal ring-2 ring-teal/20' : 'border-line')}>
                    <input type="radio" name="address" className="sr-only" checked={addressId === a._id} onChange={() => setAddressId(a._id)} />
                    <span className="block font-medium text-navy">{a.label}</span>
                    <span className="block text-ink-soft">
                      {a.fullName}, {a.line1}, {a.city} {a.postalCode}, {a.country}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 font-semibold text-navy">Service</h2>
            {laneState === 'inactive' && (
              <div className="mb-3">
                <Alert tone="warning">
                  We do not ship to this address&apos;s country at the moment. Please choose another address or{' '}
                  <Link href="/contact" className="font-semibold underline">
                    contact us
                  </Link>
                  .
                </Alert>
              </div>
            )}
            {laneState === 'contact' && (
              <div className="mb-3">
                <Alert tone="info">
                  Online prices for {dest?.name} are not available yet.{' '}
                  <Link href={`/contact?subject=${encodeURIComponent(`Quote for ${dest?.name ?? ''}`)}`} className="font-semibold underline">
                    Contact us for a quote
                  </Link>
                  .
                </Alert>
              </div>
            )}
            {!quote ? (
              <p className="text-sm text-ink-mute">Choose an address to see prices.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                {(quote.services ?? []).map((s) => (
                  <label
                    key={s.service}
                    className={cn('rounded-xl border p-3', !s.available && 'opacity-50', s.available && 'cursor-pointer', service === s.service ? 'border-teal ring-2 ring-teal/20' : 'border-line')}
                  >
                    <input type="radio" name="service" className="sr-only" disabled={!s.available} checked={service === s.service} onChange={() => setService(s.service)} />
                    <span className="block font-semibold text-navy">{s.name}</span>
                    <span className="block text-sm text-ink-mute">{s.etaDays}</span>
                    <span className="mt-2 block text-lg font-bold text-navy">{s.available ? <Money inr={s.totalINR} /> : 'N/A'}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="mt-4 space-y-2">
              <Checkbox name="insurance" checked={insurance} onChange={(e) => setInsurance(e.target.checked)} label="Add insurance (based on the value you declare in the customs form)" />
              <Checkbox name="repack" checked={repack} onChange={(e) => setRepack(e.target.checked)} label="Repack into a smaller box to save weight" />
            </div>
          </Card>
        </div>

        <aside className="h-fit space-y-3 lg:sticky lg:top-20">
          <Card>
            <h2 className="font-semibold text-navy">Estimate</h2>
            {quote ? (
              <p className="mt-2 text-3xl font-bold text-navy">
                <Money inr={quote.services?.find((s) => s.service === service)?.totalINR ?? 0} />
              </p>
            ) : (
              <p className="mt-2 text-sm text-ink-mute">—</p>
            )}
            <p className="mt-1 text-sm text-ink-mute">Includes consolidation, handling and GST once created. Final price is confirmed after packing.</p>
            {error && (
              <div className="mt-3">
                <Alert tone="error">{error}</Alert>
              </div>
            )}
            <Button block size="lg" variant="accent" className="mt-4" loading={creating} disabled={!addressId || laneState === 'inactive' || laneState === 'contact'} onClick={create}>
              Continue to customs form
            </Button>
          </Card>
        </aside>
      </div>
    </>
  );
}
