'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api } from '@tworoutes/ui/api';
import { cn, Spinner } from '@tworoutes/ui';

interface ChatMsg {
  id: string;
  from: 'visitor' | 'bot' | 'agent' | 'system';
  text: string;
  createdAt: string;
  meta?: { chips?: string[]; agentName?: string };
}
interface ChatConfig {
  aiEnabled: boolean;
  whatsappUrl: string | null;
  supportEmail: string;
}
type Ack<T = unknown> = { ok: boolean; error?: string; data?: T };
type Tab = 'ai' | 'support' | 'whatsapp';
type Mode = 'bot' | 'agent' | 'closed';
type StartData = { session?: { mode?: Mode }; messages?: ChatMsg[] };

/** How long to wait for the server to acknowledge an event before giving up. */
const ACK_TIMEOUT_MS = 15_000;
const MODES: readonly Mode[] = ['bot', 'agent', 'closed'];

function newId(): string {
  // randomUUID only exists in secure contexts (https / localhost).
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function visitorId(): string {
  try {
    const saved = window.localStorage.getItem('tr_visitor');
    if (saved) return saved;
    const id = newId();
    window.localStorage.setItem('tr_visitor', id);
    return id;
  } catch (err) {
    // Storage blocked: a per-tab id still lets the visitor chat.
    console.warn('Chat visitor id could not be stored; using a per-tab id', err);
    return newId();
  }
}

const isChatMsg = (m: unknown): m is ChatMsg =>
  typeof m === 'object' && m !== null && typeof (m as ChatMsg).id === 'string' && typeof (m as ChatMsg).text === 'string';

/** Messages from an ack, keeping only well-formed ones. */
const messagesOf = (data: StartData | undefined): ChatMsg[] => (Array.isArray(data?.messages) ? data.messages.filter(isChatMsg) : []);
const modeOf = (data: StartData | undefined): Mode => (data?.session?.mode && MODES.includes(data.session.mode) ? data.session.mode : 'bot');

/** Emits with an ack timeout; resolves to the server ack, or a failed ack on timeout / bad payload. */
function emitAck<T>(socket: Socket, event: string, payload: Record<string, unknown>): Promise<Ack<T>> {
  return new Promise((resolve) => {
    socket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err: Error | null, res: Ack<T> | undefined) => {
      if (err) {
        console.warn(`Chat: no reply to "${event}"`, err);
        resolve({ ok: false, error: 'The chat server did not respond. Please try again.' });
        return;
      }
      resolve(res && typeof res.ok === 'boolean' ? res : { ok: false, error: 'Unexpected reply from the chat server.' });
    });
  });
}

const systemMsg = (text: string): ChatMsg => ({ id: `sys-${newId()}`, from: 'system', text, createdAt: new Date().toISOString() });

