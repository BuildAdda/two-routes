import { QUEUES } from '@tworoutes/shared';
import { Queue } from 'bullmq';
import { logger } from './logger';
import { queueConnection } from './redis';

const defaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential' as const, delay: 5_000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};

export const emailQueue = new Queue(QUEUES.email, { connection: queueConnection, defaultJobOptions });
export const whatsappQueue = new Queue(QUEUES.whatsapp, { connection: queueConnection, defaultJobOptions });

export interface EmailJob {
  to: string[];
  template: string; // Template.key, e.g. "otp", "contact.owner"
  vars: Record<string, string | number>;
  replyTo?: string;
}

export interface WhatsappJob {
  to: string; // E.164 phone
  template?: string; // template key
  vars?: Record<string, string | number>;
  text?: string; // free text inside the 24h customer-service window (chat replies)
  chatSessionId?: string;
}

/** Queue failures must never break the user's request; they are logged instead. */
export async function sendEmail(job: EmailJob): Promise<void> {
  const to = job.to.filter(Boolean);
  if (to.length === 0) return;
  try {
    await emailQueue.add(job.template, { ...job, to });
  } catch (err) {
    logger.error({ err, template: job.template }, 'Could not queue email');
  }
}

export async function sendWhatsapp(job: WhatsappJob): Promise<void> {
  if (!job.to) return;
  try {
    await whatsappQueue.add(job.template ?? 'text', job);
  } catch (err) {
    logger.error({ err, template: job.template }, 'Could not queue WhatsApp message');
  }
}
