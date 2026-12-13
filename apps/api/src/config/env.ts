import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGO_URI: z.string().min(1).default('mongodb://localhost:27017/tworoutes'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  SESSION_DAYS: z.coerce.number().int().min(1).max(60).default(7),
  COOKIE_SECURE: bool,
  WEB_URL: z.string().url().default('http://localhost:3000'),
  ADMIN_URL: z.string().url().default('http://localhost:3001'),
  API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
  STORAGE_DIR: z.string().default('./storage'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  PAYMENT_MODE: z.enum(['mock', 'live']).default('mock'),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),

  WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().optional(),

  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default('claude-opus-5-5'),

  // ---------- v2.2: web cache revalidation ----------
  /** Shared secret for POST WEB_URL/api/revalidate. Empty = revalidation disabled (web uses its own TTL). */
  REVALIDATE_SECRET: z.string().optional(),
  /** Server-to-server URL of the web app (Docker: http://web:3000). Defaults to WEB_URL. */
  WEB_INTERNAL_URL: z.string().url().optional(),

  // ---------- v2.2: Google Drive media library ----------
  /** OAuth mode (personal Gmail / Workspace user): client + refresh token of the owner's account. */
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  GOOGLE_OAUTH_REFRESH_TOKEN: z.string().optional(),
  /** Service-account mode (Shared Drives only — service accounts have no My Drive quota). */
  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  /** PEM key; literal \n sequences are converted to new lines. */
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: z.string().optional(),
  /** Drive folder that holds the media sub-folders (brand, home, banners ...). */
  GOOGLE_DRIVE_ROOT_FOLDER_ID: z.string().optional(),
  /** Max image upload size in MB. */
  MEDIA_MAX_MB: z.coerce.number().min(1).max(50).default(8),
  /** Convert JPG/PNG uploads to WebP with sharp (when sharp is available). */
  MEDIA_CONVERT_WEBP: bool,
  /** Disk cache for streamed Drive images. Default: <STORAGE_DIR>/cache/media */
  MEDIA_CACHE_DIR: z.string().optional(),

  // ---------- Seed ----------
  /** Folder with seed images (default: <repo>/assets/media). */
  SEED_ASSETS_DIR: z.string().optional(),
  /** Folder with seed content JSON (default: apps/api/src/seed/content). */
  SEED_CONTENT_DIR: z.string().optional(),

  SEED_OWNER_EMAIL: z.string().email().default('owner@tworoutes.in'),
  SEED_OWNER_PASSWORD: z.string().min(8).default('ChangeMe123'),
});

/** `KEY=` (empty) in .env / compose means "not set" — otherwise `.url().optional()` rejects ''. */
function withoutEmpty(source: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === 'string' && value.trim() !== '') out[key] = value;
  }
  return out;
}

export type Env = z.infer<typeof schema>;

function load(): Env {
  const parsed = schema.safeParse(withoutEmpty(process.env));
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    // The logger may itself depend on env, so report directly on stderr.
    console.error(`Invalid environment variables:\n${problems}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = load();
export const isProd = env.NODE_ENV === 'production';
export const isMockPayments = env.PAYMENT_MODE === 'mock';
