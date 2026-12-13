'use client';

import { prohibitedSchema } from '@tworoutes/shared';
import { PageHeader, StatusBadge } from '@tworoutes/ui';
import { CrudManager } from '@/components/CrudManager';
import { Denied } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';

export default function ProhibitedPage() {
  const { can } = useStaff();
  if (!can('prohibited')) return <Denied />;
  return (
    <>
      <PageHeader title="Prohibited items list" subtitle="Used by the website list, the calculator and the customs form (block or warn)." />
      <CrudManager
        endpoint="/admin/prohibited"
        entity="item"
        schema={prohibitedSchema}
        defaults={{ level: 'block', countries: ['*'] }}
        columns={[
          { key: 'name', label: 'Item', render: (r) => <span className="font-medium text-navy">{String(r.name)}</span> },
          { key: 'kw', label: 'Keywords', render: (r) => <span className="text-sm">{(r.keywords as string[] | undefined)?.join(', ')}</span> },
          { key: 'c', label: 'Countries', render: (r) => (r.countries as string[] | undefined)?.join(', ') },
          { key: 'level', label: 'Rule', render: (r) => <StatusBadge status={r.level === 'block' ? 'blocked' : 'pending'} /> },
        ]}
        fields={[
          { name: 'name', label: 'Item name', type: 'text', required: true, full: true },
          { name: 'keywords', label: 'Keywords to detect', type: 'tags', hint: 'Comma separated, e.g. power bank, lithium cell' },
          { name: 'countries', label: 'Countries', type: 'tags', hint: '* for all, or codes like US, GB, AU' },
          { name: 'level', label: 'Rule', type: 'select', options: [{ value: 'block', label: 'Block (cannot ship)' }, { value: 'warn', label: 'Warn (extra checks)' }] },
          { name: 'note', label: 'Note', type: 'textarea', rows: 2 },
        ]}
      />
    </>
  );
}
