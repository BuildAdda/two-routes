'use client';

import { Alert, DataTable, Loading, PageHeader, cn, formatDate } from '@tworoutes/ui';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';

interface RecordRow {
  kind: 'shipment' | 'ticket' | 'chat';
  id: string;
  label: string;
  closedAt: string;
  stage: string;
  removeAt: string;
}

const DAY = 86_400_000;

export default function RecordsPage() {
  const { data, error, loading, reload } = useApi<{ rules?: { activeDays: number; noticeDays: number; downloadDays: number }; items?: RecordRow[] }>('/me/records');
  const rules = data?.rules;

  return (
    <>
      <PageHeader title="Records & downloads" subtitle="Old orders, invoices and chats, with the date they will be removed from your account." />
      {rules && (
        <div className="mb-4">
          <Alert tone="info">
            Closed records stay for <b>{rules.activeDays} days</b>. Then we send reminders for {rules.noticeDays} days and give a final{' '}
            <b>{rules.downloadDays}-day</b> window to download before they are removed. Tax invoices stay available on request.
          </Alert>
        </div>
      )}
      {loading && !data && <Loading />}
      {error && <LoadError message={error} onRetry={reload} />}
      {data && (
        <DataTable
          rows={(data.items ?? []).map((r) => ({ ...r, _id: `${r.kind}-${r.id}` }))}
          empty="No closed records yet"
          columns={[
            { key: 'label', label: 'Record', render: (r) => <span className="font-medium text-navy">{r.label}</span> },
            { key: 'closed', label: 'Closed', render: (r) => formatDate(r.closedAt) },
            {
              key: 'remove',
              label: 'Removal date',
              render: (r) => {
                const removeMs = new Date(r.removeAt).getTime();
                if (Number.isNaN(removeMs)) return '-';
                const daysLeft = Math.ceil((removeMs - Date.now()) / DAY);
                return <span className={cn(daysLeft <= 7 ? 'font-semibold text-red-600' : daysLeft <= 30 ? 'text-orange-700' : 'text-ink')}>{formatDate(r.removeAt)} ({Math.max(daysLeft, 0)} days)</span>;
              },
            },
            {
              key: 'dl',
              label: '',
              render: (r) => (
                <a href={`/api/me/records/${encodeURIComponent(r.kind)}/${encodeURIComponent(r.id)}/download`} download className="text-sm font-semibold text-teal">
                  Download
                </a>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
