/* Seeds a fresh database: owner account, sample rate card, shipping lanes, media library,
 * storefront pages / navigation / branding and placeholder content.
 * Safe to run more than once: existing records are kept (insert-only upserts by unique key).
 * Usage: npm run seed                    (owner + lanes + media + content)
 *        npm run seed -- --demo          (also a demo customer with parcels, local testing only)
 *        npm run seed -- --force-content (overwrite pages / navigation / branding from seed JSON) */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  Address,
  Banner,
  BlogPost,
  DEFAULT_TEMPLATES,
  Faq,
  LaneCountry,
  MediaAsset,
  Parcel,
  ProhibitedItem,
  RateCard,
  Setting,
  Store,
  StorefrontPage,
  Template,
  User,
  connectDb,
  disconnectDb,
  mongoose,
  nextSequence,
  setSetting,
} from '@tworoutes/db';
import {
  MEDIA_FOLDERS,
  MEDIA_NAME_RX,
  POLICY_SLUGS,
  REVALIDATE_TAGS,
  SAMPLE_RATE_CARD,
  SUITE_PREFIX,
  bannerSchema,
  blogPostSchema,
  brandingSchema,
  buildSeedLanes,
  faqSchema,
  navigationSchema,
  storeSchema,
  storefrontPageSchema,
  type MediaFolder,
  type StorefrontPageInput,
} from '@tworoutes/shared';
import { z } from 'zod';
import { env, isProd } from './config/env';
import { logger } from './lib/logger';
import { deleteAsset, extOf, getMediaProvider, updateAsset, uploadAsset } from './lib/media';
import { bust, queueConnection, redis } from './lib/redis';
import { revalidate } from './lib/revalidate';
import { sanitizePage, sanitizeRichHtml } from './lib/sanitize';
import { resolveMediaRefs, type MediaRefTarget } from './lib/seedRefs';

const FORCE_CONTENT = process.argv.includes('--force-content');
/** Re-upload asset files whose bytes changed (e.g. new artwork) and point every reference at the new image. */
const REFRESH_MEDIA = process.argv.includes('--refresh-media');

const FAQS = [
  ['Getting started', 'How does TwoRoutes work?', 'Sign up free, copy your personal Indian address with your Suite ID, shop at any Indian store, and we ship your parcels to you abroad.'],
  ['Getting started', 'What is a Suite ID?', 'A unique code (like TR10001) added to your Indian address so our warehouse knows the parcel is yours.'],
  ['Shipping', 'How long does shipping take?', 'Express 4–6 days, Standard 7–10 days and Economy 12–15 days after the parcel leaves our warehouse.'],
  ['Shipping', 'Can you combine several parcels?', 'Yes. Select parcels in your locker and create one shipment. Combining usually saves a lot on shipping.'],
  ['Pricing', 'How is the price calculated?', 'We charge the higher of actual weight and volumetric weight (L × W × H ÷ 5000), rounded up to the next 0.5 kg, plus fuel surcharge, handling and GST. Try the Rates & Calculator page.'],
  ['Pricing', 'Can I pay in US dollars?', 'Yes. Switch prices between ₹ and $ anywhere on the site. Tap the ⓘ icon to see the live exchange rate.'],
  ['Customs', 'Who pays customs duty?', 'Duties and taxes in your country are paid by the receiver. We show an estimate before you pay.'],
  ['Storage', 'How long can parcels stay in my locker?', 'Free for 30 days. After that a small daily storage fee applies.'],
  ['Account', 'How do I download my old records?', 'Open Records & Downloads in your account. Records stay for 60 days, then you get notices and a final 7-day window to download.'],
];

const STORES = [
  ['Amazon India', 'https://www.amazon.in', 'Marketplace'],
  ['Flipkart', 'https://www.flipkart.com', 'Marketplace'],
  ['Myntra', 'https://www.myntra.com', 'Fashion'],
  ['Nykaa', 'https://www.nykaa.com', 'Beauty'],
  ['FabIndia', 'https://www.fabindia.com', 'Fashion'],
  ['Tanishq', 'https://www.tanishq.co.in', 'Jewellery'],
  ['Haldiram’s', 'https://www.haldirams.com', 'Food'],
  ['Croma', 'https://www.croma.com', 'Electronics'],
];

