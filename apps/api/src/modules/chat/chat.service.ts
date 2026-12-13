import { ChatMessage, ChatSession, User } from '@tworoutes/db';
import type { ChatChannel } from '@tworoutes/shared';
import { logger } from '../../lib/logger';
import { sendWhatsapp } from '../../lib/queue';
import { emitToAgents, emitToChat } from '../../lib/realtime';
import { botReply } from './bot';

type SessionDoc = InstanceType<typeof ChatSession>;

interface Owner {
  userId?: string;
  visitorId?: string;
  waPhone?: string;
  name?: string;
  email?: string;
}

/** Re-opens the visitor's latest open conversation, or starts a new one. */
export async function findOrCreateSession(channel: ChatChannel, owner: Owner): Promise<SessionDoc> {
  const match = owner.userId
    ? { user: owner.userId }
    : owner.waPhone
      ? { waPhone: owner.waPhone }
      : owner.visitorId
        ? { visitorId: owner.visitorId }
        : null;
  // No identity (e.g. a staff member testing the widget without a visitor id): never re-open
  // someone else's chat by matching on a missing field — start a new one instead.
  const existing = match ? await ChatSession.findOne({ ...match, channel, mode: { $ne: 'closed' } }).sort({ lastMessageAt: -1 }) : null;
  if (existing) return existing;

  let userId = owner.userId;
  if (!userId && owner.waPhone) {
    const user = await User.findOne({ phone: { $in: [owner.waPhone, `+${owner.waPhone}`] } }).select('_id').lean();
    userId = user ? String(user._id) : undefined;
  }
  const session = await ChatSession.create({
    channel,
    user: userId,
    visitorId: owner.visitorId,
    waPhone: owner.waPhone,
    name: owner.name,
    email: owner.email,
  });
  await ChatMessage.create({
    session: session._id,
    from: 'bot',
    text: 'Hi! I am the TwoRoutes assistant. Ask me about rates, tracking or how we ship from India.',
  });
  return session;
}

async function save(session: SessionDoc, from: 'visitor' | 'bot' | 'agent' | 'system', text: string, extra: Record<string, unknown> = {}) {
  const message = await ChatMessage.create({ session: session._id, from, text, ...extra });
  session.lastMessageAt = new Date();
  session.lastMessagePreview = text.slice(0, 120);
  const json = message.toJSON();
  emitToChat(String(session._id), 'chat:message', json);
  return json;
}

/** Customer message from web or WhatsApp. The bot answers unless an agent has taken over. */
export async function handleVisitorMessage(session: SessionDoc, text: string): Promise<void> {
  await save(session, 'visitor', text);

  if (session.mode === 'agent') {
    session.unreadForAgent = (session.unreadForAgent ?? 0) + 1;
    await session.save();
    emitToAgents('inbox:update', { sessionId: String(session._id), preview: session.lastMessagePreview });
    return;
  }

  let reply;
  try {
    reply = await botReply(String(session._id), text);
  } catch (err) {
    logger.error({ err }, 'Bot failed');
    reply = { text: 'Sorry, something went wrong. Let me connect you to our team.', handoff: true };
  }
  if (reply.handoff) {
    session.mode = 'agent';
    session.unreadForAgent = (session.unreadForAgent ?? 0) + 1;
  }
  await save(session, 'bot', reply.text, { meta: reply.chips ? { chips: reply.chips } : undefined });
  await session.save();
  if (session.channel === 'whatsapp' && session.waPhone) {
    await sendWhatsapp({ to: session.waPhone, text: reply.text, chatSessionId: String(session._id) });
  }
  if (reply.handoff) emitToAgents('inbox:update', { sessionId: String(session._id), handoff: true });
}

export async function handleAgentMessage(session: SessionDoc, agentId: string, agentName: string, text: string) {
  session.mode = 'agent';
  session.set('agent', agentId);
  session.unreadForAgent = 0;
  const message = await save(session, 'agent', text, { agent: agentId, meta: { agentName } });
  await session.save();
  if (session.channel === 'whatsapp' && session.waPhone) {
    await sendWhatsapp({ to: session.waPhone, text, chatSessionId: String(session._id) });
  }
  emitToAgents('inbox:update', { sessionId: String(session._id) });
  return message;
}

export async function setSessionMode(session: SessionDoc, mode: 'bot' | 'agent' | 'closed', note: string) {
  session.mode = mode;
  if (mode === 'closed') session.set('retention.closedAt', new Date());
  await save(session, 'system', note);
  await session.save();
  emitToAgents('inbox:update', { sessionId: String(session._id) });
}
