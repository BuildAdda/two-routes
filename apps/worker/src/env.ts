import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGO_URI: z.string().min(1).default('mongodb://localhost:27017/tworoutes'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  STORAGE_DIR: z.string().min(1).default('./storage'),
  WEB_URL: z.string().url().default('http://localhost:3000'),

  // Email (Zoho / Google Workspace / AWS SES SMTP). Empty host = log emails to console.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('TwoRoutes <no-reply@tworoutes.in>'),

  // WhatsApp Cloud API (Meta). Empty token = log messages to console.
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_ID: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().default('v21.0'),
  WHATSAPP_USE_TEMPLATES: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  WHATSAPP_TEMPLATE_LANG: z.string().default('en'),

  FX_API_URL: z.string().url().default('https://open.er-api.com/v6/latest/USD'),
});

/** `KEY=` (empty) in .env / compose means "not set". */
const definedEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => typeof value === 'string' && value.trim() !== ''),
);
const parsed = schema.safeParse(definedEnv);
if (!parsed.success) {
  console.error('Invalid worker environment:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
export const env = parsed.data;
