import Anthropic from '@anthropic-ai/sdk';
import { ChatMessage, Faq, Shipment, getSetting } from '@tworoutes/db';
import { env } from '../../config/env';
import { escapeRegex } from '../../lib/http';
import { logger } from '../../lib/logger';

export interface BotReply {
  text: string;
  handoff?: boolean;
  chips?: string[];
}

const HUMAN = /\b(human|agent|person|executive|support team|talk to (someone|team)|call me)\b/i;
const SHIPMENT_CODE = /\bTRS-\d{5,}\b/i;
const DEFAULT_CHIPS = ['Shipping rates', 'Track my shipment', 'How it works', 'Talk to agent'];

const client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;

async function findFaqs(text: string, limit = 5) {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3)
    .slice(0, 8);
  if (words.length === 0) return [];
  const rx = words.map((w) => new RegExp(escapeRegex(w), 'i'));
  const faqs = await Faq.find({ published: true, $or: [{ question: { $in: rx } }, { answer: { $in: rx } }] })
    .limit(30)
    .select('question answer')
    .lean();
  // Rank by how many words appear in the question.
  return faqs
    .map((f) => ({ ...f, score: words.filter((w) => f.question.toLowerCase().includes(w)).length }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

async function trackingReply(code: string): Promise<BotReply> {
  const shipment = await Shipment.findOne({ code: code.toUpperCase() }).select('code status carrier trackingNumber').lean();
  if (!shipment) return { text: `I could not find shipment ${code.toUpperCase()}. Please check the code.`, chips: ['Talk to agent'] };
  const awb = shipment.trackingNumber ? ` Carrier: ${shipment.carrier ?? ''} ${shipment.trackingNumber}.` : '';
  return { text: `Shipment ${shipment.code} is currently: ${shipment.status.replace(/_/g, ' ')}.${awb}`, chips: ['Talk to agent'] };
}

async function aiReply(sessionId: string, faqs: { question: string; answer: string }[]): Promise<string | null> {
  if (!client) return null;
  const [site, history] = await Promise.all([
    getSetting('site'),
    ChatMessage.find({ session: sessionId }).sort({ createdAt: -1 }).limit(12).select('from text').lean(),
  ]);
  const messages: Anthropic.Beta.BetaMessageParam[] = history
    .reverse()
    .filter((m) => m.from !== 'system')
    .map((m) => ({ role: m.from === 'visitor' ? ('user' as const) : ('assistant' as const), content: m.text }));
  while (messages.length > 0 && messages[0]?.role !== 'user') messages.shift();
  if (messages.length === 0) return null;

  const faqText = faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n\n') || 'No matching FAQ.';
  const system =
    `You are the TwoRoutes assistant. TwoRoutes gives customers a virtual Indian address: they shop from Indian online stores, ` +
    `we receive parcels at our warehouse, combine and ship them abroad (Express, Standard, Economy). ` +
    `Answer briefly (2-4 sentences), friendly and in the customer's language. Use only the facts below; if unsure, ` +
    `offer to connect a human agent. Never invent prices: point to the Rates & Calculator page (/rates). ` +
    `Support: ${site.supportEmail}, WhatsApp ${site.whatsapp}.`;

  try {
    const response = await client.beta.messages.create({
      model: env.ANTHROPIC_MODEL,
      max_tokens: 1024,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: [
        { type: 'text', text: system, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `Relevant FAQs:\n${faqText}` },
      ],
      messages,
    });
    if (response.stop_reason === 'refusal') return null;
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();
    return text || null;
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) logger.warn('AI assistant rate limited, using FAQ reply');
    else if (err instanceof Anthropic.APIError) logger.error({ status: err.status, msg: err.message }, 'AI assistant error');
    else logger.error({ err }, 'AI assistant failed');
    return null;
  }
}

/** Rule-based first (fast, free), then AI with FAQ context, then best FAQ match. */
export async function botReply(sessionId: string, text: string): Promise<BotReply> {
  if (HUMAN.test(text)) {
    return { text: 'Sure! I am connecting you to our support team. Someone will reply here shortly.', handoff: true };
  }
  const code = SHIPMENT_CODE.exec(text)?.[0];
  if (code) return trackingReply(code);
  if (/\b(track|tracking|where is my)\b/i.test(text)) {
    return { text: 'Please share your shipment code (it looks like TRS-100045) and I will check the status.' };
  }

  const faqs = await findFaqs(text);
  const ai = await aiReply(sessionId, faqs);
  if (ai) return { text: ai, chips: ['Talk to agent'] };

  const best = faqs[0];
  if (best && best.score > 0) return { text: best.answer, chips: DEFAULT_CHIPS };
  if (/\b(rate|price|cost|charge|quote)\b/i.test(text)) {
    return { text: 'You can get an instant price on our Rates & Calculator page: /rates. Enter weight, box size and country.', chips: DEFAULT_CHIPS };
  }
  return {
    text: 'I can help with shipping rates, tracking, your Indian address and how TwoRoutes works. Or I can connect you to our team.',
    chips: DEFAULT_CHIPS,
  };
}
