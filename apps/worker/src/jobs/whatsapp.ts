import { whatsappJobSchema, type WhatsappJobPayload } from '@tworoutes/shared';
import { UnrecoverableError } from 'bullmq';
import { env } from '../env';
import { logger } from '../logger';
import { loadTemplate, placeholderOrder, render } from '../templates';

/** Shape enqueued by the API (see @tworoutes/shared whatsappJobSchema). */
export interface WhatsappJobData {
  to: string;
  template?: string;
  vars?: Record<string, string | number>;
  text?: string;
}

const digits = (phone: string) => phone.replace(/[^\d]/g, '');

/** Validates raw job data. Malformed data can never succeed, so it is not retried. */
export function parseWhatsappJob(raw: unknown): WhatsappJobPayload {
  const parsed = whatsappJobSchema.safeParse(raw);
  if (!parsed.success) throw new UnrecoverableError(`Invalid WhatsApp job data: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return parsed.data;
}

/**
 * Chat replies (inside the 24-hour window) go as free text. Alerts started by us
 * must use Meta-approved templates when WHATSAPP_USE_TEMPLATES=true; the approved
 * template name is the key with dots replaced by underscores (e.g. shipment_update).
 */
export async function processWhatsapp(raw: unknown): Promise<void> {
  const data = parseWhatsappJob(raw);
  const to = digits(data.to);
  if (to.length < 8) {
    logger.warn({ template: data.template ?? 'text' }, 'WhatsApp skipped: invalid phone number');
    return;
  }

  let payload: Record<string, unknown>;
  if (data.text) {
    payload = { type: 'text', text: { body: data.text, preview_url: true } };
  } else if (data.template) {
    const template = await loadTemplate(data.template, 'whatsapp');
    const vars = data.vars ?? {};
    if (env.WHATSAPP_USE_TEMPLATES) {
      const params = placeholderOrder(template.body).map((name) => ({ type: 'text', text: String(vars[name] ?? '-').slice(0, 1000) }));
      payload = {
        type: 'template',
        template: {
          name: data.template.replace(/\./g, '_'),
          language: { code: env.WHATSAPP_TEMPLATE_LANG },
          components: params.length > 0 ? [{ type: 'body', parameters: params }] : [],
        },
      };
    } else {
      payload = { type: 'text', text: { body: render(template, vars).body.slice(0, 4096) } };
    }
  } else {
    logger.warn({ to }, 'WhatsApp skipped: job has neither text nor template');
    return;
  }

  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_ID) {
    logger.info({ to, payload }, '[whatsapp log mode]');
    return;
  }
  const response = await fetch(`https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, ...payload }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = (await response.text().catch((err: unknown) => `<body unreadable: ${String(err)}>`)).slice(0, 2000);
    // 4xx (bad number, template not approved) won't succeed on retry — log and drop.
    if (response.status >= 400 && response.status < 500 && response.status !== 429) {
      logger.error({ to, status: response.status, detail }, 'WhatsApp message rejected');
      return;
    }
    throw new Error(`WhatsApp API ${response.status}: ${detail}`);
  }
  logger.info({ to, template: data.template ?? 'text' }, 'WhatsApp sent');
}
