/* Validates the seed content and media before the API seed uses them.
 * Run from the code root:  npx tsx assets/tools/validate-content.ts
 * Exit code 1 when anything is wrong (each problem is listed). */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  MEDIA_FOLDERS,
  MEDIA_NAME_RX,
  POLICY_SLUGS,
  SYSTEM_PAGE_SLUGS,
  bannerSchema,
  blogPostSchema,
  brandingSchema,
  faqSchema,
  navigationSchema,
  storeSchema,
  storefrontPageSchema,
} from '@tworoutes/shared';

const here = dirname(fileURLToPath(import.meta.url));
const ASSETS = resolve(here, '..');
const MEDIA = resolve(ASSETS, 'media');
const CONTENT = resolve(ASSETS, '../apps/api/src/seed/content');
const MAX_BYTES = 250 * 1024;
const TEMPLATE_SUFFIX = ' | TwoRoutes'.length;

const errors: string[] = [];
const notes: string[] = [];
const fail = (where: string, msg: string) => errors.push(`✗ ${where}: ${msg}`);
const say = (msg: string) => process.stdout.write(`${msg}\n`);

function readJson(file: string): unknown {
  const path = resolve(CONTENT, file);
  if (!existsSync(path)) {
    fail(file, 'file is missing');
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    fail(file, `invalid JSON (${(err as Error).message})`);
    return undefined;
  }
}

function parse<T extends z.ZodTypeAny>(file: string, schema: T, data: unknown): z.infer<T> | undefined {
  const res = schema.safeParse(data);
  if (!res.success) {
    for (const issue of res.error.issues.slice(0, 20)) fail(file, `${issue.path.join('.') || '(root)'} — ${issue.message}`);
    return undefined;
  }
  return res.data;
}

