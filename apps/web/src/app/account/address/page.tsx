'use client';

import { useState } from 'react';
import { Alert, Button, Card, Loading, PageHeader } from '@tworoutes/ui';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import { originLabel, usePublicSettings } from '@/lib/usePublicSettings';

interface VirtualAddress {
  suiteId: string;
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
}

export default function VirtualAddressPage() {
  const { data, error, loading, reload } = useApi<VirtualAddress>('/me/virtual-address');
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const settings = usePublicSettings();
  const origin = originLabel(settings.data?.lanes);

  if (loading) return <Loading />;
  if (error || !data) return <LoadError message={error ?? 'Address not available'} onRetry={reload} />;

  const rows: [string, string][] = [
    ['Full name', data.name ?? ''],
    ['Address line 1', data.line1 ?? ''],
    ['Address line 2', data.line2 ?? ''],
    ['City', data.city ?? ''],
    ['State', data.state ?? ''],
    ['PIN code', data.postalCode ?? ''],
    ['Country', data.country ?? ''],
    ['Phone', data.phone ?? ''],
  ];

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setCopyError(null);
      window.setTimeout(() => setCopied(null), 1500);
    } catch (err) {
      console.warn('Copy failed', err);
      setCopyError('Could not copy automatically. Please select the text and copy it.');
    }
  }

  const full = rows.filter(([, v]) => v).map(([, v]) => v).join('\n');

  return (
    <>
      <PageHeader title={`My ${origin.adjective} address`} subtitle={`Use this address on any online store in ${data.country || origin.name}. Always include your Suite ID.`} />
      <Card className="max-w-xl">
        <div className="mb-4 rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-700">
          Your Suite ID: <b className="text-lg">{data.suiteId}</b>
        </div>
        <dl className="divide-y divide-line">
          {rows
            .filter(([, v]) => v)
            .map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <dt className="text-sm text-ink-mute">{label}</dt>
                  <dd className="break-words font-medium text-navy">{value}</dd>
                </div>
                <button type="button" onClick={() => copy(label, value)} className="inline-flex min-h-[44px] shrink-0 items-center rounded-lg border border-line px-3 text-sm font-medium text-navy hover:bg-surface">
                  {copied === label ? 'Copied' : 'Copy'}
                </button>
              </div>
            ))}
        </dl>
        <Button block className="mt-4" onClick={() => copy('all', full)}>
          {copied === 'all' ? 'Full address copied' : 'Copy full address'}
        </Button>
        {copyError && (
          <div className="mt-3">
            <Alert tone="warning">{copyError}</Alert>
          </div>
        )}
      </Card>
      <p className="mt-4 max-w-xl text-sm text-ink-mute">
        Tip: after ordering, add the tracking number under <b>Expected parcels</b> so our warehouse can match your parcel faster.
      </p>
    </>
  );
}
