import type { Server as HttpServer } from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server, type Socket } from 'socket.io';
import { ChatMessage, ChatSession } from '@tworoutes/db';
import { canAccess, chatMessageSchema, objectId } from '@tworoutes/shared';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../lib/http';
import { logger } from '../../lib/logger';
import { setIo } from '../../lib/realtime';
import { redis } from '../../lib/redis';
import { SESSION_COOKIE } from '../../lib/session';
import { loadUser, type AuthUser } from '../../middleware/auth';
import { toAppError } from '../../middleware/error';
import { findOrCreateSession, handleAgentMessage, handleVisitorMessage, setSessionMode } from './chat.service';

type Ack = (res: { ok: boolean; error?: string; data?: unknown }) => void;

function cookieToken(socket: Socket): string | undefined {
  const header = socket.handshake.headers.cookie ?? '';
  const match = header.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return undefined;
  try {
    return decodeURIComponent(match.slice(SESSION_COOKIE.length + 1));
  } catch {
    // Malformed cookie: treat the socket as not logged in.
    return undefined;
  }
}

/**
 * Wraps a socket handler: nothing crashes the process and the ack is always answered.
 * Expected errors (AppError, bad input) are sent as-is; anything else is logged and sent as a generic message.
 */
function handler(fn: (payload: unknown) => Promise<unknown>) {
  return async (payload: unknown, ack?: unknown) => {
    // Clients may emit without a payload, passing the ack first.
    const [input, reply] = typeof payload === 'function' ? [undefined, payload as Ack] : [payload, typeof ack === 'function' ? (ack as Ack) : undefined];
    try {
      const data = await fn(input);
      reply?.({ ok: true, data });
    } catch (err) {
      const appErr = toAppError(err);
      if (appErr.status >= 500) logger.error({ err }, 'Socket handler failed');
      else logger.debug({ err: appErr.message }, 'Socket request rejected');
      reply?.({ ok: false, error: appErr.status >= 500 ? 'Something went wrong. Please try again.' : appErr.message });
    }
  };
}

const startSchema = z
  .object({
    name: z.string().optional().transform((v) => v?.slice(0, 80)),
    email: z.string().optional().transform((v) => v?.slice(0, 120)),
  })
  .default({});
const sessionRef = z.object({ sessionId: objectId });
const agentSendSchema = sessionRef.extend({ text: chatMessageSchema.shape.text });
const agentModeSchema = sessionRef.extend({ mode: z.enum(['bot', 'agent', 'closed'], { errorMap: () => ({ message: 'Bad mode' }) }) });

const VISITOR_ID = /^[a-zA-Z0-9-]{8,64}$/;

export function setupSocket(server: HttpServer): Server {
  const io = new Server(server, {
    path: '/api/socket.io',
    cors: { origin: [env.WEB_URL, env.ADMIN_URL], credentials: true },
    maxHttpBufferSize: 64 * 1024,
  });
  // Redis adapter lets several API containers share rooms/events.
  io.adapter(createAdapter(redis.duplicate(), redis.duplicate()));
  setIo(io);

  // ---------- Customer / visitor widget ----------
  const chat = io.of('/chat');
  chat.use(async (socket, next) => {
    try {
      socket.data.user = (await loadUser(cookieToken(socket))) ?? undefined;
      const visitorId = String(socket.handshake.auth?.visitorId ?? '');
      socket.data.visitorId = VISITOR_ID.test(visitorId) ? visitorId : undefined;
      if (!socket.data.user && !socket.data.visitorId) return next(new Error('visitorId required'));
      next();
    } catch (err) {
      logger.error({ err, nsp: socket.nsp.name }, 'Socket auth failed');
      next(new Error('Could not connect. Please try again.'));
    }
  });

  chat.on('connection', (socket) => {
    const user = socket.data.user as AuthUser | undefined;
    if (user) void socket.join(`user:${user.id}`);
    let sessionId: string | null = null;

    socket.on(
      'chat:start',
      handler(async (raw) => {
        const payload = startSchema.parse(raw ?? {});
        const session = await findOrCreateSession('web', {
          userId: user?.role === 'customer' ? user.id : undefined,
          visitorId: socket.data.visitorId as string | undefined,
          name: user?.name ?? payload.name,
          email: user?.email ?? payload.email,
        });
        sessionId = String(session._id);
        await socket.join(`chat:${sessionId}`);
        const messages = await ChatMessage.find({ session: session._id }).sort({ createdAt: 1 }).limit(100).lean();
        return { session: session.toJSON(), messages };
      }),
    );

    socket.on(
      'chat:send',
      handler(async (payload) => {
        if (!sessionId) throw AppError.badRequest('Chat not started');
        const { text } = chatMessageSchema.parse(payload);
        const session = await ChatSession.findById(sessionId);
        if (!session || session.mode === 'closed') throw AppError.badRequest('This chat is closed. Please start a new one.');
        await handleVisitorMessage(session, text);
        return true;
      }),
    );

    socket.on(
      'chat:human',
      handler(async () => {
        if (!sessionId) throw AppError.badRequest('Chat not started');
        const session = await ChatSession.findById(sessionId);
        if (!session) throw AppError.notFound('Chat');
        await setSessionMode(session, 'agent', 'You asked for our team. An agent will join shortly.');
        return true;
      }),
    );

    socket.on(
      'chat:end',
      handler(async () => {
        if (!sessionId) return true;
        const session = await ChatSession.findById(sessionId);
        if (session) await setSessionMode(session, 'closed', 'Chat ended.');
        sessionId = null;
        return true;
      }),
    );
  });

  // ---------- Staff inbox ----------
  const agents = io.of('/agents');
  agents.use(async (socket, next) => {
    try {
      const user = await loadUser(cookieToken(socket));
      if (!user || user.role === 'customer' || !canAccess(user.role, 'inbox')) return next(new Error('Not allowed'));
      socket.data.user = user;
      next();
    } catch (err) {
      logger.error({ err, nsp: socket.nsp.name }, 'Socket auth failed');
      next(new Error('Could not connect. Please try again.'));
    }
  });

  agents.on('connection', (socket) => {
    const agent = socket.data.user as AuthUser;
    void socket.join('agents');

    socket.on(
      'agent:open',
      handler(async (payload) => {
        const { sessionId } = sessionRef.parse(payload);
        const session = await ChatSession.findByIdAndUpdate(sessionId, { $set: { unreadForAgent: 0 } }, { new: true }).lean();
        if (!session) throw AppError.notFound('Chat');
        await Promise.all([...socket.rooms].filter((r) => r.startsWith('chat:')).map((r) => socket.leave(r)));
        await socket.join(`chat:${sessionId}`);
        const messages = await ChatMessage.find({ session: sessionId }).sort({ createdAt: 1 }).limit(500).lean();
        return { session, messages };
      }),
    );

    socket.on(
      'agent:send',
      handler(async (payload) => {
        const { sessionId, text } = agentSendSchema.parse(payload);
        const session = await ChatSession.findById(sessionId);
        if (!session || session.mode === 'closed') throw AppError.badRequest('Chat is closed');
        return handleAgentMessage(session, agent.id, agent.name, text);
      }),
    );

    socket.on(
      'agent:mode',
      handler(async (payload) => {
        const { sessionId, mode } = agentModeSchema.parse(payload);
        const session = await ChatSession.findById(sessionId);
        if (!session) throw AppError.notFound('Chat');
        const notes = { bot: 'The assistant is back to help you.', agent: `${agent.name} joined the chat.`, closed: 'Chat closed by our team.' };
        await setSessionMode(session, mode, notes[mode]);
        return true;
      }),
    );
  });

  return io;
}