const PROHIBITED: { name: string; keywords: string[]; countries: string[]; level: 'block' | 'warn' }[] = [
  { name: 'Lithium batteries (loose)', keywords: ['power bank', 'loose battery', 'lithium cell'], countries: ['*'], level: 'block' },
  { name: 'Flammable liquids', keywords: ['perfume spray', 'nail polish remover', 'lighter fluid', 'kerosene'], countries: ['*'], level: 'block' },
  { name: 'Weapons and replicas', keywords: ['knife', 'sword', 'gun', 'ammunition'], countries: ['*'], level: 'block' },
  { name: 'Currency and gold bullion', keywords: ['cash', 'currency notes', 'gold bar', 'gold coin'], countries: ['*'], level: 'block' },
  { name: 'Meat and dairy products', keywords: ['ghee', 'meat', 'cheese', 'paneer'], countries: ['US', 'AU', 'NZ', 'CA'], level: 'block' },
  { name: 'Ayurvedic medicines', keywords: ['ayurvedic', 'medicine', 'tablet', 'capsule'], countries: ['*'], level: 'warn' },
  { name: 'Seeds and plants', keywords: ['seed', 'plant', 'soil'], countries: ['US', 'AU', 'NZ'], level: 'block' },
];

const DRAFT = '<p><em>Draft text. Replace with the client-approved version in Admin → Website Pages & Policies.</em></p>';

/** Minimal pages so the site works when the content JSON is not there yet. */
const FALLBACK_PAGES: unknown[] = [
  {
    slug: 'home',
    kind: 'system',
    title: 'Shop from India, ship worldwide',
    blocks: [
      {
        id: 'hero',
        type: 'hero',
        eyebrow: 'Your Indian address',
        heading: 'Shop from any Indian store. We ship it to you.',
        text: 'Get a free Indian address, combine parcels and save on international shipping.',
        primaryCta: { label: 'Get my free address', href: '/signup' },
        secondaryCta: { label: 'Check rates', href: '/rates' },
        tone: 'dark',
      },
      { id: 'calc', type: 'calculator', heading: 'Estimate your shipping cost', compact: false },
      {
        id: 'steps',
        type: 'steps',
        heading: 'How it works',
        layout: 'grid',
        items: [
          { title: 'Sign up free', text: 'Get your personal Indian address with a Suite ID.' },
          { title: 'Shop in India', text: 'Use your address at any Indian online store.' },
          { title: 'We ship to you', text: 'Combine parcels in your locker and ship worldwide.' },
        ],
        howToSchema: true,
      },
    ],
    seo: { title: 'Shop India, ship worldwide', noIndex: false },
  },
  {
    slug: 'privacy',
    kind: 'policy',
    title: 'Privacy Policy',
    version: '1',
    blocks: [
      {
        id: 'body',
        type: 'richText',
        html: `${DRAFT}<h2>What we collect</h2><p>Name, email, phone, delivery addresses, parcel details, payment records and support conversations.</p><h2>Why</h2><p>To receive and ship your parcels, take payments, send alerts and give support.</p><h2>Your rights (DPDP Act 2023)</h2><p>You can ask to see, correct or delete your data by writing to our support email.</p>`,
      },
    ],
    seo: { noIndex: false },
  },
  {
    slug: 'terms',
    kind: 'policy',
    title: 'Terms & Conditions',
    version: '1',
    blocks: [
      {
        id: 'body',
        type: 'richText',
        html: `${DRAFT}<h2>1. Our service</h2><p>TwoRoutes gives you a personal Indian address so you can shop from Indian stores. We receive, store, combine and ship your parcels abroad.</p><h2>2. Prohibited items</h2><p>Items on our Prohibited Items list will not be shipped.</p><h2>3. Customs and duties</h2><p>Duties and taxes in the destination country are paid by the receiver.</p>`,
      },
    ],
    seo: { noIndex: false },
  },
];

// ---------------- helpers ----------------
async function upsert<T>(label: string, items: T[], run: (item: T) => Promise<unknown>) {
  const results = await Promise.allSettled(items.map(run));
  const failed = results.filter((r) => r.status === 'rejected');
  for (const f of failed) logger.error({ err: (f as PromiseRejectedResult).reason }, `Seed ${label} failed`);
  logger.info(`${label}: ${items.length - failed.length}/${items.length}`);
}

function firstExisting(candidates: (string | undefined)[]): string | null {
  for (const c of candidates) if (c && existsSync(c)) return path.resolve(c);
  return null;
}

