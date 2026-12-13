'use client';

import { useState, type FormEvent } from 'react';
import { preAlertSchema, type Paginated } from '@tworoutes/shared';
import { Alert, Button, Card, DataTable, Input, Loading, PageHeader, formatDate } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { validateForm, type FieldErrors } from '@/lib/validation';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Parcel } from '@/lib/types';

export default function ExpectedParcelsPage() {
  const { data, error, loading, reload } = useApi<Paginated<Parcel>>('/me/parcels?status=expected&limit=100');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const rawValue = String(fd.get('expectedValueINR') ?? '').trim();
    setFormError(null);
    const check = validateForm(
      preAlertSchema,
      {
        store: String(fd.get('store') ?? ''),
        trackingNumber: String(fd.get('trackingNumber') ?? ''),
        description: String(fd.get('description') ?? ''),
        expectedValueINR: rawValue === '' ? undefined : rawValue,
      },
      {
        store: 'Enter the store or seller name',
        trackingNumber: 'Enter the tracking number (at least 4 characters)',
        description: 'Describe what is inside',
        expectedValueINR: 'Enter a valid amount in ₹',
      },
    );
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const { expectedValueINR, ...rest } = check.data;
      await api('/me/parcels/expected', { body: { ...rest, expectedValueINR: expectedValueINR && expectedValueINR > 0 ? expectedValueINR : undefined } });
      form.reset();
      reload();
    } catch (err) {
      console.error('Adding expected parcel failed', err);
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm('Remove this expected parcel?')) return;
    try {
      await api(`/me/parcels/expected/${encodeURIComponent(id)}`, { method: 'DELETE' });
      reload();
    } catch (err) {
      console.error('Removing expected parcel failed', { id, err });
      window.alert(errorMessage(err));
    }
  }

  return (
    <>
      <PageHeader title="Expected parcels" subtitle="Tell us what is on the way so our warehouse can match it to you quickly." />
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Card>
          <h2 className="mb-4 font-semibold text-navy">Add a pre-alert</h2>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <Input name="store" label="Store / seller" placeholder="e.g. Amazon" required error={errors.store} />
            <Input name="trackingNumber" label="Tracking number" required error={errors.trackingNumber} />
            <Input name="description" label="What is inside" placeholder="e.g. 2 cotton kurtas" required error={errors.description} />
            <Input name="expectedValueINR" label="Value (₹, optional)" type="number" inputMode="numeric" min={0} error={errors.expectedValueINR} />
            {formError && <Alert tone="error">{formError}</Alert>}
            <Button type="submit" block loading={saving}>
              Add parcel
            </Button>
          </form>
        </Card>
        <div>
          {loading && !data ? (
            <Loading />
          ) : error ? (
            <LoadError message={error} onRetry={reload} />
          ) : (
            <DataTable
              rows={data?.items ?? []}
              empty="No expected parcels"
              columns={[
                { key: 'store', label: 'Store', render: (p) => p.store ?? '-' },
                { key: 'desc', label: 'Item', render: (p) => p.description },
                { key: 'tracking', label: 'Tracking', render: (p) => <span className="break-all font-mono text-sm">{p.trackingNumber}</span> },
                { key: 'date', label: 'Added', render: (p) => formatDate(p.createdAt) },
                {
                  key: 'actions',
                  label: '',
                  render: (p) => (
                    <button type="button" onClick={() => remove(p._id)} className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-red-700">
                      Remove
                    </button>
                  ),
                },
              ]}
            />
          )}
        </div>
      </div>
    </>
  );
}