/** 24×7 chat: AI assistant, human support and WhatsApp in one bubble (bottom-right). */
export function ChatWidget({ raised = false }: { raised?: boolean }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('ai');
  const [config, setConfig] = useState<ChatConfig | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [mode, setMode] = useState<Mode>('bot');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'ready' | 'error'>('idle');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [behindHero, setBehindHero] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Connect only when the visitor opens the chat (saves resources for everyone else).
  useEffect(() => {
    if (!open || socketRef.current) return;
    setStatus('connecting');
    api<ChatConfig | null>('/chat/config')
      .then((cfg) => setConfig(cfg ?? null))
      .catch((err: unknown) => console.warn('Chat config failed', err));

    const base = process.env.NEXT_PUBLIC_SOCKET_URL || undefined;
    const socket = io(`${base ?? ''}/chat`, {
      path: '/api/socket.io',
      withCredentials: true,
      auth: { visitorId: visitorId() },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      void emitAck<StartData>(socket, 'chat:start', {}).then((res) => {
        if (!res.ok || !res.data) {
          console.warn('Chat could not start', res.error);
          setStatus('error');
          return;
        }
        setMessages(messagesOf(res.data));
        setMode(modeOf(res.data));
        setStatus('ready');
      });
    });
    socket.on('chat:message', (msg: unknown) => {
      if (!isChatMsg(msg)) {
        console.warn('Chat: ignored malformed message', msg);
        return;
      }
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.from === 'agent') setMode('agent');
      if (msg.from === 'system' && /closed|ended/i.test(msg.text)) setMode('closed');
    });
    socket.on('connect_error', (err: Error) => {
      console.warn('Chat connection failed', err);
      setStatus('error');
    });
  }, [open]);

  useEffect(
    () => () => {
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.removeAllListeners();
      socket?.disconnect();
    },
    [],
  );

  // The hero's own buttons sit where the floating button is on small screens; step aside until it scrolls away.
  useEffect(() => {
    const hero = document.querySelector('[data-hero]');
    if (!hero || typeof IntersectionObserver !== 'function') return;
    const obs = new IntersectionObserver(([e]) => setBehindHero(Boolean(e?.isIntersecting)), { rootMargin: '0px 0px -45% 0px' });
    obs.observe(hero);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const send = useCallback(
    (value: string) => {
      const trimmed = value.trim();
      const socket = socketRef.current;
      if (!trimmed || !socket || sending) return;
      if (/^talk to agent$/i.test(trimmed)) {
        void emitAck(socket, 'chat:human', {}).then((res) => {
          if (res.ok) setMode('agent');
          else setMessages((prev) => [...prev, systemMsg(res.error ?? 'Could not reach the support team')]);
        });
        return;
      }
      setSending(true);
      setText('');
      void emitAck(socket, 'chat:send', { text: trimmed }).then((res) => {
        setSending(false);
        if (!res.ok) setMessages((prev) => [...prev, systemMsg(res.error ?? 'Message not sent')]);
      });
    },
    [sending],
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(text);
  };

  const askHuman = () => {
    setTab('support');
    const socket = socketRef.current;
    if (!socket) return;
    void emitAck(socket, 'chat:human', {}).then((res) => {
      if (res.ok) setMode('agent');
      else setMessages((prev) => [...prev, systemMsg(res.error ?? 'Could not reach the support team')]);
    });
  };

  const restart = async () => {
    const socket = socketRef.current;
    if (!socket) return;
    const ended = await emitAck(socket, 'chat:end', {});
    if (!ended.ok) console.warn('Chat end was not confirmed; starting a new chat anyway', ended.error);
    setMessages([]);
    const res = await emitAck<StartData>(socket, 'chat:start', {});
    if (res.ok && res.data) {
      setMessages(messagesOf(res.data));
      setMode(modeOf(res.data));
    } else {
      setMessages([systemMsg(res.error ?? 'Could not start a new chat. Please try again.')]);
    }
  };

  // Quick replies come from the latest bot message.
  const lastChips = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m?.from === 'bot') return (m.meta?.chips ?? []).filter((c) => typeof c === 'string' && c.trim());
    }
    return [];
  }, [messages]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Close chat' : 'Open chat'}
        aria-expanded={open}
        // Position (incl. cookie bar height, account bottom bar, page action bars) lives in globals.css (.chat-fab).
        data-raised={raised ? '' : undefined}
        data-behind-hero={behindHero && !open ? '' : undefined}
        className={cn(
          'chat-fab fixed right-4 z-chat inline-flex h-14 w-14 items-center justify-center rounded-full bg-teal text-white shadow-pop transition hover:bg-teal-700 sm:right-6',
        )}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />}
        </svg>
      </button>

      {open && (
        <section
          aria-label="TwoRoutes chat"
          className="fixed inset-x-0 bottom-0 z-modal flex h-[85dvh] animate-fade-in flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-pop sm:inset-x-auto sm:bottom-24 sm:right-6 sm:h-[560px] sm:w-[380px] sm:rounded-2xl"
        >
          <header className="bg-navy px-4 pb-0 pt-3 text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">TwoRoutes help</p>
                <p className="text-sm text-navy-100">{mode === 'agent' ? 'Support team' : 'Assistant'} · available 24×7</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-lg p-2 hover:bg-white/10">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div role="tablist" className="mt-3 grid grid-cols-3 text-sm font-semibold">
              {([
                ['ai', 'AI assistant'],
                ['support', 'Support'],
                ['whatsapp', 'WhatsApp'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => (key === 'support' && mode !== 'agent' ? askHuman() : setTab(key))}
                  className={cn('border-b-2 py-2', tab === key ? 'border-orange text-white' : 'border-transparent text-navy-100')}
                >
                  {label}
                </button>
              ))}
            </div>
          </header>

          {tab === 'whatsapp' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="font-semibold text-navy">Chat with us on WhatsApp</p>
              <p className="text-sm text-ink-mute">Get updates and talk to our team from your phone.</p>
              {config?.whatsappUrl ? (
                <a href={config.whatsappUrl} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#25D366] px-5 py-3 font-semibold text-white">
                  Open WhatsApp
                </a>
              ) : (
                <p className="text-sm text-ink-mute">WhatsApp number coming soon.</p>
              )}
              <Link href="/contact" className="text-sm font-medium text-teal underline">
                Or send us a message
              </Link>
            </div>
          ) : (
            <>
              <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-surface p-4" aria-live="polite">
                {status === 'connecting' && (
                  <div className="flex justify-center py-6 text-ink-mute">
                    <Spinner />
                  </div>
                )}
                {status === 'error' && <p className="text-center text-sm text-red-600">Chat is not available right now. Please use the contact form.</p>}
                {messages.map((m) =>
                  m.from === 'system' ? (
                    <p key={m.id} className="text-center text-sm text-ink-mute">
                      {m.text}
                    </p>
                  ) : (
                    <div key={m.id} className={cn('flex', m.from === 'visitor' ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cn(
                          'max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-sm',
                          m.from === 'visitor' ? 'rounded-br-md bg-navy text-white' : 'rounded-bl-md border border-line bg-white text-ink',
                        )}
                      >
                        {m.from === 'agent' && <span className="mb-0.5 block text-sm font-semibold text-teal">{m.meta?.agentName ?? 'Support'}</span>}
                        {m.text}
                      </div>
                    </div>
                  ),
                )}
              </div>
              {lastChips.length > 0 && mode === 'bot' && (
                <div className="flex gap-2 overflow-x-auto border-t border-line bg-white px-3 py-2">
                  {lastChips.map((chip) => (
                    <button key={chip} type="button" onClick={() => send(chip)} className="shrink-0 rounded-full border border-teal/40 px-3 py-1 text-sm font-medium text-teal hover:bg-teal-50">
                      {chip}
                    </button>
                  ))}
                </div>
              )}
              {mode === 'closed' ? (
                <div className="border-t border-line p-3 text-center">
                  <button type="button" onClick={() => void restart()} className="text-sm font-semibold text-teal">
                    Start a new chat
                  </button>
                </div>
              ) : (
                <form onSubmit={onSubmit} className="flex gap-2 border-t border-line bg-white p-3">
                  <label htmlFor="chat-input" className="sr-only">
                    Type your message
                  </label>
                  <input
                    id="chat-input"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    maxLength={2000}
                    placeholder={mode === 'agent' ? 'Message our team…' : 'Ask about rates, tracking…'}
                    className="h-11 flex-1 rounded-xl border border-line px-3 text-sm focus:border-teal focus:outline-none"
                    disabled={status !== 'ready'}
                  />
                  <button type="submit" disabled={status !== 'ready' || !text.trim() || sending} className="h-11 rounded-full bg-teal px-4 text-sm font-semibold text-white disabled:opacity-50">
                    Send
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