// ---------- media manifest ----------
interface ManifestItem {
  folder: string;
  name: string;
  alt: string;
  width: number;
  height: number;
}
const manifestSchema = z.array(
  z.object({
    folder: z.enum(MEDIA_FOLDERS),
    name: z.string().regex(MEDIA_NAME_RX),
    alt: z.string().trim().min(3).max(160),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
);
const manifestPath = resolve(MEDIA, 'manifest.json');
let manifest: ManifestItem[] = [];
if (!existsSync(manifestPath)) fail('media/manifest.json', 'missing');
else {
  const res = manifestSchema.safeParse(JSON.parse(readFileSync(manifestPath, 'utf8')));
  if (!res.success) res.error.issues.slice(0, 20).forEach((i) => fail('media/manifest.json', `${i.path.join('.')} — ${i.message}`));
  else manifest = res.data;
}
const manifestKeys = new Set(manifest.map((m) => `${m.folder}/${m.name}`));
for (const m of manifest) {
  const where = `media/${m.folder}/${m.name}`;
  if (!m.name.startsWith(`${m.folder}-`)) fail(where, `name must start with "${m.folder}-"`);
  const path = resolve(MEDIA, m.folder, m.name);
  if (!existsSync(path)) {
    fail(where, 'file listed in manifest but missing on disk');
    continue;
  }
  const size = statSync(path).size;
  if (size > MAX_BYTES) fail(where, `${Math.round(size / 1024)} KB is over the 250 KB limit`);
}

/** Collect every "media:<folder>/<file>" string anywhere in a JSON value. */
function mediaRefs(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    for (const m of value.matchAll(/media:([a-z-]+\/[a-z0-9.-]+)/g)) out.push(m[1] as string);
  } else if (Array.isArray(value)) value.forEach((v) => mediaRefs(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => mediaRefs(v, out));
  return out;
}
const checkMedia = (file: string, data: unknown) => {
  for (const ref of mediaRefs(data)) if (!manifestKeys.has(ref)) fail(file, `image "media:${ref}" is not in media/manifest.json`);
};

// ---------- internal links ----------
const blogSlugs = new Set<string>();
const knownPaths = new Set<string>([
  '/',
  ...SYSTEM_PAGE_SLUGS.filter((s) => s !== 'home').map((s) => `/${s}`),
  ...POLICY_SLUGS.map((s) => `/${s}`),
  '/signup',
  '/login',
  '/forgot-password',
  '/account',
  '/account/ship',
]);
function checkLinks(where: string, html: string) {
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const href = (m[1] as string).split('#')[0] as string;
    if (!href.startsWith('/')) continue;
    if (href.startsWith('/blog/')) {
      if (!blogSlugs.has(href.slice(6))) fail(where, `link to unknown blog post ${href}`);
    } else if (!knownPaths.has(href)) fail(where, `link to unknown page ${href}`);
  }
  if (/<h1[\s>]/i.test(html)) fail(where, 'HTML must not contain <h1> (the page title is the only H1)');
  if (/<script|on\w+=/i.test(html)) fail(where, 'HTML contains scripts or event handlers');
}
function checkSeo(where: string, seo: { title?: string; description?: string } | undefined, absolute: boolean) {
  const title = seo?.title;
  const desc = seo?.description;
  if (!title) fail(where, 'missing seo.title');
  else {
    const full = absolute ? title.length : title.length + TEMPLATE_SUFFIX;
    if (full > 60) fail(where, `seo.title is ${full} chars with template (max 60): "${title}"`);
    if (!absolute && /TwoRoutes/.test(title)) fail(where, 'seo.title should not repeat "TwoRoutes" (template adds it)');
  }
  if (!desc) fail(where, 'missing seo.description');
  else if (desc.length > 155) fail(where, `seo.description is ${desc.length} chars (max 155)`);
  else if (desc.length < 70) notes.push(`${where}: seo.description is short (${desc.length} chars)`);
}

// ---------- blog (first, so page links can be checked) ----------
const blogRaw = readJson('blog.json');
const blog = parse('blog.json', z.array(blogPostSchema).min(6), blogRaw);
if (blog) {
  blog.forEach((p) => blogSlugs.add(p.slug));
  if (new Set(blog.map((p) => p.slug)).size !== blog.length) fail('blog.json', 'duplicate slugs');
}
if (blog) {
  for (const p of blog) {
    const where = `blog.json[${p.slug}]`;
    if (!p.published) fail(where, 'should be published');
    if (!p.coverImage?.startsWith('media:blog/')) fail(where, 'coverImage must be media:blog/<file>');
    checkSeo(where, p.seo, false);
    checkLinks(where, p.body);
  }
}
checkMedia('blog.json', blogRaw);

// ---------- pages ----------
const pagesRaw = readJson('pages.json');
const pages = parse('pages.json', z.array(storefrontPageSchema), pagesRaw);
if (pages) {
  const slugs = pages.map((p) => p.slug);
  if (new Set(slugs).size !== slugs.length) fail('pages.json', 'duplicate slugs');
  for (const s of SYSTEM_PAGE_SLUGS) {
    const p = pages.find((x) => x.slug === s);
    if (!p) fail('pages.json', `missing system page "${s}"`);
    else if (p.kind !== 'system') fail(`pages.json[${s}]`, 'kind must be "system"');
  }
  for (const s of POLICY_SLUGS) {
    const p = pages.find((x) => x.slug === s);
    if (!p) {
      fail('pages.json', `missing policy "${s}"`);
      continue;
    }
    const where = `pages.json[${s}]`;
    if (p.kind !== 'policy') fail(where, 'kind must be "policy"');
    if (p.blocks.length !== 1 || p.blocks[0]?.type !== 'richText') fail(where, 'policy must have exactly one richText block');
    if (p.version !== '1.0') fail(where, 'version must be "1.0"');
    if (!p.effectiveDate || p.effectiveDate.toISOString().slice(0, 10) !== '2026-12-07') fail(where, 'effectiveDate must be 2026-12-07');
  }
  for (const p of pages) {
    const where = `pages.json[${p.slug}]`;
    checkSeo(where, p.seo, p.slug === 'home');
    const ids = p.blocks.map((b) => b.id);
    if (new Set(ids).size !== ids.length) fail(where, 'duplicate block ids');
    // Count heading-1 candidates: only the first block may become the H1 (web renders page title otherwise).
    for (const b of p.blocks) {
      if (b.type === 'richText' || b.type === 'imageText') checkLinks(`${where}.${b.id}`, b.html);
      const links = [
        'cta' in b ? b.cta : undefined,
        'primaryCta' in b ? b.primaryCta : undefined,
        'secondaryCta' in b ? b.secondaryCta : undefined,
        ...(b.type === 'cards' ? b.items.map((i) => i.link) : []),
      ];
      for (const l of links) if (l) checkLinks(`${where}.${b.id}`, `href="${l.href}"`);
    }
  }
}
checkMedia('pages.json', pagesRaw);

// ---------- the rest ----------
const navRaw = readJson('navigation.json');
const nav = parse('navigation.json', navigationSchema, navRaw);
if (nav) {
  const all = [...nav.header, ...nav.mobileExtra, ...nav.footerColumns.flatMap((c) => c.links)];
  for (const l of all) checkLinks('navigation.json', `href="${l.href}"`);
  for (const s of POLICY_SLUGS) if (!all.some((l) => l.href === `/${s}`)) fail('navigation.json', `footer has no link to /${s}`);
}

const brandingRaw = readJson('branding.json');
const branding = parse('branding.json', brandingSchema, brandingRaw);
if (branding && branding.theme.key !== 'default') fail('branding.json', 'theme must be "default" in this wave');
checkMedia('branding.json', brandingRaw);

const faqs = parse('faqs.json', z.array(faqSchema).min(30), readJson('faqs.json'));
if (faqs && new Set(faqs.map((f) => f.question)).size !== faqs.length) fail('faqs.json', 'duplicate questions');
if (faqs && pages) {
  const cats = new Set(faqs.map((f) => f.category));
  for (const p of pages)
    for (const b of p.blocks)
      if (b.type === 'faqList') for (const c of b.categories) if (!cats.has(c)) fail(`pages.json[${p.slug}].${b.id}`, `FAQ category "${c}" has no FAQs`);
}

const stores = parse('stores.json', z.array(storeSchema).min(40), readJson('stores.json'));
if (stores) {
  if (stores.some((s) => s.logo)) fail('stores.json', 'logo must be left empty (no third-party logos)');
  if (new Set(stores.map((s) => s.name)).size !== stores.length) fail('stores.json', 'duplicate store names');
}

const bannersRaw = readJson('banners.json');
const banners = parse('banners.json', z.array(bannerSchema), bannersRaw);
if (banners) {
  const hero = banners.filter((b) => b.placement === 'home_hero').length;
  if (hero < 3 || hero > 4) fail('banners.json', `expected 3–4 home_hero banners, found ${hero}`);
  if (!banners.some((b) => b.placement === 'dashboard')) fail('banners.json', 'expected a dashboard banner');
  for (const b of banners) {
    if (!b.imageDesktop.startsWith('media:banners/') || !b.imageMobile.startsWith('media:banners/')) fail('banners.json', `"${b.title}" images must be media:banners/<file>`);
    if (b.ctaUrl) checkLinks(`banners.json[${b.title}]`, `href="${b.ctaUrl}"`);
  }
}
checkMedia('banners.json', bannersRaw);

// ---------- report ----------
say(`Content: ${pages?.length ?? 0} pages, ${blog?.length ?? 0} posts, ${faqs?.length ?? 0} FAQs, ${stores?.length ?? 0} stores, ${banners?.length ?? 0} banners; media manifest: ${manifest.length} files.`);
notes.forEach((n) => say(`  note: ${n}`));
if (errors.length) {
  errors.forEach((e) => console.error(e));
  console.error(`\n${errors.length} problem(s) found.`);
  process.exit(1);
}
say('✓ All seed content and media are valid.');
