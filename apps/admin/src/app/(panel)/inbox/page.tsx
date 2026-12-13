'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import { TICKET_STATUS } from '@tworoutes/shared';
import {
  Alert,
  Button,
  DataTable,
  Loading,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
  cn,
  formatDate,
  relativeTime,
} from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { Denied, Drawer, ListState, Toolbar, useList } from '@/components/kit';
import { useStaff } from '@/components/AdminShell';
import { useApi } from '@/lib/useApi';
import { useBusy } from '@/lib/useBusy';
import { useConfirm, useToast } from '@/components/feedback';

const TICKET_FILTERS: [string, string][] = [
  ['', 'Open & pending'],
  ...TICKET_STATUS.map((s): [string, string] => [s, s.charAt(0).toUpperCase() + s.slice(1)]),
];
const TICKET_OPTIONS = TICKET_STATUS.map((s) => ({ value: s, label: s }));
const CHAT_FILTERS = [
  ['', 'Open'],
  ['agent', 'Needs agent'],
  ['bot', 'With AI'],
  ['closed', 'Closed'],
] as const;

interface ChatRow {
  _id: string;
  channel: 'web' | 'whatsapp';
  mode: 'bot' | 'agent' | 'closed';
  name?: string;
  email?: string;
  waPhone?: string;
  user?: { name: string; suiteId: string } | null;
  unreadForAgent: number;
  lastMessageAt: string;
  lastMessagePreview?: string;
}
interface ChatMsg {
  id?: string;
  _id?: string;
  from: 'visitor' | 'bot' | 'agent' | 'system';
  text: string;
  createdAt: string;
  meta?: { agentName?: string };
}
type Ack<T = unknown> = { ok: boolean; error?: string; data?: T };

interface TicketRow {
  _id: string;
  code: string;
  subject: string;
  category: string;
  status: string;
  lastMessageAt: string;
  user?: { name: string; suiteId: string; email?: string };
  messages?: {
    _id: string;
    from: string;
    authorName?: string;
    body: string;
    attachments?: string[];
    at: string;
  }[];
}

function who(c: ChatRow) {
  return c.user ? `${c.user.name} (${c.user.suiteId})` : (c.name ?? c.waPhone ?? 'Website visitor');
}

