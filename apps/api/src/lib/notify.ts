import { Notification, User } from '@tworoutes/db';
import type { NotificationType } from '@tworoutes/shared';
import { logger } from './logger';
import { sendEmail, sendWhatsapp } from './queue';
import { emitToUser } from './realtime';

interface NotifyInput {
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  /** Template key used for email + WhatsApp (worker falls back to title/body). */
  template?: string;
  vars?: Record<string, string | number>;
}

/** In-app + email + WhatsApp, respecting the customer's alert preferences. Never throws. */
export async function notifyUser(userId: string, input: NotifyInput): Promise<void> {
  try {
    const user = await User.findById(userId).select('name email phone notificationPrefs whatsappOptIn').lean();
    if (!user) return;
    const prefs = user.notificationPrefs ?? { email: true, whatsapp: true, inApp: true };
    const vars = { name: user.name, title: input.title, body: input.body, link: input.link ?? '', ...input.vars };
    const template = input.template ?? 'generic';

    const tasks: Promise<unknown>[] = [];
    if (prefs.inApp !== false) {
      tasks.push(
        Notification.create({ user: userId, type: input.type, title: input.title, body: input.body, link: input.link }).then(
          (doc) => emitToUser(userId, 'notification', doc.toJSON()),
        ),
      );
    }
    if (prefs.email !== false) tasks.push(sendEmail({ to: [user.email], template, vars }));
    if (prefs.whatsapp !== false && user.whatsappOptIn) tasks.push(sendWhatsapp({ to: user.phone, template, vars }));

    const results = await Promise.allSettled(tasks);
    for (const r of results) {
      if (r.status === 'rejected') logger.error({ err: r.reason, userId }, 'Notification channel failed');
    }
  } catch (err) {
    logger.error({ err, userId }, 'notifyUser failed');
  }
}
