import { emailJobSchema, type EmailJobPayload } from '@tworoutes/shared';
import { UnrecoverableError } from 'bullmq';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../env';
import { logger } from '../logger';
import { loadTemplate, render } from '../templates';

/** Shape enqueued by the API (see @tworoutes/shared emailJobSchema). */
export interface EmailJobData {
  to: string[];
  template: string;
  vars: Record<string, string | number>;
  replyTo?: string;
}

let transporter: Transporter | null = null;
function getTransport(): Transporter | null {
  if (!env.SMTP_HOST) return null;
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } : undefined,
    pool: true,
    maxConnections: 3,
  });
  return transporter;
}

/** Closes pooled SMTP connections (graceful shutdown). */
export function closeEmailTransport(): void {
  transporter?.close();
  transporter = null;
}

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);

/** Simple branded HTML wrapper around the plain-text body. */
function toHtml(text: string): string {
  const paragraphs = escapeHtml(text)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
  return `<!doctype html><html><body style="margin:0;background:#f4f6f9;font-family:Inter,Arial,sans-serif;color:#1f2937">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0b2545;padding:18px 24px;color:#ffffff;font-size:20px;font-weight:700">Two<span style="color:#f19d37">Routes</span></td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.6">${paragraphs}</td></tr>
<tr><td style="padding:14px 24px;background:#f9fafb;color:#6b7280;font-size:12px">TwoRoutes · Shop India, ship worldwide</td></tr>
</table></td></tr></table></body></html>`;
}

/** Validates raw job data. Malformed data can never succeed, so it is not retried. */
export function parseEmailJob(raw: unknown): EmailJobPayload {
  const parsed = emailJobSchema.safeParse(raw);
  if (!parsed.success) throw new UnrecoverableError(`Invalid email job data: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return parsed.data;
}

export async function processEmail(raw: unknown): Promise<void> {
  const data = parseEmailJob(raw);
  const { to } = data;
  if (to.length === 0) {
    logger.warn({ template: data.template }, 'Email skipped: no valid recipient');
    return;
  }
  const template = await loadTemplate(data.template, 'email');
  const { subject, body } = render(template, data.vars);
  const transport = getTransport();
  if (!transport) {
    logger.info({ to, subject }, `[email log mode]\n${body}`);
    return;
  }
  // Throwing lets BullMQ retry with backoff.
  await transport.sendMail({ from: env.MAIL_FROM, to, replyTo: data.replyTo, subject: subject ?? 'TwoRoutes', text: body, html: toHtml(body) });
  logger.info({ to, template: data.template }, 'Email sent');
}
