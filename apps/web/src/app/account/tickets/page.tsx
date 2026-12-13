'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { TICKET_CATEGORIES, ticketCreateSchema, type Paginated } from '@tworoutes/shared';
import { Alert, Button, Card, DataTable, Input, Loading, PageHeader, Pagination, Select, StatusBadge, Textarea, relativeTime } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { validateForm, type FieldErrors } from '@/lib/validation';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Ticket } from '@/lib/types';

const MAX_FILES = 5;

export default function TicketsPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const { data, error, loading, reload } = useApi<Paginated<Ticket>>(`/me/tickets?page=${page}`);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setFormError(null);
    const files = fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
    const check = validateForm(
      ticketCreateSchema,
      {
        subject: String(fd.get('subject') ?? ''),
        category: String(fd.get('category') ?? 'other'),
        shipmentCode: String(fd.get('shipmentCode') ?? '').trim() || undefined,
        message: String(fd.get('message') ?? ''),
        attachments: [],
      },
      { subject: 'Enter a subject (at least 3 characters)', message: 'Describe the issue (at least 5 characters)', category: 'Choose what this is about' },
    );
    const local: FieldErrors = check.ok ? {} : { ...check.errors };
    if (files.length > MAX_FILES) local.files = `You can attach up to ${MAX_FILES} files`;
    if (!check.ok || Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      let attachments: string[] = [];
      if (files.length > 0) {
        const upload = new FormData();
        for (const f of files) upload.append('files', f);
        attachments = (await api<{ urls?: string[] }>('/me/uploads', { body: upload }))?.urls ?? [];
      }
      const ticket = await api<Ticket>('/me/tickets', { body: { ...check.data, attachments } });
      router.push(ticket?._id ? `/account/tickets/${encodeURIComponent(ticket._id)}` : '/account/tickets');
    } catch (err) {
      console.error('Creating support ticket failed', err);
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Support tickets"
        subtitle="Raise a ticket for anything about parcels, shipments or payments."
        actions={<Button onClick={() => setShowForm((s) => !s)}>{showForm ? 'Close' : 'New ticket'}</Button>}
      />
      {showForm && (
        <Card className="mb-6 max-w-2xl">
          <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
            <Input name="subject" label="Subject" required className="sm:col-span-2" error={errors.subject} />
            <Select name="category" label="About" options={TICKET_CATEGORIES.map((c) => ({ value: c, label: c.charAt(0).toUpperCase() + c.slice(1) }))} error={errors.category} />
            <Input name="shipmentCode" label="Shipment code (optional)" placeholder="TRS-100045" error={errors.shipmentCode} />
            <Textarea name="message" label="Describe the issue" rows={5} required className="sm:col-span-2" error={errors.message} />
            <label className="text-sm sm:col-span-2">
              <span className="mb-1.5 block font-medium">Photos / files (optional, up to 5)</span>
              <input
                type="file"
                name="files"
                multiple
                accept="image/*,application/pdf"
                aria-invalid={Boolean(errors.files) || undefined}
                aria-describedby={errors.files ? 'files-error' : undefined}
                className="block w-full text-sm"
              />
              {errors.files && (
                <span id="files-error" role="alert" className="mt-1 block text-sm text-red-700">
                  {errors.files}
                </span>
              )}
            </label>
            {formError && (
              <div className="sm:col-span-2">
                <Alert tone="error">{formError}</Alert>
              </div>
            )}
            <div className="sm:col-span-2">
              <Button type="submit" loading={saving}>
                Submit ticket
              </Button>
            </div>
          </form>
        </Card>
      )}
      {loading && !data && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <>
          <DataTable
            rows={data.items ?? []}
            empty="No tickets yet"
            onRowClick={(t) => router.push(`/account/tickets/${encodeURIComponent(t._id)}`)}
            columns={[
              { key: 'code', label: 'Ticket', render: (t) => <span className="font-medium text-navy">{t.code}</span> },
              { key: 'subject', label: 'Subject', render: (t) => t.subject },
              { key: 'cat', label: 'About', render: (t) => <span className="capitalize">{t.category}</span> },
              { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.status} /> },
              { key: 'last', label: 'Updated', render: (t) => relativeTime(t.lastMessageAt) },
            ]}
          />
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}
    </>
  );
}
