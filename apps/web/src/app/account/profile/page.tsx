'use client';

import { useState, type FormEvent } from 'react';
import { addressSchema, changePasswordSchema, profileSchema, type ConsentRecord } from '@tworoutes/shared';
import { Alert, Button, Card, Checkbox, Input, Loading, PageHeader, Select, StatusBadge, formatDate } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { validateForm, type FieldErrors } from '@/lib/validation';
import { useCurrency } from '@/components/Currency';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Address } from '@/lib/types';
import { destinationOptions, usePublicSettings } from '@/lib/usePublicSettings';

interface Profile {
  name: string;
  email: string;
  phone: string;
  suiteId: string;
  currency: 'INR' | 'USD';
  whatsappOptIn: boolean;
  notificationPrefs: { email: boolean; whatsapp: boolean; inApp: boolean };
  kycStatus: string;
  marketingOptIn?: boolean;
  consents?: ConsentRecord[];
}


function ProfileForm({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const { setCurrency } = useCurrency();
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const currency = fd.get('currency') === 'USD' ? 'USD' : 'INR';
    setMsg(null);
    const check = validateForm(
      profileSchema,
      {
        name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
        currency,
        whatsappOptIn: fd.get('whatsappOptIn') === 'on',
        notificationPrefs: profile.notificationPrefs ?? { email: true, whatsapp: false, inApp: true },
      },
      { name: 'Enter your full name' },
    );
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const saved = await api<Profile>('/me/profile', { method: 'PUT', body: check.data });
      setCurrency(currency);
      onSaved(saved);
      setMsg({ tone: 'success', text: 'Profile saved' });
    } catch (err) {
      console.error('Saving profile failed', err);
      setErrors(fieldErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Input name="name" label="Full name" defaultValue={profile.name} required error={errors.name} />
      <Input name="email" label="Email" defaultValue={profile.email} disabled hint="Contact support to change your email" />
      <Input name="phone" label="Mobile / WhatsApp" type="tel" defaultValue={profile.phone} required error={errors.phone} />
      <Select name="currency" label="Show prices in" defaultValue={profile.currency} options={[{ value: 'INR', label: '₹ Indian Rupee' }, { value: 'USD', label: '$ US Dollar' }]} />
      <Checkbox name="whatsappOptIn" defaultChecked={profile.whatsappOptIn} label="Send me updates on WhatsApp" />
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Button type="submit" loading={saving}>
        Save profile
      </Button>
    </form>
  );
}

function AddressForm({ initial, onDone }: { initial?: Address; onDone: () => void }) {
  const settings = usePublicSettings();
  const options = destinationOptions(settings.data?.lanes, initial?.country);
  const fallbackCountry = options.find((o) => o.value === 'US')?.value ?? options[0]?.value ?? '';
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input = {
      label: String(fd.get('label') ?? ''),
      fullName: String(fd.get('fullName') ?? ''),
      phone: String(fd.get('phone') ?? ''),
      line1: String(fd.get('line1') ?? ''),
      line2: String(fd.get('line2') ?? ''),
      city: String(fd.get('city') ?? ''),
      state: String(fd.get('state') ?? ''),
      postalCode: String(fd.get('postalCode') ?? ''),
      country: String(fd.get('country') ?? ''),
      isDefault: fd.get('isDefault') === 'on',
    };
    setError(null);
    const check = validateForm(addressSchema, input, {
      label: 'Give this address a short label, e.g. Home',
      fullName: 'Enter the receiver’s full name',
      line1: 'Enter the street address',
      city: 'Enter the city',
      state: 'Enter the state or province',
      postalCode: 'Enter the ZIP / postal code',
      country: 'Choose a country',
    });
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    // Send the trimmed values, but keep line2 as typed-empty so an edit can clear it.
    const body = { ...check.data, line2: check.data.line2 ?? '' };
    setSaving(true);
    setErrors({});
    try {
      await api(initial ? `/me/addresses/${encodeURIComponent(initial._id)}` : '/me/addresses', { method: initial ? 'PUT' : 'POST', body });
      onDone();
    } catch (err) {
      console.error('Saving address failed', err);
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-2">
      <Input name="label" label="Label" placeholder="Home, Office…" defaultValue={initial?.label} required error={errors.label} />
      <Input name="fullName" label="Receiver name" defaultValue={initial?.fullName} autoComplete="name" required error={errors.fullName} />
      <Input name="phone" label="Receiver phone" type="tel" defaultValue={initial?.phone} autoComplete="tel" required error={errors.phone} />
      {settings.data ? (
        <Select name="country" label="Country" options={options} defaultValue={initial?.country ?? fallbackCountry} error={errors.country} hint="Only countries we currently ship to are listed" />
      ) : (
        <Input name="country" label="Country" disabled placeholder={settings.error ? 'Could not load countries — refresh' : 'Loading countries…'} error={errors.country} />
      )}
      <Input name="line1" label="Address line 1" defaultValue={initial?.line1} autoComplete="address-line1" required className="sm:col-span-2" error={errors.line1} />
      <Input name="line2" label="Address line 2" defaultValue={initial?.line2} autoComplete="address-line2" className="sm:col-span-2" error={errors.line2} />
      <Input name="city" label="City" defaultValue={initial?.city} autoComplete="address-level2" required error={errors.city} />
      <Input name="state" label="State / province" defaultValue={initial?.state} autoComplete="address-level1" required error={errors.state} />
      <Input name="postalCode" label="ZIP / postal code" defaultValue={initial?.postalCode} autoComplete="postal-code" required error={errors.postalCode} />
      <div className="flex items-end sm:pb-3">
        <Checkbox name="isDefault" defaultChecked={initial?.isDefault} label="Default address" />
      </div>
      {error && (
        <div className="sm:col-span-2">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" loading={saving}>
          {initial ? 'Save address' : 'Add address'}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setMsg(null);
    const check = validateForm(
      changePasswordSchema,
      { currentPassword: String(fd.get('currentPassword') ?? ''), newPassword: String(fd.get('newPassword') ?? '') },
      { currentPassword: 'Enter your current password', newPassword: 'At least 8 characters with a letter and a number' },
    );
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await api('/auth/password/change', { body: check.data });
      form.reset();
      setMsg({ tone: 'success', text: 'Password changed. Other devices were logged out.' });
    } catch (err) {
      console.error('Password change failed', err);
      setErrors(fieldErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <Input name="currentPassword" label="Current password" type="password" autoComplete="current-password" required error={errors.currentPassword} />
      <Input name="newPassword" label="New password" type="password" autoComplete="new-password" required hint="At least 8 characters with a letter and a number" error={errors.newPassword} />
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Button type="submit" variant="secondary" loading={saving}>
        Change password
      </Button>
    </form>
  );
}

function KycForm({ status, onDone }: { status: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const files = fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length === 0) return setError('Please choose a file');
    const wrongType = files.find((f) => !(f.type.startsWith('image/') || f.type === 'application/pdf'));
    if (wrongType) return setError(`"${wrongType.name}" is not a JPG, PNG or PDF file.`);
    const upload = new FormData();
    for (const f of files) upload.append('files', f);
    setBusy(true);
    setError(null);
    try {
      await api('/me/kyc', { body: upload });
      onDone();
    } catch (err) {
      console.error('KYC upload failed', err);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <p className="text-sm text-ink-soft">
        Status: <StatusBadge status={status === 'none' ? 'new' : status} />
      </p>
      <p className="text-sm text-ink-mute">Some shipments (high value, commercial) need ID. Upload passport or government ID (JPG, PNG or PDF).</p>
      <label className="block text-sm">
        <span className="sr-only">ID document files</span>
        <input type="file" name="files" accept="image/*,application/pdf" multiple className="block w-full text-sm" />
      </label>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" variant="secondary" loading={busy}>
        Upload ID
      </Button>
    </form>
  );
}

/** Latest record per purpose (records are append-only). */
function latest(consents: ConsentRecord[] | undefined, purpose: ConsentRecord['purpose']) {
  return (consents ?? []).filter((c) => c.purpose === purpose).sort((a, b) => (a.at < b.at ? 1 : -1))[0];
}

function ConsentPanel({ profile, onChanged }: { profile: Profile; onChanged: (p: Profile) => void }) {
  const terms = latest(profile.consents, 'terms');
  const privacy = latest(profile.consents, 'privacy');
  const mEmail = latest(profile.consents, 'marketing_email');
  const mWa = latest(profile.consents, 'marketing_whatsapp');
  const marketingOn = profile.marketingOptIn ?? Boolean(mEmail?.granted || mWa?.granted);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function toggle(next: boolean) {
    setBusy(true);
    setMsg(null);
    try {
      const saved = await api<Partial<Profile>>('/me/consents/marketing', { method: 'PUT', body: { marketingOptIn: next } });
      onChanged({ ...profile, ...saved, marketingOptIn: saved?.marketingOptIn ?? next });
      setMsg({ tone: 'success', text: next ? 'You will receive offers on WhatsApp and email.' : 'You will no longer receive offers. Shipment updates still reach you.' });
    } catch (err) {
      console.error('Updating marketing consent failed', err);
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const row = (label: string, rec: ConsentRecord | undefined) => (
    <div className="flex flex-wrap justify-between gap-x-3 py-2">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-medium text-navy">
        {rec?.granted ? `Accepted${rec.version ? ` (v${rec.version})` : ''} · ${formatDate(rec.at)}` : rec ? 'Withdrawn' : 'Accepted at signup'}
      </dd>
    </div>
  );

  return (
    <div className="space-y-3 text-sm">
      <dl className="divide-y divide-line">
        {row('Terms & Conditions', terms)}
        {row('Privacy Policy', privacy)}
      </dl>
      <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-ink">
        <input type="checkbox" checked={marketingOn} disabled={busy} onChange={(e) => toggle(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 rounded border-line text-teal" />
        <span>
          Send me offers and festival deals on WhatsApp and email
          <span className="block text-ink-mute">Optional. Order and shipment updates are always sent.</span>
        </span>
      </label>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <p className="text-ink-mute">
        Read our <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-teal underline">Privacy Policy</a>. To ask for a copy or deletion of your data, contact support.
      </p>
    </div>
  );
}

export default function ProfilePage() {
  const profile = useApi<Profile>('/me/profile');
  const addresses = useApi<Address[]>('/me/addresses');
  const [editing, setEditing] = useState<Address | 'new' | null>(null);

  async function removeAddress(id: string) {
    if (!window.confirm('Delete this address?')) return;
    try {
      await api(`/me/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
      addresses.reload();
    } catch (err) {
      console.error('Deleting address failed', err);
      window.alert(errorMessage(err));
    }
  }

  if (profile.loading && !profile.data) return <Loading />;
  if (profile.error || !profile.data) return <LoadError message={profile.error ?? 'Could not load profile'} onRetry={profile.reload} />;

  return (
    <>
      <PageHeader title="Profile & addresses" subtitle={`Suite ID ${profile.data.suiteId}`} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold text-navy">Personal details</h2>
          <ProfileForm profile={profile.data} onSaved={(p) => profile.setData(p)} />
        </Card>
        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 font-semibold text-navy">Password</h2>
            <PasswordForm />
          </Card>
          <Card>
            <h2 className="mb-4 font-semibold text-navy">Privacy &amp; consent</h2>
            <ConsentPanel profile={profile.data} onChanged={(p) => profile.setData(p)} />
          </Card>
          <Card>
            <h2 className="mb-4 font-semibold text-navy">ID verification (KYC)</h2>
            <KycForm status={profile.data.kycStatus} onDone={profile.reload} />
          </Card>
        </div>
      </div>

      <section id="addresses" className="mt-8 scroll-mt-20">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy">Delivery addresses</h2>
          {editing === null && <Button onClick={() => setEditing('new')}>+ Add address</Button>}
        </div>
        {editing !== null && (
          <Card className="mb-4">
            <AddressForm
              initial={editing === 'new' ? undefined : editing}
              onDone={() => {
                setEditing(null);
                addresses.reload();
              }}
            />
          </Card>
        )}
        {addresses.error && <LoadError message={addresses.error} onRetry={addresses.reload} />}
        {addresses.data && addresses.data.length === 0 && editing === null &&<Alert tone="info">Add the address abroad where we should deliver your parcels.</Alert>}
        <ul className="grid gap-3 md:grid-cols-2">
          {addresses.data?.map((a) => (
            <li key={a._id} className="rounded-2xl border border-line bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-navy">
                  {a.label} {a.isDefault && <span className="ml-1 rounded-full bg-teal-50 px-2 py-0.5 text-sm text-teal">Default</span>}
                </p>
                <div className="flex gap-1 text-sm">
                  <button type="button" className="inline-flex min-h-[44px] items-center px-2 text-teal" onClick={() => setEditing(a)}>
                    Edit
                  </button>
                  <button type="button" className="inline-flex min-h-[44px] items-center px-2 text-red-700" onClick={() => removeAddress(a._id)}>
                    Delete
                  </button>
                </div>
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                {a.fullName} · {a.phone}
                <br />
                {a.line1} {a.line2}
                <br />
                {a.city}, {a.state} {a.postalCode}, {a.country}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