const assetsDir = () =>
  firstExisting([env.SEED_ASSETS_DIR, path.resolve(process.cwd(), 'assets/media'), path.resolve(process.cwd(), '../../assets/media')]);
const contentDir = () =>
  firstExisting([env.SEED_CONTENT_DIR, path.resolve(process.cwd(), 'src/seed/content'), path.resolve(process.cwd(), 'apps/api/src/seed/content')]);

async function readJson(dir: string | null, file: string): Promise<unknown | undefined> {
  if (!dir) return undefined;
  const full = path.join(dir, file);
  if (!existsSync(full)) return undefined;
  try {
    return JSON.parse(await readFile(full, 'utf8')) as unknown;
  } catch (err) {
    logger.error({ err, file: full }, 'Seed content file is not valid JSON — skipped');
    return undefined;
  }
}

/** Validates each item; logs exactly which one failed and why. */
function validItems<S extends z.ZodTypeAny>(label: string, raw: unknown, schema: S, key: (item: Record<string, unknown>, i: number) => string): z.infer<S>[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    logger.error(`${label}: expected a JSON array — skipped`);
    return [];
  }
  const out: z.infer<S>[] = [];
  raw.forEach((item, i) => {
    const parsed = schema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
    else {
      const issue = parsed.error.issues[0];
      logger.error(`${label}[${i}] "${key((item ?? {}) as Record<string, unknown>, i)}" invalid at ${issue?.path.join('.') || '(root)'}: ${issue?.message ?? 'invalid'}`);
    }
  });
  return out;
}

// ---------------- owner / demo ----------------
async function seedOwner() {
  const exists = await User.findOne({ email: env.SEED_OWNER_EMAIL }).lean();
  if (exists) return logger.info(`Owner exists: ${env.SEED_OWNER_EMAIL}`);
  await User.create({
    name: 'TwoRoutes Owner',
    email: env.SEED_OWNER_EMAIL,
    phone: '+910000000001',
    role: 'owner',
    passwordHash: await bcrypt.hash(env.SEED_OWNER_PASSWORD, 12),
    emailVerified: true,
  });
  logger.info(`Owner created: ${env.SEED_OWNER_EMAIL} (change the password after first login)`);
}

async function seedDemoCustomer() {
  const email = 'demo@tworoutes.in';
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: 'Demo Customer',
      email,
      phone: '+15550000001',
      role: 'customer',
      suiteId: `${SUITE_PREFIX}${await nextSequence('suite', 10000)}`,
      passwordHash: await bcrypt.hash('Demo12345', 12),
      emailVerified: true,
      walletBalanceINR: 5000,
      currency: 'USD',
      consentAt: new Date(),
    });
    await Address.create({
      user: user._id,
      label: 'Home',
      fullName: 'Demo Customer',
      phone: '+1 555 000 0001',
      line1: '350 Fifth Avenue',
      city: 'New York',
      state: 'NY',
      postalCode: '10118',
      country: 'US',
      isDefault: true,
    });
  }
  const now = Date.now();
  const parcels = [
    { trackingNumber: 'DEMO-AMZ-001', store: 'Amazon India', description: 'Cotton kurta set', weightKg: 0.8, lengthCm: 30, widthCm: 25, heightCm: 6 },
    { trackingNumber: 'DEMO-NYK-002', store: 'Nykaa', description: 'Skin care kit', weightKg: 1.0, lengthCm: 20, widthCm: 15, heightCm: 12 },
  ];
  await upsert('demo parcels', parcels, (p) =>
    Parcel.updateOne(
      { trackingNumber: p.trackingNumber },
      { $setOnInsert: { ...p, user: user._id, suiteId: user.suiteId, status: 'in_locker', originCountry: 'IN', receivedAt: new Date(now - 3 * 86400000), photos: [] } },
      { upsert: true },
    ),
  );
  logger.info(`Demo customer: ${email} / Demo12345 (Suite ${user.suiteId})`);
}

