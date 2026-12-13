import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError, asyncHandler } from '../../lib/http';
import { logger } from '../../lib/logger';
import { findOrCreateSession, handleVisitorMessage } from './chat.service';

// WhatsApp Cloud API (Meta) webhook: GET = verification, POST = incoming messages.
export const whatsappWebhookRouter = Router();

const verifyQuery = z.object({
  'hub.mode': z.string().optional(),
  'hub.verify_token': z.string().optional(),
  'hub.challenge': z.string().max(200).optional(),
});

whatsappWebhookRouter.get('/', (req, res) => {
  const parsed = verifyQuery.safeParse(req.query);
  const q = parsed.success ? parsed.data : {};
  if (q['hub.mode'] === 'subscribe' && env.WHATSAPP_VERIFY_TOKEN && q['hub.verify_token'] === env.WHATSAPP_VERIFY_TOKEN) {
    // Plain text so the echoed challenge can never be read as HTML.
    res.status(200).type('text/plain').send(q['hub.challenge'] ?? '');
    return;
  }
  res.sendStatus(403);
});

function validSignature(raw: Buffer, header: string | undefined): boolean {
  if (!env.WHATSAPP_APP_SECRET || !header?.startsWith('sha256=')) return false;
  const expected = Buffer.from(createHmac('sha256', env.WHATSAPP_APP_SECRET).update(raw).digest('hex'));
  const given = Buffer.from(header.slice(7));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

interface WaPayload {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: { from: string; type: string; text?: { body: string }; button?: { text: string } }[];
      };
    }[];
  }[];
}

whatsappWebhookRouter.post(
  '/',
  express.raw({ type: '*/*', limit: '1mb' }),
  asyncHandler(async (req, res) => {
    const raw = req.body as Buffer;
    if (!Buffer.isBuffer(raw) || !validSignature(raw, req.header('x-hub-signature-256'))) throw AppError.unauthorized('Bad signature');
    // Reply 200 fast; Meta retries slow webhooks.
    res.sendStatus(200);

    // The 200 is already sent, so a bad body must be logged here, not thrown to the error middleware.
    let payload: WaPayload;
    try {
      payload = JSON.parse(raw.toString('utf8')) as WaPayload;
    } catch (err) {
      logger.warn({ err }, 'WhatsApp webhook body is not JSON');
      return;
    }
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        const names = new Map((value?.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));
        for (const msg of value?.messages ?? []) {
          const text = msg.text?.body ?? msg.button?.text;
          if (!text) continue; // images/voice are handled by an agent from the inbox
          try {
            // Messages from one number must be handled in order, so this loop awaits on purpose.
            // eslint-disable-next-line no-await-in-loop
            const session = await findOrCreateSession('whatsapp', { waPhone: msg.from, name: names.get(msg.from) });
            // eslint-disable-next-line no-await-in-loop
            await handleVisitorMessage(session, text.slice(0, 2000));
          } catch (err) {
            logger.error({ err, from: msg.from }, 'WhatsApp message handling failed');
          }
        }
      }
    }
  }),
);
