import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { isDbReady } from '@tworoutes/db';
import { env } from './config/env';
import { ok } from './lib/http';
import { logger } from './lib/logger';
import { redis } from './lib/redis';
import { storageRoot } from './lib/storage';
import { optionalAuth, requireAuth, requireCustomer } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { apiLimiter } from './middleware/rateLimit';
import { adminRouter } from './modules/admin';
import { authRouter } from './modules/auth/auth.routes';
import { chatRestRouter } from './modules/chat/chat.routes';
import { accountRouter } from './modules/customer/account.routes';
import { recordsRouter } from './modules/customer/records.routes';
import { shipmentsRouter } from './modules/customer/shipments.routes';
import { supportRouter } from './modules/customer/support.routes';
import { paymentRouter, webhookRouter } from './modules/payments/payment.routes';
import { publicRouter } from './modules/public/public.routes';
import { whatsappWebhookRouter } from './modules/chat/whatsapp.routes';
import { mediaPublicRouter } from './modules/media/media.routes';

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: [env.WEB_URL, env.ADMIN_URL], credentials: true }));
  app.use(compression());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/api/health' } }));

  // Health check for Docker / load balancer.
  app.get('/api/health', async (_req, res) => {
    let redisOk = false;
    try {
      redisOk = (await redis.ping()) === 'PONG';
    } catch (err) {
      logger.warn({ err }, 'Health: Redis ping failed');
    }
    const healthy = isDbReady() && redisOk;
    res.status(healthy ? 200 : 503).json({ ok: healthy, data: { mongo: isDbReady(), redis: redisOk } });
  });

  // Webhooks read the raw body — must be mounted before express.json().
  app.use('/api/webhooks', webhookRouter);
  app.use('/api/webhooks/whatsapp', whatsappWebhookRouter);

  // Image library stream (before the API rate limit: a page can load many images).
  app.use('/api/media', mediaPublicRouter);

  // 2 MB: long policy pages are sent as HTML inside page blocks.
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/api/uploads', express.static(path.join(storageRoot, 'public'), { maxAge: '30d', immutable: true, index: false }));
  app.use('/api', apiLimiter);

  app.use('/api/public', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/chat', optionalAuth, chatRestRouter);
  app.use('/api/me', requireAuth, requireCustomer, accountRouter, shipmentsRouter, supportRouter, recordsRouter);
  app.use('/api/admin', requireAuth, adminRouter);

  app.get('/api', (_req, res) => ok(res, { name: 'TwoRoutes API', version: '1.0.0' }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