// ---------------- rate card + lanes (v2.2 migration) ----------------
async function seedRateCardAndLanes() {
  const cards = RateCard.collection;
  if ((await cards.countDocuments()) === 0) {
    await RateCard.create({ name: 'Sample rate card (replace with client data)', active: true, config: SAMPLE_RATE_CARD });
    logger.info('Sample rate card created');
  }
  // v2.1 had one card per route; keep the newest IN_TO_WORLD (or newest) card active, drop the route field.
  const active = await cards.find({ active: true }).sort({ updatedAt: -1 }).toArray();
  if (active.length > 1) {
    const keep = active.find((c) => c.route === 'IN_TO_WORLD') ?? active[0];
    await cards.updateMany({ active: true, _id: { $ne: keep?._id } }, { $set: { active: false } });
    logger.info('Rate cards: kept one active card (routes removed in v2.2)');
  }
  await cards.updateMany({ route: { $exists: true } }, { $unset: { route: '' } });

  // Lanes: insert-only, so owner edits are never overwritten. Zones from the old card win.
  const card = await cards.findOne({ active: true }, { sort: { updatedAt: -1 } });
  const oldZones = ((card?.config as { countryZones?: Record<string, string> } | undefined)?.countryZones ?? {}) as Record<string, string>;
  const lanes = buildSeedLanes(Object.fromEntries(Object.entries(oldZones).filter(([code, zone]) => code !== 'IN' && zone && zone !== 'DOM')));
  const result = await LaneCountry.bulkWrite(
    lanes.map((lane) => ({ updateOne: { filter: { code: lane.code }, update: { $setOnInsert: lane }, upsert: true } })),
    { ordered: false },
  );
  logger.info(`Shipping lanes: ${result.upsertedCount} added, ${lanes.length - result.upsertedCount} kept`);

  // Shipments/parcels: the old "route" becomes originCountry (India).
  const raw = mongoose.connection.db;
  if (raw) {
    await raw.collection('shipments').updateMany({ originCountry: { $exists: false } }, { $set: { originCountry: 'IN' }, $unset: { route: '' } });
    await raw.collection('parcels').updateMany({ route: { $exists: true } }, { $set: { originCountry: 'IN' }, $unset: { route: '' } });
  }
}

// ---------------- media ----------------
interface ManifestEntry {
  folder: string;
  name: string;
  alt: string;
  width?: number;
  height?: number;
}

async function listAssetFiles(dir: string): Promise<{ folder: MediaFolder; name: string }[]> {
  const out: { folder: MediaFolder; name: string }[] = [];
  for (const folder of MEDIA_FOLDERS) {
    const sub = path.join(dir, folder);
    if (!existsSync(sub)) continue;
    // eslint-disable-next-line no-await-in-loop
    for (const name of await readdir(sub)) if (MEDIA_NAME_RX.test(name)) out.push({ folder, name });
  }
  return out;
}

/** Uploads code/assets/media/** through the media provider; returns "folder/name" → URL map. */
async function seedMedia(): Promise<Map<string, MediaRefTarget>> {
  const refs = new Map<string, MediaRefTarget>();
  const dir = assetsDir();
  const provider = getMediaProvider();
  if (!dir) {
    logger.warn('No assets/media folder found — media library not seeded (set SEED_ASSETS_DIR)');
  } else {
    const manifestRaw = await readJson(dir, 'manifest.json');
    const manifest = new Map<string, ManifestEntry>();
    for (const m of Array.isArray(manifestRaw) ? (manifestRaw as ManifestEntry[]) : []) {
      if (m && typeof m.folder === 'string' && typeof m.name === 'string') manifest.set(`${m.folder}/${m.name}`.toLowerCase(), m);
    }
    const files = await listAssetFiles(dir);
    const existing = await MediaAsset.find().select('folder name checksum alt').lean();
    const have = new Set(existing.map((e) => `${e.folder}/${e.name}`));
    const byKey = new Map(existing.map((e) => [`${e.folder}/${e.name}`, e]));
    let added = 0;
    let failed = 0;
    let replaced = 0;
    if (REFRESH_MEDIA) {
      for (const f of files) {
        const key = `${f.folder}/${f.name}`;
        const old = byKey.get(key);
        if (!old) continue;
        try {
          // eslint-disable-next-line no-await-in-loop
          const buffer = await readFile(path.join(dir, f.folder, f.name));
          if (old.checksum && old.checksum === createHash('md5').update(buffer).digest('hex')) continue;
          const alt = manifest.get(key)?.alt?.trim() || old.alt;
          // eslint-disable-next-line no-await-in-loop
          await replaceAsset(String(old._id), old.alt, { buffer, folder: f.folder, name: f.name, alt });
          replaced += 1;
        } catch (err) {
          failed += 1;
          logger.error({ err }, `Media refresh failed: ${key}`);
        }
      }
    }
    // Sequential: Drive folder creation + rate limits; also keeps the log readable.
    for (const f of files) {
      const key = `${f.folder}/${f.name}`;
      if (have.has(key)) continue;
      const entry = manifest.get(key);
      if (!entry) logger.warn(`Media ${key} is not in manifest.json — alt text derived from the file name`);
      const alt = entry?.alt?.trim() || f.name.replace(/\.[a-z0-9]+$/, '').replace(/-/g, ' ');
      try {
        // eslint-disable-next-line no-await-in-loop
        const buffer = await readFile(path.join(dir, f.folder, f.name));
        // eslint-disable-next-line no-await-in-loop
        await uploadAsset({ buffer, originalName: f.name, folder: f.folder, alt: alt.length >= 3 ? alt : `${alt} image`, name: f.name, convert: false });
        added += 1;
      } catch (err) {
        failed += 1;
        logger.error({ err }, `Media upload failed: ${key}`);
      }
    }
    for (const key of manifest.keys()) {
      if (!files.some((f) => `${f.folder}/${f.name}` === key)) logger.warn(`manifest.json lists ${key} but the file is missing`);
    }
    logger.info(`Media (${provider.kind}): ${added} uploaded, ${replaced} replaced, ${failed} failed, ${files.length - added - failed} already in the library`);
  }
  const assets = await MediaAsset.find().select('folder name url alt width height').lean();
  for (const a of assets) {
    refs.set(`${a.folder}/${a.name}`, { url: a.url, mediaId: String(a._id), alt: a.alt, width: a.width ?? undefined, height: a.height ?? undefined });
  }
  return refs;
}

