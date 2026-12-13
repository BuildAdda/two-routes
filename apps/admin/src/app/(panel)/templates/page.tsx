'use client';

import { templateSchema } from '@tworoutes/shared';
import { PageHeader, StatusBadge } from '@tworoutes/ui';
import { CrudManager } from '@/components/CrudManager';
import { Denied } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';

export default function TemplatesPage() {
  const { can } = useStaff();
  if (!can('templates')) return <Denied />;
  return (
    <>
      <PageHeader
        title="Email & WhatsApp templates"
        subtitle="Wording of every automatic message. Use {{name}}, {{code}}, {{status}} etc. WhatsApp alerts must match templates approved by Meta."
      />
      <CrudManager
        endpoint="/admin/templates"
        entity="template"
        schema={templateSchema}
        defaults={{ channel: 'email', active: true }}
        columns={[
          { key: 'key', label: 'Key', render: (r) => <span className="font-mono text-sm">{String(r.key)}</span> },
          { key: 'ch', label: 'Channel', render: (r) => <span className="capitalize">{String(r.channel)}</span> },
          { key: 'subj', label: 'Subject', render: (r) => String(r.subject ?? '-') },
          { key: 'act', label: 'Status', render: (r) => <StatusBadge status={r.active ? 'active' : 'closed'} /> },
        ]}
        fields={[
          { name: 'key', label: 'Key', type: 'text', required: true, hint: 'Lower-case letters, numbers, dots and underscores, e.g. shipment.update, otp, records.notice' },
          { name: 'channel', label: 'Channel', type: 'select', options: [{ value: 'email', label: 'Email' }, { value: 'whatsapp', label: 'WhatsApp' }] },
          { name: 'subject', label: 'Email subject', type: 'text', full: true },
          { name: 'body', label: 'Message', type: 'textarea', rows: 10, required: true },
          { name: 'active', label: 'Active', type: 'checkbox' },
        ]}
      />
    </>
  );
}
