'use client';

import { useState } from 'react';
import { Card, EmptyState, Loading, PageHeader, StatusBadge, cn, formatDate, relativeTime } from '@tworoutes/ui';
import { LoadError } from '@/components/LoadError';
import { useApi } from '@/lib/useApi';

interface Session {
  _id: string;
  channel: 'web' | 'whatsapp';
  mode: string;
  lastMessageAt: string;
  lastMessagePreview?: string;
}
interface Message {
  _id: string;
  from: 'visitor' | 'bot' | 'agent' | 'system';
  text: string;
  createdAt: string;
}

const WHO: Record<Message['from'], string> = { visitor: 'You', bot: 'AI assistant', agent: 'Support team', system: '' };

export default function MessagesPage() {
  const sessions = useApi<Session[]>('/me/messages');
  const [openId, setOpenId] = useState<string | null>(null);
  const thread = useApi<{ messages?: Message[] }>(openId ? `/me/messages/${encodeURIComponent(openId)}` : null);
  const sessionList = sessions.data ?? [];
  const messages = thread.data?.messages ?? [];

  return (
    <>
      <PageHeader title="Messages" subtitle="Your chats with the AI assistant, our support team and WhatsApp. Use the chat button to continue." />
      {sessions.loading && !sessions.data && <Loading />}
      {sessions.error && <LoadError message={sessions.error} onRetry={sessions.reload} />}
      {sessions.data && sessionList.length === 0 && <EmptyState title="No conversations yet" text="Tap the chat button at the bottom-right to talk to us 24×7." />}
      {sessionList.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <ul className="space-y-2">
            {sessionList.map((s) => (
              <li key={s._id}>
                <button
                  type="button"
                  aria-current={openId === s._id ? 'true' : undefined}
                  onClick={() => setOpenId(s._id)}
                  className={cn('w-full rounded-xl border bg-white p-3 text-left', openId === s._id ? 'border-teal' : 'border-line')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-navy">{s.channel === 'whatsapp' ? 'WhatsApp' : 'Website chat'}</span>
                    <StatusBadge status={s.mode} />
                  </div>
                  <p className="mt-1 truncate text-sm text-ink-soft">{s.lastMessagePreview}</p>
                  <p className="text-sm text-ink-mute">{relativeTime(s.lastMessageAt)}</p>
                </button>
              </li>
            ))}
          </ul>
          <Card className="min-h-[300px]">
            {!openId && <p className="text-sm text-ink-mute">Select a conversation.</p>}
            {thread.loading && <Loading />}
            {thread.error && <LoadError message={thread.error} onRetry={thread.reload} />}
            {thread.data && !thread.loading && !thread.error && (
              <ol className="space-y-3">
                {messages.map((m) =>
                  m.from === 'system' ? (
                    <li key={m._id} className="text-center text-sm text-ink-mute">
                      {m.text}
                    </li>
                  ) : (
                    <li key={m._id} className={cn('flex', m.from === 'visitor' ? 'justify-end' : 'justify-start')}>
                      <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-sm', m.from === 'visitor' ? 'bg-navy text-white' : 'bg-surface text-ink')}>
                        <span className="block text-legal opacity-80">
                          {WHO[m.from]} · {formatDate(m.createdAt, true)}
                        </span>
                        <span className="whitespace-pre-line">{m.text}</span>
                      </div>
                    </li>
                  ),
                )}
              </ol>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