/**
 * Swaps an image for new bytes under the same name. Media URLs are cached forever per id, so the new file gets a
 * new id: the old asset is renamed out of the way, the new one uploaded, every reference (pages, banners, blog,
 * stores, settings — URL, mediaId and the old alt text) moved to it, then the old file removed.
 */
async function replaceAsset(oldId: string, oldAlt: string, next: { buffer: Buffer; folder: MediaFolder; name: string; alt: string }) {
  const ext = extOf(next.name);
  const tempName = `${next.name.slice(0, -(ext.length + 1))}-replaced-${Date.now()}.${ext}`;
  const oldAsset = await updateAsset(oldId, { name: tempName });
  let fresh;
  try {
    fresh = await uploadAsset({ buffer: next.buffer, folder: next.folder, name: next.name, alt: next.alt, originalName: next.name, convert: false });
  } catch (err) {
    // Put the old name back so the library is unchanged.
    await updateAsset(oldId, { name: next.name }).catch((undoErr: unknown) => logger.error({ err: undoErr }, `Could not restore ${next.name}`));
    throw err;
  }
  const swaps: [string, string][] = [
    [`/api/media/${oldAsset.driveFileId}`, `/api/media/${fresh.driveFileId}`],
    [oldId, fresh.id],
  ];
  if (oldAlt && oldAlt !== next.alt) swaps.push([JSON.stringify(oldAlt).slice(1, -1), JSON.stringify(next.alt).slice(1, -1)]);
  const swap = <T>(value: T): T => {
    const before = JSON.stringify(value ?? null);
    const after = swaps.reduce((t, [a, b]) => t.split(a).join(b), before);
    return (after === before ? value : JSON.parse(after)) as T;
  };
  const rewrite = async (label: string, docs: { _id: unknown }[], fields: string[], save: (id: unknown, set: Record<string, unknown>) => Promise<unknown>) => {
    for (const doc of docs) {
      const set: Record<string, unknown> = {};
      for (const field of fields) {
        const value = (doc as Record<string, unknown>)[field];
        const changed = swap(value);
        if (changed !== value) set[field] = changed;
      }
      if (Object.keys(set).length === 0) continue;
      try {
        // eslint-disable-next-line no-await-in-loop
        await save(doc._id, set);
      } catch (err) {
        logger.error({ err }, `Could not move ${label} ${String(doc._id)} to the new ${next.name}`);
      }
    }
  };
  await rewrite('page', await StorefrontPage.find().select('heroImage blocks seo').lean(), ['heroImage', 'blocks', 'seo'], (id, set) =>
    StorefrontPage.updateOne({ _id: id }, { $set: set }),
  );
  await rewrite('banner', await Banner.find().select('imageDesktop imageMobile imageAlt').lean(), ['imageDesktop', 'imageMobile', 'imageAlt'], (id, set) =>
    Banner.updateOne({ _id: id }, { $set: set }),
  );
  await rewrite('blog post', await BlogPost.find().select('coverImage coverAlt body').lean(), ['coverImage', 'coverAlt', 'body'], (id, set) =>
    BlogPost.updateOne({ _id: id }, { $set: set }),
  );
  await rewrite('store', await Store.find().select('logo').lean(), ['logo'], (id, set) => Store.updateOne({ _id: id }, { $set: set }));
  await rewrite('setting', await Setting.find({ key: { $in: ['navigation', 'branding', 'site'] } }).select('value').lean(), ['value'], (id, set) =>
    Setting.updateOne({ _id: id }, { $set: set }),
  );
  await deleteAsset(oldId, true);
  logger.info(`Replaced image ${next.folder}/${next.name}`);
}

