'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Input, Loading, PageHeader, Select } from '@tworoutes/ui';
import { customsSchema } from '@tworoutes/shared';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { isObjectId, validateForm, type FieldErrors } from '@/lib/validation';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Shipment } from '@/lib/types';

interface Item {
  description: string;
  hsCode: string;
  category: string;
  quantity: string;
  valueINR: string;
}

const CATEGORIES = ['Clothing', 'Cosmetics', 'Books', 'Electronics', 'Food (packed)', 'Jewellery', 'Gifts', 'Medicines', 'Other'];
const EMPTY: Item = { description: '', hsCode: '', category: 'Clothing', quantity: '1', valueINR: '' };

export default function CustomsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const validId = isObjectId(id);
  const { data: s, loading, error, reload } = useApi<Shipment>(validId ? `/me/shipments/${id}` : null);
  const [purpose, setPurpose] = useState('personal');
  const [items, setItems] = useState<Item[]>([{ ...EMPTY }]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    if (!s?.customs?.items?.length) return;
    setPurpose(s.customs.purpose ?? 'personal');
    setItems(
      s.customs.items.map((i) => ({
        description: i.description ?? '',
        hsCode: i.hsCode ?? '',
        category: i.category || EMPTY.category,
        quantity: String(i.quantity ?? 1),
        valueINR: i.valueINR === undefined || i.valueINR === null ? '' : String(i.valueINR),
      })),
    );
  }, [s]);

  const update = (index: number, key: keyof Item, value: string) => setItems((list) => list.map((it, i) => (i === index ? { ...it, [key]: value } : it)));
  const total = items.reduce((sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.valueINR) || 0), 0);

  async function save() {
    setFormError(null);
    setWarnings([]);
    const check = validateForm(customsSchema, {
      purpose,
      items: items.map((i) => ({
        description: i.description,
        hsCode: i.hsCode.trim() || undefined,
        category: i.category,
        quantity: i.quantity,
        valueINR: i.valueINR,
      })),
    });
    const local: FieldErrors = check.ok ? {} : { ...check.errors };
    items.forEach((it, i) => {
      if (it.description.trim().length < 2) local[`items.${i}.description`] = 'Describe the item (at least 2 characters)';
      if (!Number.isInteger(Number(it.quantity)) || Number(it.quantity) < 1) local[`items.${i}.quantity`] = 'Whole number, 1 or more';
      if (it.valueINR.trim() === '' || !(Number(it.valueINR) >= 0)) local[`items.${i}.valueINR`] = 'Enter the value in ₹';
    });
    setErrors(local);
    if (!check.ok || Object.keys(local).length > 0) {
      setFormError(local.items ?? local.purpose ?? 'Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      const res = await api<{ warnings?: { name: string }[] }>(`/me/shipments/${id}/customs`, { method: 'PUT', body: check.data });
      const flagged = (res?.warnings ?? []).map((w) => w.name).filter(Boolean);
      if (flagged.length > 0) {
        setWarnings(flagged);
        setSaving(false);
        return;
      }
      router.push(`/account/shipments/${id}`);
    } catch (err) {
      console.error('Saving customs declaration failed', { shipment: id, err });
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
      setSaving(false);
    }
  }

  if (!validId) return <Alert tone="error">Shipment not found. Please open it from your shipments list.</Alert>;
  if (loading && !s) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!s) return <Alert tone="error">Shipment not found</Alert>;
  if (!['draft', 'awaiting_payment'].includes(s.status)) return <Alert tone="info">The customs form can no longer be changed for this shipment.</Alert>;

  return (
    <>
      <PageHeader title="Customs declaration" subtitle={`Step 2 of 3 · Shipment ${s.code}. List every item in the box with its value.`} />
      <Card className="max-w-3xl">
        <Select
          name="purpose"
          label="Purpose of shipment"
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          options={[
            { value: 'personal', label: 'Personal use' },
            { value: 'gift', label: 'Gift' },
            { value: 'sample', label: 'Sample' },
            { value: 'commercial', label: 'Commercial' },
          ]}
          className="max-w-xs"
        />
        <div className="mt-6 space-y-4">
          {items.map((item, i) => (
            <fieldset key={i} className="rounded-xl border border-line p-4">
              <legend className="px-1 text-sm font-medium text-navy">Item {i + 1}</legend>
              <div className="grid gap-3 sm:grid-cols-6">
                <Input name={`d${i}`} label="Description" value={item.description} onChange={(e) => update(i, 'description', e.target.value)} className="sm:col-span-3" placeholder="e.g. Cotton kurta" error={errors[`items.${i}.description`]} />
                <Select name={`c${i}`} label="Category" value={item.category} onChange={(e) => update(i, 'category', e.target.value)} options={CATEGORIES.map((c) => ({ value: c, label: c }))} className="sm:col-span-3" error={errors[`items.${i}.category`]} />
                <Input name={`q${i}`} label="Qty" type="number" inputMode="numeric" min={1} value={item.quantity} onChange={(e) => update(i, 'quantity', e.target.value)} className="sm:col-span-1" error={errors[`items.${i}.quantity`]} />
                <Input name={`v${i}`} label="Value each (₹)" type="number" inputMode="numeric" min={0} value={item.valueINR} onChange={(e) => update(i, 'valueINR', e.target.value)} className="sm:col-span-2" error={errors[`items.${i}.valueINR`]} />
                <Input name={`h${i}`} label="HS code (optional)" value={item.hsCode} onChange={(e) => update(i, 'hsCode', e.target.value)} className="sm:col-span-2" error={errors[`items.${i}.hsCode`]} />
                {items.length > 1 && (
                  <div className="flex items-end sm:col-span-1">
                    <button
                      type="button"
                      aria-label={`Remove item ${i + 1}`}
                      onClick={() => {
                        setItems((list) => list.filter((_, x) => x !== i));
                        setErrors({});
                      }}
                      className="h-11 text-sm font-medium text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </fieldset>
          ))}
        </div>
        <button type="button" onClick={() => setItems((l) => [...l, { ...EMPTY }])} className="mt-3 text-sm font-semibold text-teal">
          + Add another item
        </button>
        <p className="mt-4 text-sm text-ink-soft">
          Total declared value: <b className="text-navy">₹{total.toLocaleString('en-IN')}</b>
        </p>
        {warnings.length > 0 && (
          <div className="mt-4">
            <Alert tone="warning">
              Saved. Please note these items may need extra checks: <b>{warnings.join(', ')}</b>.{' '}
              <button type="button" className="font-semibold underline" onClick={() => router.push(`/account/shipments/${id}`)}>
                Continue to payment
              </button>
            </Alert>
          </div>
        )}
        {formError && (
          <div className="mt-4">
            <Alert tone="error">{formError}</Alert>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button variant="accent" size="lg" loading={saving} onClick={save}>
            Save and continue to payment
          </Button>
          <Button variant="ghost" onClick={() => router.push(`/account/shipments/${id}`)}>
            Back
          </Button>
        </div>
        <p className="mt-4 text-sm text-ink-mute">Declare the true value. Items on the prohibited list are blocked automatically.</p>
      </Card>
    </>
  );
}
