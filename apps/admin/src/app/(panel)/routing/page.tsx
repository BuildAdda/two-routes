'use client';

import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, Checkbox, Input, Loading, PageHeader } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useApi } from '@/lib/useApi';
import { useBusy } from '@/lib/useBusy';
import { FIX_FIELDS_MSG, splitList, validateWith } from '@/lib/validate';
import { retentionSettingsSchema, routingSettingsSchema } from '@tworoutes/shared';

interface Settings {
  routing: {
    ownerEmails: string[];
    contactForwardTo: string[];
    supportForwardTo: string[];
    alertOnNewLead: boolean;
    alertOnNewTicket: boolean;
    alertOnPayment: boolean;
  };
  retention: { activeDays: number; noticeDays: number; downloadDays: number };
}

const emails = (v: FormDataEntryValue | null) => splitList(v);

export default function RoutingPage() {
  const { can } = useStaff();
  const { data, loading, error, reload } = useApi<Settings>(can('routing') ? '/admin/settings/routing' : null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const routingBusy = useBusy();
  const retentionBusy = useBusy();
  if (!can('routing')) return <Denied />;
  if (loading && !data) return <Loading />;
  if (error || !data)
    return (
      <div className="space-y-3">
        <Alert tone="error">{error ?? 'Could not load settings'}</Alert>
        <Button variant="secondary" onClick={reload}>
          Try again
        </Button>
      </div>
    );
  const routing = data.routing ?? { ownerEmails: [], contactForwardTo: [], supportForwardTo: [], alertOnNewLead: false, alertOnNewTicket: false, alertOnPayment: false };
  const retention = data.retention ?? { activeDays: 0, noticeDays: 0, downloadDays: 0 };
  const join = (list: string[] | undefined) => (Array.isArray(list) ? list.join(', ') : '');
  const days = (v: FormDataEntryValue | null) => {
    const t = String(v ?? '').trim();
    return t === '' ? Number.NaN : Number(t);
  };
  const fail = (found: Record<string, string>) => {
    setErrors(found);
    setMsg({ tone: 'error', text: FIX_FIELDS_MSG });
  };

  async function saveRouting(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (routingBusy.busy) return;
    const fd = new FormData(e.currentTarget);
    const body = {
      ownerEmails: emails(fd.get('ownerEmails')),
      contactForwardTo: emails(fd.get('contactForwardTo')),
      supportForwardTo: emails(fd.get('supportForwardTo')),
      alertOnNewLead: fd.get('alertOnNewLead') === 'on',
      alertOnNewTicket: fd.get('alertOnNewTicket') === 'on',
      alertOnPayment: fd.get('alertOnPayment') === 'on',
    };
    const found = validateWith(routingSettingsSchema, body);
    if (found) {
      // Errors come back per address (ownerEmails.1); show them on the box itself.
      const byBox: Record<string, string> = {};
      for (const [k, v] of Object.entries(found)) {
        const box = k.split('.')[0] ?? k;
        if (!byBox[box]) byBox[box] = k.includes('.') ? 'One of these is not a valid email address' : v === 'Please add at least 1 item' ? 'Please add at least one email address' : v;
      }
      return fail(byBox);
    }
    setErrors({});
    try {
      await routingBusy.run(() => api('/admin/settings/routing', { method: 'PUT', body }));
      setMsg({ tone: 'success', text: 'Email routing saved' });
      reload();
    } catch (err) {
      console.error('[admin] save routing failed', err);
      setMsg({ tone: 'error', text: errorMessage(err) });
    }
  }

  async function saveRetention(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (retentionBusy.busy) return;
    const fd = new FormData(e.currentTarget);
    const body = { activeDays: days(fd.get('activeDays')), noticeDays: days(fd.get('noticeDays')), downloadDays: days(fd.get('downloadDays')) };
    const found = validateWith(retentionSettingsSchema, body);
    if (found) return fail(found);
    setErrors({});
    try {
      await retentionBusy.run(() => api('/admin/settings/retention', { method: 'PUT', body }));
      setMsg({ tone: 'success', text: 'Retention rules saved. They apply from the next daily run.' });
      reload();
    } catch (err) {
      console.error('[admin] save retention failed', err);
      setMsg({ tone: 'error', text: errorMessage(err) });
    }
  }

  return (
    <>
      <PageHeader title="Email routing & alerts" subtitle="Where contactus@ and support@ messages go, alert rules and data retention." />
      {msg && (
        <div className="mb-4">
          <Alert tone={msg.tone}>{msg.text}</Alert>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <form onSubmit={saveRouting} className="space-y-4" noValidate>
            <Input name="contactForwardTo" label="Contact form (contactus@) goes to" defaultValue={join(routing.contactForwardTo)} error={errors.contactForwardTo} hint="Owner's personal email. Separate several with commas." />
            <Input name="supportForwardTo" label="Support form & tickets (support@) go to" defaultValue={join(routing.supportForwardTo)} error={errors.supportForwardTo} />
            <Input name="ownerEmails" label="Owner alert emails" defaultValue={join(routing.ownerEmails)} error={errors.ownerEmails} />
            <div className="space-y-2">
              <Checkbox name="alertOnNewLead" defaultChecked={routing.alertOnNewLead} label="Live alert in admin for new leads" />
              <Checkbox name="alertOnNewTicket" defaultChecked={routing.alertOnNewTicket} label="Email + live alert for new tickets" />
              <Checkbox name="alertOnPayment" defaultChecked={routing.alertOnPayment} label="Live alert for payments" />
            </div>
            <p className="text-sm text-ink-mute">Mailbox forwarding itself (Zoho / Google) is set up in the mail provider; see the setup guide.</p>
            <Button type="submit" loading={routingBusy.busy}>
              Save routing
            </Button>
          </form>
        </Card>
        <Card>
          <h2 className="font-semibold text-navy">Data retention</h2>
          <p className="mb-4 mt-1 text-sm text-ink-mute">Closed orders, tickets and chats stay visible, then reminders, then a final download window, then they move to the compressed archive.</p>
          <form onSubmit={saveRetention} className="grid gap-3 sm:grid-cols-3" noValidate>
            <Input name="activeDays" label="Visible (days)" type="number" min={7} max={3650} defaultValue={retention.activeDays} error={errors.activeDays} />
            <Input name="noticeDays" label="Reminders (days)" type="number" min={1} max={365} defaultValue={retention.noticeDays} error={errors.noticeDays} />
            <Input name="downloadDays" label="Final window (days)" type="number" min={1} max={60} defaultValue={retention.downloadDays} error={errors.downloadDays} />
            <div className="sm:col-span-3">
              <Button type="submit" variant="secondary" loading={retentionBusy.busy}>
                Save retention
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
