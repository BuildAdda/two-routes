'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, Loading, PageHeader, StatusBadge, Textarea, cn, formatDate } from '@tworoutes/ui';
import { ticketReplySchema } from '@tworoutes/shared';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { isObjectId, validateForm } from '@/lib/validation';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';
import type { Ticket } from '@/lib/types';

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const validId = isObjectId(id);
  const { data: t, error, loading, reload, setData } = useApi<Ticket>(validId ? `/me/tickets/${id}` : null);
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | undefined>();

  async function reply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setReplyError(null);
    const check = validateForm(ticketReplySchema, { message: String(new FormData(form).get('message') ?? '') }, { message: 'Write a reply first' });
    if (!check.ok) {
      setMessageError(check.errors.message);
      return;
    }
    setMessageError(undefined);
    setSending(true);
    try {
      setData(await api<Ticket>(`/me/tickets/${id}/reply`, { body: { message: check.data.message } }));
      form.reset();
    } catch (err) {
      console.error('Sending ticket reply failed', { ticket: id, err });
      setMessageError(fieldErrors(err).message);
      setReplyError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  if (!validId) return <Alert tone="error">Ticket not found. Please open it from your tickets list.</Alert>;
  if (loading && !t) return <Loading />;
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!t) return <Alert tone="error">Ticket not found</Alert>;

  return (
    <>
      <PageHeader title={t.subject} subtitle={`${t.code} · opened ${formatDate(t.createdAt)}${t.shipmentCode ? ` · ${t.shipmentCode}` : ''}`} actions={<StatusBadge status={t.status} />} />
      <div className="max-w-3xl space-y-3">
        {(t.messages ?? []).map((m) => (
          <div key={m._id} className={cn('rounded-2xl border p-4', m.from === 'customer' ? 'ml-6 border-navy-100 bg-navy-50' : 'mr-6 border-line bg-white')}>
            <p className="text-sm font-semibold text-ink-mute">
              {m.from === 'customer' ? 'You' : (m.authorName ?? 'TwoRoutes support')} · {formatDate(m.at, true)}
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-ink">{m.body}</p>
            {m.attachments && m.attachments.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {m.attachments.map((a, i) => (
                  <li key={a}>
                    <a href={a} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-teal underline">
                      Attachment {i + 1}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {t.status === 'closed' ? (
          <Alert tone="info">
            This ticket is closed. <Link href="/account/tickets" className="font-semibold underline">Open a new ticket</Link> if you need more help.
          </Alert>
        ) : (
          <Card>
            <form onSubmit={reply} noValidate className="space-y-3">
              <Textarea name="message" label="Your reply" rows={4} required error={messageError} />
              {replyError && <Alert tone="error">{replyError}</Alert>}
              <Button type="submit" loading={sending}>
                Send reply
              </Button>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
