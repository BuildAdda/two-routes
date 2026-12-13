import { Router } from 'express';
import { getSetting } from '@tworoutes/db';
import { env } from '../../config/env';
import { asyncHandler, ok } from '../../lib/http';

export const chatRestRouter = Router();

/** Widget config: what the 3 tabs (AI, Support, WhatsApp) need. */
chatRestRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const site = await getSetting('site');
    const wa = (site.whatsapp ?? '').replace(/[^\d]/g, '');
    ok(res, {
      aiEnabled: Boolean(env.ANTHROPIC_API_KEY),
      whatsappUrl: wa ? `https://wa.me/${wa}?text=${encodeURIComponent('Hi TwoRoutes, I need help')}` : null,
      supportEmail: site.supportEmail,
      socketPath: '/api/socket.io',
    });
  }),
);
