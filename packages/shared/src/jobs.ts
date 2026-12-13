// Contracts for BullMQ job payloads (api enqueues, worker processes).
import { z } from 'zod';

/** Loose email shape check used for queued recipients (strict validation happens on input). */
export const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Template variables: strings and numbers are kept; booleans become text; null / undefined / objects are dropped. */
export const templateVarsSchema = z
  .record(z.unknown())
  .default({})
  .transform((vars) => {
    const out: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(vars)) {
      if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) out[key] = value;
      else if (typeof value === 'boolean') out[key] = value ? 'yes' : 'no';
    }
    return out;
  });

/** Payload of a job on the `email` queue. */
export const emailJobSchema = z.object({
  /** Invalid or empty addresses are dropped (not rejected) so one bad address does not block the rest. */
  to: z
    .array(z.unknown())
    .transform((list) => [...new Set(list.filter((e): e is string => typeof e === 'string').map((e) => e.trim()).filter((e) => e.length <= 254 && EMAIL_RX.test(e)))]),
  template: z.string().trim().min(1).max(80),
  vars: templateVarsSchema,
  replyTo: z.string().trim().max(254).optional().catch(undefined),
});
export type EmailJobPayload = z.infer<typeof emailJobSchema>;

/** Payload of a job on the `whatsapp` queue. Either `text` (chat reply) or `template`. */
export const whatsappJobSchema = z.object({
  to: z.string().trim().min(1).max(30),
  template: z.string().trim().min(1).max(80).optional(),
  vars: templateVarsSchema.optional(),
  /** WhatsApp limit is 4096 characters; longer text is cut, not rejected. */
  text: z.string().transform((t) => t.slice(0, 4096)).optional(),
  chatSessionId: z.string().max(40).optional().catch(undefined),
});
export type WhatsappJobPayload = z.infer<typeof whatsappJobSchema>;