/** Live chat inbox: AI, website support and WhatsApp in one place. Staff can take over from the AI. */
function Chats() {
  const [sessions, setSessions] = useState<ChatRow[]>([]);
  const [filter, setFilter] = useState<'' | 'agent' | 'bot' | 'closed'>('');
  const [active, setActive] = useState<ChatRow | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const activeRef = useRef<string | null>(null);
  const listEnd = useRef<HTMLDivElement>(null);
  const confirm = useConfirm();

  const loadSessions = useCallback(async () => {
    try {
      const res = await api<{ items: ChatRow[] }>(
        `/admin/inbox/chats?limit=50${filter ? `&status=${filter}` : ''}`,
      );
      setSessions(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      console.error('[admin] load chats failed', { filter }, err);
      setError(errorMessage(err));
    }
  }, [filter]);
  // The socket lives for the whole page; it reads the current loader through a ref so changing the
  // filter no longer tears the connection down (which used to drop the open conversation's live messages).
  const loadRef = useRef(loadSessions);
  loadRef.current = loadSessions;

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_SOCKET_URL || '';
    const socket = io(`${base}/agents`, {
      path: '/api/socket.io',
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;
    socket.on('connect_error', () => setError('Live connection lost. Retrying…'));
    socket.on('connect', () => setError(null));
    socket.on('inbox:update', () => void loadRef.current());
    socket.on('chat:message', (msg: ChatMsg & { session?: string }) => {
      if (msg.session && msg.session !== activeRef.current) return;
      const key = msg.id ?? msg._id;
      setMessages((prev) => (key && prev.some((m) => (m.id ?? m._id) === key) ? prev : [...prev, msg]));
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  // Braces matter: newer Chrome returns a Promise from smooth scrollIntoView, and React treats
  // anything an effect returns as its cleanup function (a Promise there crashed the whole inbox).
  useEffect(() => {
    listEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function open(chat: ChatRow) {
    setActive(chat);
    activeRef.current = chat._id;
    setMessages([]);
    const socket = socketRef.current;
    if (!socket?.connected) {
      setError('Live connection is not ready yet. Please try again in a moment.');
      return;
    }
    socket.emit('agent:open', { sessionId: chat._id }, (res: Ack<{ messages: ChatMsg[] }>) => {
      // Ignore a late reply for a chat the agent has already left.
      if (activeRef.current !== chat._id) return;
      if (res?.ok && res.data) setMessages(Array.isArray(res.data.messages) ? res.data.messages : []);
      else setError(res?.error ?? 'Could not open chat');
    });
  }

  function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!active || !body) return;
    if (body.length > 2000) {
      setError('Please keep the reply under 2000 characters.');
      return;
    }
    const socket = socketRef.current;
    if (!socket?.connected) {
      // Keep the typed text: it used to be cleared even though nothing was sent.
      setError('Not connected, so the reply was not sent. Please try again in a moment.');
      return;
    }
    const sessionId = active._id;
    socket.emit('agent:send', { sessionId, text: body }, (res: Ack) => {
      if (!res?.ok) {
        setError(res?.error ?? 'Not sent');
        setText((t) => t || body);
      }
    });
    setText('');
    setError(null);
    setActive((a) => (a && a._id === sessionId ? { ...a, mode: 'agent' } : a));
  }

  async function setMode(mode: 'bot' | 'agent' | 'closed') {
    if (!active) return;
    if (
      mode === 'closed' &&
      !(await confirm({
        title: 'Close this chat?',
        message: 'The customer will need to start a new chat to reach you.',
        confirmLabel: 'Close chat',
      }))
    )
      return;
    const socket = socketRef.current;
    if (!socket?.connected) {
      setError('Live connection is not ready. Please try again in a moment.');
      return;
    }
    const sessionId = active._id;
    socket.emit('agent:mode', { sessionId, mode }, (res: Ack) => {
      if (res?.ok) setActive((a) => (a && a._id === sessionId ? { ...a, mode } : a));
      else setError(res?.error ?? 'Failed');
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {CHAT_FILTERS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filter === v}
              onClick={() => setFilter(v)}
              className={cn(
                'h-9 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition-colors',
                filter === v
                  ? 'border-navy bg-navy text-white'
                  : 'border-line bg-white text-ink-soft hover:border-navy hover:text-navy',
              )}
            >
              {l}
            </button>
          ))}
        </div>
        {error && (
          <div className="mb-2">
            <Alert tone="warning">{error}</Alert>
          </div>
        )}
        <ul className="max-h-[70dvh] space-y-2 overflow-y-auto">
          {sessions.map((c) => (
            <li key={c._id}>
              <button
                type="button"
                onClick={() => open(c)}
                className={cn(
                  'w-full rounded-xl border bg-white p-3 text-left',
                  active?._id === c._id ? 'border-teal' : 'border-line',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-navy">{who(c)}</span>
                  {(c.unreadForAgent ?? 0) > 0 && (
                    <span className="rounded-full bg-orange px-2 text-sm font-bold text-navy-900">
                      {c.unreadForAgent}
                    </span>
                  )}
                </div>
                <p className="truncate text-sm text-ink-soft">{c.lastMessagePreview}</p>
                <p className="mt-1 flex items-center gap-2 text-sm text-ink-mute">
                  <span className="capitalize">{c.channel === 'whatsapp' ? 'WhatsApp' : 'Website'}</span> ·{' '}
                  <StatusBadge status={c.mode} /> · {relativeTime(c.lastMessageAt)}
                </p>
              </button>
            </li>
          ))}
          {sessions.length === 0 && <li className="text-sm text-ink-mute">No conversations.</li>}
        </ul>
      </div>

      <div className="flex min-h-[60dvh] flex-col rounded-2xl border border-line bg-white">
        {!active ? (
          <p className="m-auto text-sm text-ink-mute">Select a conversation</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
              <div>
                <p className="font-semibold text-navy">{who(active)}</p>
                <p className="text-sm text-ink-mute">
                  {active.channel === 'whatsapp'
                    ? `WhatsApp ${active.waPhone ?? ''}`
                    : (active.email ?? 'Website chat')}{' '}
                  · <StatusBadge status={active.mode} />
                </p>
              </div>
              <div className="flex gap-2">
                {active.mode !== 'agent' && (
                  <Button size="sm" onClick={() => void setMode('agent')}>
                    Take over
                  </Button>
                )}
                {active.mode === 'agent' && (
                  <Button size="sm" variant="secondary" onClick={() => void setMode('bot')}>
                    Hand back to AI
                  </Button>
                )}
                {active.mode !== 'closed' && (
                  <Button size="sm" variant="ghost" onClick={() => void setMode('closed')}>
                    Close chat
                  </Button>
                )}
              </div>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto bg-surface p-4" aria-live="polite">
              {messages.map((m, i) =>
                m.from === 'system' ? (
                  <p key={m.id ?? m._id ?? i} className="text-center text-sm text-ink-mute">
                    {m.text}
                  </p>
                ) : (
                  <div
                    key={m.id ?? m._id ?? i}
                    className={cn('flex', m.from === 'visitor' ? 'justify-start' : 'justify-end')}
                  >
                    <div
                      className={cn(
                        'max-w-[80%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm',
                        m.from === 'visitor'
                          ? 'border border-line bg-white'
                          : m.from === 'bot'
                            ? 'bg-teal-50 text-teal-700'
                            : 'bg-navy text-white',
                      )}
                    >
                      <span className="block text-sm opacity-70">
                        {m.from === 'visitor'
                          ? 'Customer'
                          : m.from === 'bot'
                            ? 'AI assistant'
                            : (m.meta?.agentName ?? 'Agent')}{' '}
                        · {formatDate(m.createdAt, true)}
                      </span>
                      {m.text}
                    </div>
                  </div>
                ),
              )}
              <div ref={listEnd} />
            </div>
            {active.mode !== 'closed' && (
              <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
                <label htmlFor="agent-msg" className="sr-only">
                  Reply
                </label>
                <input
                  id="agent-msg"
                  value={text}
                  maxLength={2000}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Type a reply (takes over from AI)"
                  className="h-11 flex-1 rounded-xl border border-line px-3 text-sm"
                />
                <Button type="submit" disabled={!text.trim()}>
                  Send
                </Button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function TicketDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { data: t, loading, error, setData } = useApi<TicketRow>(`/admin/inbox/tickets/${id}`);
  const { busy, run } = useBusy();
  const [msg, setMsg] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | undefined>();
  const toast = useToast();

  async function reply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const message = String(new FormData(form).get('message') ?? '').trim();
    if (!message) {
      setReplyError('Please write a reply first');
      return;
    }
    if (message.length > 4000) {
      setReplyError('Please keep the reply under 4000 characters');
      return;
    }
    setReplyError(undefined);
    setMsg(null);
    try {
      const updated = await run(() =>
        api<TicketRow>(`/admin/inbox/tickets/${id}/reply`, { body: { message } }),
      );
      if (updated) setData(updated);
      form.reset();
      toast.success('Reply sent');
      onChanged();
    } catch (err) {
      console.error('[admin] ticket reply failed', { id }, err);
      setMsg(errorMessage(err));
    }
  }

  async function setStatus(status: string) {
    if (busy || !status || status === t?.status) return;
    setMsg(null);
    try {
      const updated = await run(() =>
        api<TicketRow>(`/admin/inbox/tickets/${id}`, { method: 'PATCH', body: { status } }),
      );
      if (updated) setData((prev) => ({ ...updated, messages: updated.messages ?? prev?.messages }));
      toast.success('Ticket status updated');
      onChanged();
    } catch (err) {
      console.error('[admin] ticket status failed', { id, status }, err);
      setMsg(errorMessage(err));
    }
  }

  if (loading && !t) return <Loading />;
  if (error || !t) return <Alert tone="error">{error ?? 'Not found'}</Alert>;
  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-navy">{t.subject}</p>
          <p className="text-sm text-ink-mute">
            {t.code} · {t.user?.name ?? 'Unknown customer'} ({t.user?.suiteId ?? '-'}) · {t.category}
          </p>
        </div>
        <Select
          name="status"
          label=""
          aria-label="Status"
          value={t.status}
          disabled={busy}
          onChange={(e) => void setStatus(e.target.value)}
          options={TICKET_OPTIONS}
          className="w-36"
        />
      </div>
      {(t.messages ?? []).map((m) => (
        <div
          key={m._id}
          className={cn('rounded-xl p-3', m.from === 'customer' ? 'bg-surface' : 'bg-navy-50')}
        >
          <p className="text-sm text-ink-mute">
            {m.from === 'customer' ? 'Customer' : (m.authorName ?? 'Staff')} · {formatDate(m.at, true)}
          </p>
          <p className="mt-1 whitespace-pre-line">{m.body}</p>
          {m.attachments?.map((a, i) => (
            <a
              key={`${a}-${i}`}
              href={a}
              target="_blank"
              rel="noopener noreferrer"
              className="mr-2 text-sm text-teal underline"
            >
              Attachment {i + 1}
            </a>
          ))}
        </div>
      ))}
      {msg && <Alert tone="error">{msg}</Alert>}
      <form onSubmit={reply} className="space-y-2" noValidate>
        <Textarea name="message" label="Reply to customer" rows={4} maxLength={4000} error={replyError} />
        <Button type="submit" loading={busy}>
          Send reply
        </Button>
      </form>
    </div>
  );
}

function Tickets() {
  const list = useList<TicketRow>('/admin/inbox/tickets');
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      <Toolbar
        {...list.toolbar}
        placeholder="Ticket code or subject"
        dateLabel="Opened"
        sorts={[
          ['', 'Latest message'],
          ['date', 'Oldest message'],
          ['-created', 'Newest tickets'],
          ['code', 'Ticket code'],
        ]}
        statuses={TICKET_FILTERS}
      />
      <ListState list={list}>
        {(items) => (
          <DataTable
            rows={items}
            onRowClick={(r) => setOpenId(r._id)}
            sort={list.sort}
            onSort={list.setSort}
            columns={[
              {
                key: 'code',
                label: 'Ticket',
                sort: 'code',
                render: (r) => <span className="font-medium text-navy">{r.code}</span>,
              },
              { key: 'subj', label: 'Subject', sort: 'subject', render: (r) => r.subject },
              { key: 'cust', label: 'Customer', render: (r) => r.user?.name ?? '-' },
              {
                key: 'status',
                label: 'Status',
                sort: 'status',
                render: (r) => <StatusBadge status={r.status} />,
              },
              {
                key: 'last',
                label: 'Last message',
                sort: 'date',
                sortDesc: true,
                render: (r) => relativeTime(r.lastMessageAt),
              },
            ]}
          />
        )}
      </ListState>
      <Drawer title="Ticket" open={openId !== null} onClose={() => setOpenId(null)} wide>
        {openId && <TicketDetail id={openId} onChanged={list.reload} />}
      </Drawer>
    </>
  );
}

function Inbox() {
  const { can } = useStaff();
  const params = useSearchParams();
  const [tab, setTab] = useState<'chats' | 'tickets'>(params.get('tab') === 'tickets' ? 'tickets' : 'chats');
  if (!can('inbox')) return <Denied />;
  return (
    <>
      <PageHeader
        title="Chat inbox & tickets"
        subtitle="All chats (AI, website, WhatsApp) and support tickets."
      />
      <div
        role="tablist"
        aria-label="Inbox sections"
        className="mb-5 inline-flex gap-1 rounded-xl bg-white p-1 shadow-card"
      >
        {(['chats', 'tickets'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              'rounded-lg px-4 py-2 text-sm font-semibold capitalize',
              tab === k ? 'bg-navy text-white' : 'text-ink-soft',
            )}
          >
            {k}
          </button>
        ))}
      </div>
      {tab === 'chats' ? <Chats /> : <Tickets />}
    </>
  );
}

export default function InboxPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Inbox />
    </Suspense>
  );
}