// ---------------- storefront content ----------------
async function seedContent(refs: Map<string, MediaRefTarget>) {
  const dir = contentDir();
  if (!dir) logger.warn('No seed content folder (apps/api/src/seed/content) — using built-in minimal content');
  const missing = new Set<string>();
  const load = async (file: string) => {
    const raw = await readJson(dir, file);
    return raw === undefined ? undefined : resolveMediaRefs(raw, refs, missing);
  };

  // Pages
  const pages = validItems('pages.json', await load('pages.json'), storefrontPageSchema, (p, i) => String(p.slug ?? i));
  await upsert('storefront pages (seed JSON)', pages, (p) => {
    const page = sanitizePage(p as StorefrontPageInput);
    return StorefrontPage.updateOne({ slug: page.slug }, FORCE_CONTENT ? { $set: page } : { $setOnInsert: page }, { upsert: true });
  });

  // v2.1 CmsPage rows (raw collection; the model was removed) → policy / system pages, only for missing slugs.
  const raw = mongoose.connection.db;
  if (raw) {
    const old = await raw.collection('cmspages').find().toArray();
    const migrated = old.filter((o) => typeof o.slug === 'string' && typeof o.title === 'string');
    await upsert('migrated v2.1 pages', migrated, async (o) => {
      const slug = String(o.slug);
      const kind = (POLICY_SLUGS as readonly string[]).includes(slug) || /policy|terms|privacy/.test(slug) ? 'policy' : slug === 'about' ? 'system' : 'custom';
      const parsed = storefrontPageSchema.safeParse({
        slug,
        kind,
        title: o.title,
        blocks: [{ id: 'body', type: 'richText', html: sanitizeRichHtml(String(o.body ?? '')) }],
        seo: { title: o.seo?.title || undefined, description: o.seo?.description || undefined },
        published: o.published !== false,
        version: kind === 'policy' ? '1' : undefined,
      });
      if (!parsed.success) {
        logger.error(`Old page "${slug}" could not be migrated: ${parsed.error.issues[0]?.message ?? 'invalid'}`);
        return;
      }
      await StorefrontPage.updateOne({ slug }, { $setOnInsert: parsed.data }, { upsert: true });
    });
  }

  // Minimal fallback pages (only if still missing).
  const fallback = validItems('fallback pages', FALLBACK_PAGES, storefrontPageSchema, (p, i) => String(p.slug ?? i));
  await upsert('fallback pages', fallback, (p) => StorefrontPage.updateOne({ slug: p.slug }, { $setOnInsert: sanitizePage(p as StorefrontPageInput) }, { upsert: true }));

  // Navigation + branding (only when not set yet, unless --force-content)
  for (const [key, schema, file] of [
    ['navigation', navigationSchema, 'navigation.json'],
    ['branding', brandingSchema, 'branding.json'],
  ] as const) {
    // eslint-disable-next-line no-await-in-loop
    const value = await load(file);
    if (value === undefined) continue;
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      logger.error(`${file} invalid at ${issue?.path.join('.') || '(root)'}: ${issue?.message ?? 'invalid'}`);
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    if (FORCE_CONTENT || !(await Setting.exists({ key }))) {
      // eslint-disable-next-line no-await-in-loop
      await setSetting(key, parsed.data);
      logger.info(`${key} saved from ${file}`);
    }
  }

  // FAQs
  const faqJson = await load('faqs.json');
  const faqs = faqJson === undefined
    ? FAQS.map(([category, question, answer]): z.infer<typeof faqSchema> => ({ category: category ?? '', question: question ?? '', answer: answer ?? '', order: 0, published: true }))
    : validItems('faqs.json', faqJson, faqSchema, (f, i) => String(f.question ?? i));
  await upsert('faqs', faqs, (f) => Faq.updateOne({ question: f.question }, { $setOnInsert: f }, { upsert: true }));

  // Stores (adds a logo to existing stores that have none)
  const storeJson = await load('stores.json');
  const stores = storeJson === undefined
    ? STORES.map(([name, url, category]): z.infer<typeof storeSchema> => ({ name: name ?? '', url: url ?? '', category: category ?? '', order: 0, published: true }))
    : validItems('stores.json', storeJson, storeSchema, (s, i) => String(s.name ?? i));
  await upsert('stores', stores, async (s) => {
    await Store.updateOne({ name: s.name }, { $setOnInsert: s }, { upsert: true });
    if (s.logo) await Store.updateOne({ name: s.name, $or: [{ logo: null }, { logo: '' }] }, { $set: { logo: s.logo } });
  });

  // Blog
  const blog = validItems('blog.json', await load('blog.json'), blogPostSchema, (b, i) => String(b.slug ?? i));
  await upsert('blog posts', blog, (b) =>
    BlogPost.updateOne(
      { slug: b.slug },
      { $setOnInsert: { ...b, body: sanitizeRichHtml(b.body), ...(b.published ? { publishedAt: new Date() } : {}) } },
      { upsert: true },
    ),
  );
  if (blog.length === 0 && (await BlogPost.countDocuments()) === 0) {
    await BlogPost.create({
      slug: 'how-to-ship-from-india-to-usa',
      title: 'How to ship from India to the USA: a simple guide',
      excerpt: 'Everything you need to know about buying from Indian stores and getting it delivered to the USA.',
      body: '<p>Sign up, copy your TwoRoutes address, shop, and ship. This placeholder article will be replaced with real content.</p>',
      category: 'Guides',
      tags: ['usa', 'shipping'],
      published: true,
      publishedAt: new Date(),
    });
  }

  // Banners: replace the v2.1 SVG placeholders once real banners exist.
  const banners = validItems('banners.json', await load('banners.json'), bannerSchema, (b, i) => String(b.title ?? i));
  if (banners.length > 0) {
    const removed = await Banner.deleteMany({ imageDesktop: { $regex: '^/banners/hero-' } });
    if (removed.deletedCount) logger.info(`Removed ${removed.deletedCount} placeholder banners`);
    await upsert('banners', banners, (b) => Banner.updateOne({ title: b.title, placement: b.placement }, { $setOnInsert: b }, { upsert: true }));
  } else if ((await Banner.countDocuments()) === 0) {
    await Banner.create({
      title: 'Shop India. Ship worldwide.',
      subtitle: 'Your own Indian address. Save by combining parcels.',
      ctaText: 'Get my free address',
      ctaUrl: '/signup',
      imageDesktop: '/banners/hero-1-desktop.svg',
      imageMobile: '/banners/hero-1-mobile.svg',
      placement: 'home_hero',
      order: 0,
    });
  }

  if (missing.size > 0) logger.error(`Seed content references images that are not in the media library: ${[...missing].join(', ')}`);
}

async function main() {
  await connectDb(env.MONGO_URI, (m) => logger.info(m));
  await seedOwner();
  await seedRateCardAndLanes();

  await upsert('prohibited items', PROHIBITED, (p) => ProhibitedItem.updateOne({ name: p.name }, { $setOnInsert: p }, { upsert: true }));
  await upsert('templates', DEFAULT_TEMPLATES, (t) =>
    Template.updateOne({ key: t.key, channel: t.channel }, { $setOnInsert: { ...t, active: true } }, { upsert: true }),
  );

  const refs = await seedMedia();
  await seedContent(refs);

  if (process.argv.includes('--demo')) {
    if (isProd) logger.warn('Skipping demo data in production');
    else await seedDemoCustomer();
  }

  // Running API + website should pick up the new data immediately.
  await bust('cache:*');
  await revalidate([...REVALIDATE_TAGS]);
  logger.info('Seed complete');
}

async function shutdown(code: number) {
  await disconnectDb().catch((err: unknown) => logger.error({ err }, 'Mongo disconnect failed'));
  await Promise.allSettled([redis.quit(), queueConnection.quit()]);
  process.exit(code);
}

main()
  .then(() => shutdown(0))
  .catch(async (err: unknown) => {
    logger.fatal({ err }, 'Seed failed');
    await shutdown(1);
  });
