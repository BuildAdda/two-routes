// TwoRoutes v2.2 end-to-end API test, run against the Docker stack through nginx.
//
//   docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build api worker admin nginx
//   docker compose -f docker-compose.yml -f docker-compose.local.yml exec api node dist/seed.js
//   node apps/api/scripts/e2e-v22.mjs            (from the repo root)
//
// Env (optional): E2E_WEB (default http://localhost), E2E_ADMIN (default http://localhost:8081),
//   E2E_ENV_FILE (default <repo>/.env, for SEED_OWNER_EMAIL / SEED_OWNER_PASSWORD),
//   E2E_COMPOSE (default "docker compose -f docker-compose.yml -f docker-compose.local.yml"),
//   E2E_KEEP_LIMITS=1 to NOT clear the auth/otp rate-limit keys in Redis before the run.
// Everything the test changes (terms version, price rules, lanes, branding) is put back at the end.
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import JSZip from 'jszip';
import PDFDocument from 'pdfkit';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const WEB = process.env.E2E_WEB ?? 'http://localhost';
const ADMIN = process.env.E2E_ADMIN ?? 'http://localhost:8081';
const COMPOSE = process.env.E2E_COMPOSE ?? 'docker compose -f docker-compose.yml -f docker-compose.local.yml';
const envText = fs.readFileSync(process.env.E2E_ENV_FILE ?? path.join(ROOT, '.env'), 'utf8');
const envVal = (k) => (envText.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim();
const OWNER = { identifier: envVal('SEED_OWNER_EMAIL') || 'owner@tworoutes.in', password: envVal('SEED_OWNER_PASSWORD') || 'ChangeMe123' };

// ---------------------------------------------------------------- harness
const results = [];
let failed = 0;
let section = '';
function check(name, cond, detail = '') {
  results.push({ section, name, pass: Boolean(cond) });
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? `  -> ${detail}` : ''}`);
}
function head(title) {
  section = title;
  console.log(`\n== ${title}`);
}
const msg = (r) => `${r.status} ${JSON.stringify(r.json ?? r.text ?? '')?.slice(0, 400)}`;
const uid = Date.now().toString().slice(-7);
const idOf = (d) => d?.id ?? d?._id;

class Client {
  constructor(base, ua = 'tworoutes-e2e/2.2') {
    this.base = base;
    this.ua = ua;
    this.cookies = {};
  }
  async req(method, p, body, { raw = false, form = null, headers: extra = {} } = {}) {
    const headers = { Origin: this.base, 'User-Agent': this.ua, ...extra };
    const ck = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    if (ck) headers.Cookie = ck;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(this.base + p, { method, headers, body: payload, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const k = pair.slice(0, i);
      const v = pair.slice(i + 1);
      if (v === '' || /max-age=0|expires=thu, 01 jan 1970/i.test(c)) delete this.cookies[k];
      else this.cookies[k] = v;
    }
    if (raw) return { status: res.status, type: res.headers.get('content-type') ?? '', buf: Buffer.from(await res.arrayBuffer()), headers: res.headers };
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (err) {
      json = null;
      if (res.status < 500 && text && !text.startsWith('<')) console.warn(`  (non-JSON from ${method} ${p}: ${String(err).slice(0, 80)})`);
    }
    return { status: res.status, json, text, data: json?.data, headers: res.headers };
  }
  get(p) {
    return this.req('GET', p);
  }
  post(p, b = {}) {
    return this.req('POST', p, b);
  }
  put(p, b) {
    return this.req('PUT', p, b);
  }
  patch(p, b) {
    return this.req('PATCH', p, b);
  }
  del(p) {
    return this.req('DELETE', p);
  }
  upload(p, form, method = 'POST') {
    return this.req(method, p, undefined, { form });
  }
}

// ---------------------------------------------------------------- helpers
function sh(cmd) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

function resetRateLimits() {
  if (process.env.E2E_KEEP_LIMITS === '1') return;
  try {
    const out = sh(`${COMPOSE} exec -T redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli del"`);
    console.log(`(cleared rate-limit keys: ${out.trim() || '0'})`);
  } catch (err) {
    console.warn('Could not clear rate-limit keys (continuing):', String(err?.message ?? err).slice(0, 200));
  }
}

/** OTP from logs: api "DEV OTP: 123456" (non-production) or the worker's email log mode body. */
function findOtp(email, since) {
  const logs = (svc) => {
    try {
      return sh(`${COMPOSE} logs --no-color --since ${since} ${svc}`);
    } catch (err) {
      console.warn(`Could not read ${svc} logs:`, String(err?.message ?? err).slice(0, 200));
      return '';
    }
  };
  const lines = `${logs('api')}\n${logs('worker')}`.split('\n').filter((l) => l.includes(email));
  for (const line of lines.reverse()) {
    const dev = line.match(/DEV OTP: (\d{6})/);
    if (dev) return dev[1];
    if (line.includes('[email log mode]')) {
      const m = line.replace(/"time":\d+/g, '').match(/(?<![\d+])(\d{6})(?!\d)/);
      if (m) return m[1];
    }
  }
  return null;
}

function crcPng(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
/** Small valid RGB PNG (solid colour) without dependencies. */
function makePng(w, h, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    crcPng('IHDR', ihdr),
    crcPng('IDAT', zlib.deflateSync(raw)),
    crcPng('IEND', Buffer.alloc(0)),
  ]);
}

async function makeDocx(heading, paragraph) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${heading}</w:t></w:r></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${paragraph}</w:t></w:r></w:p></w:body></w:document>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

function makePdf(lines) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(18).text(lines[0] ?? 'Title');
    doc.moveDown();
    for (const l of lines.slice(1)) doc.fontSize(12).text(l);
    doc.end();
  });
}

const fileForm = (field, buf, name, type, fields = {}) => {
  const fd = new FormData();
  fd.append(field, new Blob([buf], { type }), name);
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
};
const box = { weightKg: 2, lengthCm: 30, widthCm: 20, heightCm: 15 };
const svcOk = (r) => (r.data?.quote?.services ?? []).some((s) => s.available && s.totalINR > 0);

// ---------------------------------------------------------------- test
async function main() {
  resetRateLimits();
  const pub = new Client(WEB);
  const admin = new Client(ADMIN);
  const cust = new Client(WEB, 'tworoutes-e2e-customer/2.2');
  const restore = []; // undo steps, run in reverse at the end

  try {
    // ============ Public ============
    head('Public read API');
    let r = await pub.get('/api/health');
    check('health', r.status === 200, msg(r));
    r = await pub.get('/api/public/settings');
    const settings = r.data;
    check('settings ok', r.status === 200 && r.json?.ok, msg(r));
    check('settings.lanes: IN is the only default origin', settings?.lanes?.defaultOrigin === 'IN' && settings?.lanes?.origins?.some((o) => o.code === 'IN'), JSON.stringify(settings?.lanes?.origins));
    check('settings.lanes: IN is not a destination', !settings?.lanes?.destinations?.some((d) => d.code === 'IN'), '');
    check('settings.countries = quotable destinations', Array.isArray(settings?.countries) && settings.countries.length >= 16 && settings.countries.every((c) => c.zone), `${settings?.countries?.length}`);
    check('settings.navigation has header links', (settings?.navigation?.header?.length ?? 0) > 0, JSON.stringify(settings?.navigation)?.slice(0, 200));
    check('settings.branding has defaultTitle', Boolean(settings?.branding?.defaultTitle), JSON.stringify(settings?.branding)?.slice(0, 200));
    const policySlugs = (settings?.policies ?? []).map((p) => p.slug);
    check('settings.policies lists 6 policies', ['privacy', 'terms', 'refund-policy', 'shipping-policy', 'cancellation-policy', 'cookie-policy'].every((s) => policySlugs.includes(s)), policySlugs.join(','));
    check('settings.payments.mock true', settings?.payments?.mock === true, JSON.stringify(settings?.payments));
    check('settings has no US_TO_IN route', !JSON.stringify(settings ?? {}).includes('US_TO_IN'), '');

    r = await pub.get('/api/public/lanes');
    const lanes = r.data;
    check('lanes ok', r.status === 200 && Array.isArray(lanes?.destinations) && lanes.destinations.length > 200, `${r.status} ${lanes?.destinations?.length}`);
    const nonQuotable = lanes?.destinations?.find((d) => !d.quotable);
    check('some destinations are not quotable (contact us)', Boolean(nonQuotable), '');

    r = await pub.get('/api/public/destinations/us');
    check('destination US quotable with zone', r.status === 200 && r.data?.quotable === true && r.data?.zone, msg(r));
    r = await pub.get('/api/public/destinations/IN');
    check('destination IN -> 404', r.status === 404, msg(r));
    r = await pub.get('/api/public/destinations/ZZ');
    check('destination unknown -> 404', r.status === 404, msg(r));
    r = await pub.get('/api/public/destinations/../../etc');
    check('destination path junk -> 404', r.status === 404, msg(r));

    for (const slug of ['home', 'how-it-works', 'services', 'about', 'rates', 'contact', 'stores', 'faqs', 'blog', 'prohibited-items', 'ship-to', 'privacy', 'terms']) {
      r = await pub.get(`/api/public/storefront/pages/${slug}`);
      check(`page ${slug} published`, r.status === 200 && r.data?.slug === slug && Array.isArray(r.data?.blocks), msg(r));
    }
    r = await pub.get('/api/public/storefront/pages/no-such-page-xyz');
    check('missing page -> 404', r.status === 404, msg(r));
    r = await pub.get('/api/public/pages/privacy');
    check('legacy /public/pages/privacy has body', r.status === 200 && typeof r.data?.body === 'string' && r.data.body.length > 50, msg(r));

    r = await pub.get('/api/public/sitemap');
    check('sitemap pages + destinations', r.status === 200 && r.data?.pages?.some((p) => p.slug === 'home') && r.data?.destinations?.length > 200, msg(r));
    check('sitemap excludes IN', !r.data?.destinations?.some((d) => d.code === 'IN'), '');

    for (const p of ['faqs', 'stores', 'prohibited', 'fx', 'blog']) {
      r = await pub.get(`/api/public/${p}`);
      check(`public /${p}`, r.status === 200 && r.json?.ok, msg(r));
    }
    r = await pub.get('/api/public/banners?placement=home_hero');
    check('banners home_hero', r.status === 200 && Array.isArray(r.data), msg(r));
    check('banners carry alt', (r.data ?? []).every((b) => typeof b.alt === 'string' && b.alt.length > 0), JSON.stringify(r.data)?.slice(0, 200));
    r = await pub.get('/api/public/banners?placement=nope');
    check('banners bad placement -> 400', r.status === 400, msg(r));

    // media streaming: first image referenced by home page or branding
    const homeJson = JSON.stringify((await pub.get('/api/public/storefront/pages/home')).data ?? {}) + JSON.stringify(settings?.branding ?? {});
    const mediaPath = homeJson.match(/\/api\/media\/(local:[a-f0-9]+\.[a-z]+|[A-Za-z0-9_-]{10,})/)?.[0];
    check('home/branding reference /api/media/ images (seed resolved media: refs)', Boolean(mediaPath) && !homeJson.includes('"media:'), mediaPath ?? 'none');
    if (mediaPath) {
      const img = await pub.req('GET', mediaPath, undefined, { raw: true });
      check('media streams with image content-type', img.status === 200 && /^image\//.test(img.type) && img.buf.length > 0, `${img.status} ${img.type}`);
      check('media immutable cache header', /max-age=31536000/.test(img.headers.get('cache-control') ?? '') && /immutable/.test(img.headers.get('cache-control') ?? ''), img.headers.get('cache-control'));
      const etag = img.headers.get('etag');
      const again = await pub.req('GET', mediaPath, undefined, { raw: true, headers: etag ? { 'If-None-Match': etag } : {} });
      check('media 304 on matching ETag', again.status === 304, `${again.status}`);
    }
    r = await pub.req('GET', '/api/media/local:deadbeef.png', undefined, { raw: true });
    check('unknown media -> 404', r.status === 404, `${r.status}`);

    // ============ Quote ============
    head('Quote');
    for (const c of ['US', 'GB', 'AE']) {
      r = await pub.post('/api/public/quote', { country: c, ...box });
      check(`quote ${c} priced`, r.status === 200 && r.data?.quotable === true && svcOk(r), msg(r));
    }
    r = await pub.post('/api/public/quote', { country: nonQuotable?.code ?? 'AF', ...box });
    check(`quote non-quotable ${nonQuotable?.code} -> contactUs`, r.status === 200 && r.data?.quotable === false && r.data?.contactUs === true && Boolean(r.data?.message), msg(r));
    r = await pub.post('/api/public/quote', { country: 'IN', ...box });
    check('quote IN -> 400 with message', r.status === 400 && /ship/i.test(r.json?.error?.message ?? ''), msg(r));
    r = await pub.post('/api/public/quote', { country: 'US', origin: 'US', ...box });
    check('quote from non-origin -> 400', r.status === 400, msg(r));
    r = await pub.post('/api/public/quote', { country: 'US', origin: 'IN', ...box });
    check('quote explicit origin IN ok', r.status === 200 && svcOk(r), msg(r));
    r = await pub.post('/api/public/quote', { country: 'US', weightKg: -1, lengthCm: 1, widthCm: 1, heightCm: 1 });
    check('quote invalid weight -> 400', r.status === 400, msg(r));

    // ============ Customer signup / consent ============
    head('Signup & consent');
    const email = `e2e22-${uid}@example.com`;
    const password = 'E2eTest1234';
    const phone = `+9198${uid}5`;
    r = await cust.post('/api/auth/register', { name: 'E2E Consent', email, phone, password });
    check('signup without acceptTerms -> 400', r.status === 400, msg(r));
    r = await cust.post('/api/auth/register', { name: 'E2E Consent', email, phone, password, acceptTerms: false });
    check('signup acceptTerms:false -> 400', r.status === 400, msg(r));
    r = await cust.post('/api/auth/register', { name: 'E2E Consent', email, phone, password, acceptTerms: true, marketingOptIn: true });
    check('signup with acceptTerms -> 201', r.status === 201 && r.data?.user?.suiteId, msg(r));
    const suiteId = r.data?.user?.suiteId;
    const customerId = r.data?.user?.id;
    r = await cust.get('/api/me/consents');
    const cons = r.data?.consents ?? [];
    const purposes = new Set(cons.filter((c) => c.granted).map((c) => c.purpose));
    check('consents stored (terms, privacy, marketing_email, marketing_whatsapp)', ['terms', 'privacy', 'marketing_email', 'marketing_whatsapp'].every((p) => purposes.has(p)), JSON.stringify(cons).slice(0, 300));
    const termsRec = cons.find((c) => c.purpose === 'terms');
    check('consent has version, at, ip, userAgent, source=signup', termsRec?.version && termsRec?.at && termsRec?.ip && /e2e-customer/.test(termsRec?.userAgent ?? '') && termsRec?.source === 'signup', JSON.stringify(termsRec));
    check('marketingOptIn true', r.data?.marketingOptIn === true, msg(r));

    r = await cust.post('/api/auth/logout');
    r = await cust.post('/api/auth/login', { identifier: email, password });
    check('customer login', r.status === 200 && r.data?.user?.email === email, msg(r));
    r = await cust.get('/api/auth/me');
    check('/auth/me needsReaccept false', r.status === 200 && r.data?.needsReaccept === false, msg(r));

    // ============ Owner login ============
    head('Owner: policies version bump → reaccept');
    r = await admin.post('/api/auth/admin/login', OWNER);
    check('owner admin login', r.status === 200 && r.data?.user?.role === 'owner', msg(r));
    r = await admin.get('/api/admin/me/modules');
    check('owner modules include lanes/storefront/navigation/media', ['lanes', 'storefront', 'navigation', 'media'].every((m) => r.data?.modules?.includes(m)), msg(r));

    r = await admin.get('/api/admin/storefront/pages?kind=policy');
    const termsRow = (r.data ?? []).find((p) => p.slug === 'terms');
    check('admin lists policy pages', r.status === 200 && Array.isArray(r.data) && termsRow, msg(r));
    r = await admin.get(`/api/admin/storefront/pages/${termsRow?.id}`);
    const termsPage = r.data;
    check('admin GET terms page with blocks', r.status === 200 && Array.isArray(termsPage?.blocks), msg(r));
    const oldVersion = termsPage?.version;
    const newVersion = `e2e-${uid}`;
    r = await admin.put(`/api/admin/storefront/pages/${termsRow?.id}`, { ...termsPage, version: newVersion });
    check('bump terms version', r.status === 200 && r.data?.version === newVersion, msg(r));
    restore.push(async () => {
      const cur = (await admin.get(`/api/admin/storefront/pages/${termsRow?.id}`)).data;
      const back = await admin.put(`/api/admin/storefront/pages/${termsRow?.id}`, { ...cur, version: oldVersion });
      check('restore terms version', back.status === 200, msg(back));
    });
    r = await pub.get('/api/public/settings');
    check('public policies show new terms version', (r.data?.policies ?? []).some((p) => p.slug === 'terms' && p.version === newVersion), JSON.stringify(r.data?.policies));
    r = await cust.get('/api/auth/me');
    check('/auth/me needsReaccept true after bump', r.data?.needsReaccept === true && (r.data?.reacceptPolicies ?? []).some((p) => p.slug === 'terms' && p.version === newVersion), msg(r));
    r = await cust.post('/api/me/consents/reaccept', {});
    check('reaccept empty body -> 400', r.status === 400, msg(r));
    r = await cust.post('/api/me/consents/reaccept', { policies: [{ slug: 'terms', version: newVersion }, { slug: 'privacy' }] });
    check('reaccept -> 201', r.status === 201 && r.data?.needsReaccept === false, msg(r));
    r = await cust.get('/api/auth/me');
    check('/auth/me needsReaccept false after reaccept', r.data?.needsReaccept === false, msg(r));
    r = await cust.get('/api/me/consents');
    check('reaccept record stored (source=reaccept)', (r.data?.consents ?? []).some((c) => c.purpose === 'terms' && c.version === newVersion && c.source === 'reaccept'), '');

    head('Marketing toggle & profile');
    r = await cust.put('/api/me/consents/marketing', { marketingOptIn: false });
    check('marketing toggle off', r.status === 200 && r.data?.marketingOptIn === false && (r.data?.consents ?? []).some((c) => c.purpose === 'marketing_email' && c.granted === false && c.source === 'profile'), msg(r));
    r = await cust.put('/api/me/consents/marketing', { marketingOptIn: 'yes' });
    check('marketing toggle invalid -> 400', r.status === 400, msg(r));
    r = await cust.get('/api/me/profile');
    check('profile has marketingOptIn=false + consents', r.status === 200 && r.data?.marketingOptIn === false && Array.isArray(r.data?.consents), msg(r));
    r = await cust.post('/api/me/consents', { marketing_whatsapp: true });
    check('POST /me/consents whatsapp only', r.status === 201 && r.data?.marketing?.marketing_whatsapp === true && r.data?.marketingOptIn === true, msg(r));
    r = await admin.get(`/api/admin/customers/${customerId}`);
    const custDetail = r.data?.customer ?? r.data;
    const detailConsents = custDetail?.consents ?? r.data?.consents ?? null;
    check('admin customer detail has consents', r.status === 200 && Array.isArray(detailConsents) && detailConsents.length >= 6, msg(r));

    head('Forgot password');
    const since = new Date(Date.now() - 2000).toISOString();
    r = await pub.post('/api/auth/otp/request', { identifier: email, purpose: 'reset' });
    check('reset OTP requested', r.status === 200 && r.data?.sent === true, msg(r));
    r = await pub.post('/api/auth/otp/request', { identifier: `nobody-${uid}@example.com`, purpose: 'reset' });
    check('reset OTP for unknown email gives same reply', r.status === 200 && r.data?.sent === true, msg(r));
    let otp = r.data?.devCode ?? null;
    for (let i = 0; i < 10 && !otp; i++) {
      await new Promise((ok) => setTimeout(ok, 700));
      otp = findOtp(email, since);
    }
    check('OTP found in api/worker logs', /^\d{6}$/.test(otp ?? ''), String(otp));
    r = await pub.post('/api/auth/password/reset', { identifier: email, code: otp === '000000' ? '111111' : '000000', password: 'NewE2ePass987' });
    check('reset with wrong code -> 400', r.status === 400, msg(r));
    r = await pub.post('/api/auth/password/reset', { identifier: email, code: otp ?? '000000', password: 'NewE2ePass987' });
    check('reset with OTP', r.status === 200 && r.data?.reset === true, msg(r));
    r = await cust.get('/api/auth/me');
    check('old session revoked after reset', r.status === 401, msg(r));
    r = await cust.post('/api/auth/login', { identifier: email, password });
    check('old password refused', r.status === 401, msg(r));
    r = await cust.post('/api/auth/login', { identifier: email, password: 'NewE2ePass987' });
    check('login with new password', r.status === 200, msg(r));

    head('Addresses & virtual address');
    const addr = { label: 'Home', fullName: 'E2E Consent', phone: '+1 415 555 0101', line1: '1 Market Street', city: 'San Francisco', state: 'CA', postalCode: '94105' };
    r = await cust.post('/api/me/addresses', { ...addr, country: 'IN' });
    check('address in IN refused', r.status === 400, msg(r));
    r = await cust.post('/api/me/addresses', { ...addr, country: 'us' });
    check('address in US ok', r.status === 201, msg(r));
    const addressId = idOf(r.data);
    r = await cust.get('/api/me/virtual-address');
    check('virtual address IN by default', r.status === 200 && r.data?.originCountry === 'IN' && r.data?.country === 'India' && r.data?.line1?.includes(suiteId), msg(r));

    // ============ Lanes ============
    head('Lanes (owner)');
    r = await admin.get('/api/admin/lanes?role=origin');
    const origins = r.data ?? [];
    check('admin lanes origins = [IN]', r.status === 200 && origins.length === 1 && origins[0]?.code === 'IN', msg(r));
    const inLane = origins[0];
    r = await admin.get('/api/admin/lanes?q=nepal');
    const np = (r.data ?? []).find((l) => l.code === 'NP');
    check('lanes search q=nepal', r.status === 200 && np, msg(r));
    r = await admin.get('/api/admin/lanes?active=maybe');
    check('lanes bad query -> 400', r.status === 400, msg(r));

    r = await admin.put(`/api/admin/lanes/${inLane?.id}`, { isOrigin: false });
    check('last origin refusal (PUT)', r.status === 400 && /origin/i.test(r.json?.error?.message ?? ''), msg(r));
    r = await admin.del(`/api/admin/lanes/${inLane?.id}`);
    check('last origin refusal (DELETE)', r.status === 400, msg(r));
    r = await admin.post('/api/admin/lanes/bulk', { codes: ['IN'], set: { active: false } });
    check('last origin refusal (bulk)', r.status === 400, msg(r));
    r = await admin.post('/api/admin/lanes', { code: 'US', name: 'United States', isDestination: true });
    check('duplicate lane -> 409', r.status === 409, msg(r));

    // toggle: deactivate a quotable destination (FR)
    r = await admin.get('/api/admin/lanes?q=france');
    const fr = (r.data ?? []).find((l) => l.code === 'FR');
    r = await admin.put(`/api/admin/lanes/${fr?.id}`, { active: false });
    check('toggle FR inactive', r.status === 200 && r.data?.active === false, msg(r));
    restore.push(async () => {
      const b = await admin.put(`/api/admin/lanes/${fr?.id}`, { active: true });
      check('restore FR active', b.status === 200, msg(b));
    });
    r = await pub.post('/api/public/quote', { country: 'FR', ...box });
    check('quote inactive destination -> 400', r.status === 400, msg(r));
    r = await pub.get('/api/public/destinations/FR');
    check('inactive destination -> 404', r.status === 404, msg(r));
    r = await cust.post('/api/me/addresses', { ...addr, country: 'FR' });
    check('address in inactive country refused', r.status === 400, msg(r));

    // bulk zone on two non-quotable countries
    const nq = (lanes?.destinations ?? []).filter((d) => !d.quotable).slice(0, 2).map((d) => d.code);
    r = await admin.post('/api/admin/lanes/bulk', { codes: nq, set: { zone: 'Z3' } });
    check(`bulk zone Z3 on ${nq.join(',')}`, r.status === 200 && r.data?.matched === nq.length, msg(r));
    restore.push(async () => {
      const b = await admin.post('/api/admin/lanes/bulk', { codes: nq, set: { zone: '' } });
      check('restore bulk zone (clear)', b.status === 200, msg(b));
      const q = await pub.post('/api/public/quote', { country: nq[0], ...box });
      check('after clearing zone country is non-quotable again', q.data?.quotable === false, msg(q));
    });
    r = await pub.post('/api/public/quote', { country: nq[0], ...box });
    check('bulk-zoned country now quotable', r.status === 200 && r.data?.quotable === true && svcOk(r), msg(r));
    r = await admin.post('/api/admin/lanes/bulk', { codes: ['QQ'], set: { active: true } });
    check('bulk unknown country -> 400', r.status === 400, msg(r));

    // add a second origin (Nepal) with a warehouse address
    const npWarehouse = { line1: `E2E Warehouse ${uid}, Thamel`, city: 'Kathmandu', state: 'Bagmati', postalCode: '44600', phone: '+977 1 4000000' };
    r = await admin.put(`/api/admin/lanes/${np?.id}`, { isOrigin: true, warehouseAddress: npWarehouse });
    check('add origin NP with warehouse address', r.status === 200 && r.data?.isOrigin === true && r.data?.warehouseAddress?.city === 'Kathmandu', msg(r));
    restore.push(async () => {
      const b = await admin.put(`/api/admin/lanes/${np?.id}`, { isOrigin: false, order: np?.order ?? 0 });
      check('restore NP not origin', b.status === 200 && b.data?.isOrigin === false, msg(b));
    });
    r = await pub.get('/api/public/lanes');
    check('public lanes now list 2 origins, default still IN', r.data?.origins?.length === 2 && r.data?.defaultOrigin === 'IN', JSON.stringify(r.data?.origins));
    r = await pub.post('/api/public/quote', { country: 'US', origin: 'NP', ...box });
    check('quote NP→US ok', r.status === 200 && svcOk(r), msg(r));
    r = await pub.post('/api/public/quote', { country: 'NP', origin: 'NP', ...box });
    check('quote NP→NP (same country) -> 400', r.status === 400, msg(r));
    // make NP the default origin → virtual address follows
    r = await admin.put(`/api/admin/lanes/${inLane?.id}`, { order: 500 });
    check('move IN after NP', r.status === 200, msg(r));
    restore.push(async () => {
      const b = await admin.put(`/api/admin/lanes/${inLane?.id}`, { order: inLane?.order ?? 0 });
      check('restore IN order', b.status === 200, msg(b));
    });
    r = await pub.get('/api/public/lanes');
    check('default origin is now NP', r.data?.defaultOrigin === 'NP', JSON.stringify(r.data?.defaultOrigin));
    r = await cust.get('/api/me/virtual-address');
    check('virtual address follows default origin (NP warehouse)', r.data?.originCountry === 'NP' && r.data?.country === 'Nepal' && r.data?.line1?.includes(`E2E Warehouse ${uid}`) && r.data?.line1?.includes(suiteId), msg(r));
    // put lanes back now (later tests expect IN default)
    for (const undo of restore.splice(restore.length - 2, 2).reverse()) await undo();
    r = await pub.get('/api/public/lanes');
    check('default origin back to IN', r.data?.defaultOrigin === 'IN' && r.data?.origins?.length === 1, JSON.stringify(r.data?.origins));

    // ============ Storefront pages ============
    head('Storefront pages');
    const slug = `e2e-page-${uid}`;
    const page = {
      slug,
      kind: 'custom',
      title: 'E2E custom page',
      intro: 'Created by the end-to-end test',
      blocks: [
        { id: 'body', type: 'richText', heading: 'Hello', html: '<p onclick="alert(1)">Safe <b>bold</b> <a href="javascript:alert(2)">bad link</a></p><script>alert(3)</script><img src=x onerror=alert(4)>' },
      ],
      seo: { title: 'E2E page', description: 'E2E page description' },
      published: true,
    };
    r = await admin.post('/api/admin/storefront/pages', page);
    const pageId = idOf(r.data);
    check('create custom page', r.status === 201 && pageId, msg(r));
    const storedHtml = r.data?.blocks?.[0]?.html ?? '';
    check('HTML sanitised (no script/onclick/javascript:/onerror)', storedHtml.includes('<b>bold</b>') && !/script|onclick|javascript:|onerror/i.test(storedHtml), storedHtml);
    r = await admin.post('/api/admin/storefront/pages', page);
    check('duplicate slug -> 409', r.status === 409, msg(r));
    r = await admin.post('/api/admin/storefront/pages', { ...page, slug: 'login' });
    check('reserved slug "login" refused', r.status === 400, msg(r));
    r = await admin.post('/api/admin/storefront/pages', { ...page, slug: 'about' });
    check('reserved slug "about" refused', r.status === 400 || r.status === 409, msg(r));
    r = await admin.post('/api/admin/storefront/pages', { ...page, slug: 'Bad Slug!' });
    check('invalid slug -> 400', r.status === 400, msg(r));
    r = await admin.post('/api/admin/storefront/pages', { ...page, slug: `${slug}-x`, blocks: [{ id: 'b', type: 'nope' }] });
    check('unknown block type -> 400', r.status === 400, msg(r));
    r = await pub.get(`/api/public/storefront/pages/${slug}`);
    check('custom page public', r.status === 200 && r.data?.title === 'E2E custom page', msg(r));
    r = await admin.put(`/api/admin/storefront/pages/${pageId}`, { ...page, title: 'E2E custom page v2', published: false });
    check('update custom page (unpublish)', r.status === 200 && r.data?.title === 'E2E custom page v2', msg(r));
    r = await pub.get(`/api/public/storefront/pages/${slug}`);
    check('unpublished page -> 404 (cache busted)', r.status === 404, msg(r));
    r = await admin.put(`/api/admin/storefront/pages/${pageId}`, { ...page, slug: `${slug}-renamed`, published: true });
    check('custom page slug change', r.status === 200 && r.data?.slug === `${slug}-renamed`, msg(r));
    r = await pub.get(`/api/public/sitemap`);
    check('sitemap lists custom page', (r.data?.pages ?? []).some((p) => p.slug === `${slug}-renamed`), '');
    r = await admin.del(`/api/admin/storefront/pages/${pageId}`);
    check('delete custom page', r.status === 200, msg(r));
    r = await pub.get(`/api/public/storefront/pages/${slug}-renamed`);
    check('deleted page -> 404', r.status === 404, msg(r));

    r = await admin.get('/api/admin/storefront/pages');
    const allPages = r.data ?? [];
    check('admin page list (no blocks)', r.status === 200 && allPages.length >= 17 && allPages.every((p) => p.blocks === undefined && p.id && p.kind), `${allPages.length}`);
    const homeRow = allPages.find((p) => p.slug === 'home');
    const privacyRow = allPages.find((p) => p.slug === 'privacy');
    r = await admin.del(`/api/admin/storefront/pages/${homeRow?.id}`);
    check('system page delete refused', r.status === 400, msg(r));
    r = await admin.del(`/api/admin/storefront/pages/${termsRow?.id}`);
    check('terms delete refused', r.status === 400, msg(r));
    r = await admin.del(`/api/admin/storefront/pages/${privacyRow?.id}`);
    check('privacy delete refused', r.status === 400, msg(r));
    const homeFull = (await admin.get(`/api/admin/storefront/pages/${homeRow?.id}`)).data;
    r = await admin.put(`/api/admin/storefront/pages/${homeRow?.id}`, { ...homeFull, slug: 'home-2' });
    check('system page slug change refused', r.status === 400, msg(r));
    r = await admin.put(`/api/admin/storefront/pages/${homeRow?.id}`, homeFull);
    check('system page save as-is ok', r.status === 200, msg(r));

    head('Import .docx / .pdf');
    const docx = await makeDocx('Refund Policy E2E', 'Refunds are processed in 7 days.');
    r = await admin.upload('/api/admin/storefront/pages/import', fileForm('file', docx, 'policy.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
    check('import .docx → html', r.status === 200 && /Refund Policy E2E/.test(r.data?.html ?? '') && /<strong>|<b>/.test(r.data?.html ?? '') && r.data?.type, msg(r));
    const pdf = await makePdf(['Shipping Policy E2E', 'Parcels leave our warehouse within 2 days.', 'Second paragraph line.']);
    r = await admin.upload('/api/admin/storefront/pages/import', fileForm('file', pdf, 'policy.pdf', 'application/pdf'));
    check('import .pdf → html', r.status === 200 && /Shipping Policy E2E/.test(r.data?.html ?? '') && /<p>/.test(r.data?.html ?? ''), msg(r));
    r = await admin.upload('/api/admin/storefront/pages/import', fileForm('file', Buffer.from('hello'), 'notes.txt', 'text/plain'));
    check('import .txt refused', r.status === 400, msg(r));
    r = await admin.upload('/api/admin/storefront/pages/import', fileForm('file', Buffer.from('not really a pdf'), 'fake.pdf', 'application/pdf'));
    check('import broken pdf -> 400 (not 500)', r.status === 400, msg(r));
    r = await admin.upload(`/api/admin/storefront/pages/${termsRow?.id}/import`, fileForm('file', docx, 'policy.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'));
    check('import via /pages/:id/import', r.status === 200 && /Refund Policy E2E/.test(r.data?.html ?? ''), msg(r));

    head('Navigation & branding');
    r = await admin.get('/api/admin/storefront/navigation');
    const nav = r.data;
    check('GET navigation', r.status === 200 && Array.isArray(nav?.header), msg(r));
    const navTagline = `E2E tagline ${uid}`;
    r = await admin.put('/api/admin/storefront/navigation', { ...nav, footerTagline: navTagline });
    check('PUT navigation', r.status === 200, msg(r));
    restore.push(async () => {
      const b = await admin.put('/api/admin/storefront/navigation', nav);
      check('restore navigation', b.status === 200, msg(b));
    });
    r = await pub.get('/api/public/settings');
    check('public settings show new navigation (cache busted)', r.data?.navigation?.footerTagline === navTagline, r.data?.navigation?.footerTagline);
    r = await admin.put('/api/admin/storefront/navigation', { ...nav, header: [{ label: 'Bad', href: 'ftp://x' }] });
    check('navigation bad href -> 400', r.status === 400, msg(r));
    r = await admin.get('/api/admin/storefront/branding');
    const branding = r.data;
    check('GET branding', r.status === 200 && branding?.defaultTitle, msg(r));
    r = await admin.put('/api/admin/storefront/branding', { ...branding, announcement: { enabled: true, text: `E2E announcement ${uid}`, tone: 'orange' } });
    check('PUT branding', r.status === 200, msg(r));
    restore.push(async () => {
      const b = await admin.put('/api/admin/storefront/branding', branding);
      check('restore branding', b.status === 200, msg(b));
    });
    r = await pub.get('/api/public/settings');
    check('public branding updated', r.data?.branding?.announcement?.text === `E2E announcement ${uid}`, JSON.stringify(r.data?.branding?.announcement));
    r = await admin.put('/api/admin/storefront/branding', { ...branding, theme: { key: 'nope' } });
    check('branding bad theme -> 400', r.status === 400, msg(r));

    // ============ Media ============
    head('Media library');
    r = await admin.get('/api/admin/media/status');
    check('media status (local provider in dev)', r.status === 200 && ['local', 'drive'].includes(r.data?.provider), msg(r));
    r = await admin.get('/api/admin/media?folder=brand&limit=50');
    check('media list brand folder', r.status === 200 && (r.data?.items?.length ?? 0) > 0 && r.data.items.every((m) => m.id && m.url && m.folder === 'brand'), msg(r));
    r = await admin.get('/api/admin/media?folder=bogus');
    check('media list bad folder -> 400', r.status === 400, msg(r));
    const png = makePng(64, 32, [255, 120, 0]);
    const mediaName = `misc-e2e-test-${uid}.png`;
    r = await admin.upload('/api/admin/media', fileForm('files', png, 'test.png', 'image/png', { folder: 'misc', alt: 'E2E orange test image', name: mediaName }));
    const asset = r.data?.items?.[0];
    check('media upload (field "files")', r.status === 201 && asset?.id && asset?.url && asset?.name === mediaName && asset?.width === 64, msg(r));
    r = await admin.upload('/api/admin/media', fileForm('files', Buffer.from('<html>not an image</html>'), 'evil.png', 'image/png', { folder: 'misc', alt: 'Fake image' }));
    check('media upload of non-image refused', r.status === 400, msg(r));
    r = await admin.upload('/api/admin/media', fileForm('files', png, 'x.png', 'image/png', { folder: 'nope', alt: 'Bad folder' }));
    check('media upload bad folder -> 400', r.status === 400, msg(r));
    let img = await pub.req('GET', new URL(asset?.url ?? 'http://x/none').pathname, undefined, { raw: true });
    check('uploaded image streams publicly', img.status === 200 && img.type.includes('png') && img.buf.equals(png), `${img.status} ${img.type} ${img.buf.length}`);
    const renamed = `misc-e2e-renamed-${uid}.png`;
    r = await admin.put(`/api/admin/media/${asset?.id}`, { name: renamed, alt: 'E2E renamed image', folder: 'banners' });
    check('media rename + move', r.status === 200 && r.data?.name === renamed && r.data?.folder === 'banners' && r.data?.url === asset?.url, msg(r));
    r = await admin.put(`/api/admin/media/${asset?.id}`, { name: 'Bad Name.PNG' });
    check('media bad name -> 400', r.status === 400, msg(r));

    head('Banners with imageAlt + media usage');
    const banner = { title: `E2E banner ${uid}`, subtitle: 'test', imageDesktop: asset?.url, imageMobile: asset?.url, imageAlt: 'Orange E2E banner', placement: 'dashboard', active: true, order: 99 };
    r = await admin.post('/api/admin/banners', banner);
    const bannerId = idOf(r.data);
    check('create banner with imageAlt', r.status === 201 && r.data?.imageAlt === 'Orange E2E banner', msg(r));
    r = await pub.get('/api/public/banners?placement=dashboard');
    const pubBanner = (r.data ?? []).find((b) => b.id === bannerId);
    check('public banner has imageAlt + alt', pubBanner?.imageAlt === 'Orange E2E banner' && pubBanner?.alt === 'Orange E2E banner', JSON.stringify(pubBanner));
    r = await admin.get(`/api/admin/media/${asset?.id}/usage`);
    check('media usage lists banner (title + where)', r.status === 200 && (r.data?.usage ?? []).some((u) => u.kind === 'banner' && u.title === banner.title && u.where), msg(r));
    r = await admin.del(`/api/admin/media/${asset?.id}`);
    check('media delete in use -> 409 with usage', r.status === 409 && r.json?.error?.code === 'IN_USE' && (r.json?.usage ?? []).length > 0, msg(r));
    r = await admin.del(`/api/admin/media/${asset?.id}?force=1`);
    check('media force delete', r.status === 200, msg(r));
    img = await pub.req('GET', new URL(asset?.url ?? 'http://x/none').pathname, undefined, { raw: true });
    check('deleted image -> 404', img.status === 404, `${img.status}`);
    r = await admin.del(`/api/admin/banners/${bannerId}`);
    check('delete test banner', r.status === 200, msg(r));
    r = await admin.post('/api/admin/media/sync');
    check('media sync', r.status === 200 && typeof r.data?.added === 'number' && Array.isArray(r.data?.invalid), msg(r));

    // ============ Rates + price rules ============
    head('Rates & price rules');
    r = await admin.get('/api/admin/rates');
    const rateCfg = r.data?.config;
    check('GET rates (zones from lanes)', r.status === 200 && r.data?.zonesSource === 'lanes' && rateCfg?.countryZones?.US, msg(r));
    const before = await pub.post('/api/public/quote', { country: 'GB', ...box });
    const beforeStd = before.data?.quote?.services?.find((s) => s.service === 'standard');
    const cfgRest = Object.fromEntries(Object.entries(rateCfg ?? {}).filter(([k]) => !['_id', 'id', 'countryZones', 'createdAt', 'updatedAt'].includes(k)));
    const rule = { key: `e2e_${uid}`, label: 'E2E remote area fee', type: 'fixed', value: 321, countries: ['GB'], services: ['standard'], active: true };
    r = await admin.put('/api/admin/rates', { name: `E2E rules ${uid}`, config: { ...cfgRest, priceRules: [...(cfgRest.priceRules ?? []), rule] } });
    check('PUT rates with priceRules', r.status === 200, msg(r));
    restore.push(async () => {
      const b = await admin.put('/api/admin/rates', { name: 'Restored after E2E', config: { ...cfgRest, priceRules: cfgRest.priceRules ?? [] } });
      check('restore rate card', b.status === 200, msg(b));
    });
    r = await pub.post('/api/public/quote', { country: 'GB', ...box });
    const afterStd = r.data?.quote?.services?.find((s) => s.service === 'standard');
    const line = afterStd?.lines?.find((l) => l.key === `rule:${rule.key}`);
    check('quote GB standard has rule line 321', line?.amountINR === 321, JSON.stringify(afterStd?.lines));
    check('quote GB total increased', (afterStd?.totalINR ?? 0) > (beforeStd?.totalINR ?? Infinity), `${beforeStd?.totalINR} -> ${afterStd?.totalINR}`);
    const afterExp = r.data?.quote?.services?.find((s) => s.service === 'express');
    check('rule not applied to other service', !afterExp?.lines?.some((l) => l.key === `rule:${rule.key}`), '');
    r = await pub.post('/api/public/quote', { country: 'US', ...box });
    check('rule not applied to other country', !(r.data?.quote?.services ?? []).some((s) => s.lines?.some((l) => l.key === `rule:${rule.key}`)), '');
    r = await admin.put('/api/admin/rates', { name: 'dup', config: { ...cfgRest, priceRules: [rule, rule] } });
    check('duplicate rule keys -> 400', r.status === 400, msg(r));

    // ============ Payments ============
    head('Payments (mock + razorpay not configured)');
    r = await cust.post('/api/me/wallet/topup', { amountINR: 5000, gateway: 'mock' });
    const topupId = r.data?.paymentId;
    check('wallet top-up started (mock)', r.status === 200 && topupId, msg(r));
    r = await cust.post(`/api/payments/mock/${topupId}/complete`, { outcome: 'success' });
    check('wallet top-up completed', r.status === 200 && r.data?.status === 'paid', msg(r));
    r = await cust.get('/api/me/wallet');
    check('wallet balance 5000', r.data?.balanceINR === 5000, msg(r));
    r = await cust.post('/api/me/wallet/topup', { amountINR: 1000, gateway: 'razorpay' });
    check('razorpay without keys -> clear 400', r.status === 400 && /razorpay/i.test(r.json?.error?.message ?? '') && /configur/i.test(r.json?.error?.message ?? ''), msg(r));
    r = await cust.get('/api/me/payments');
    const rzpRow = (r.data?.items ?? []).find((p) => p.gateway === 'razorpay');
    check('failed razorpay start is not left open', !rzpRow || rzpRow.status === 'failed', JSON.stringify(rzpRow));

    // shipment: receive a parcel, ship it, pay with mock / wallet
    r = await admin.post('/api/admin/inbound/receive', { suiteId, trackingNumber: `V22${uid}`, description: 'Cotton kurta', store: 'Myntra', weightKg: 1.1, lengthCm: 30, widthCm: 20, heightCm: 10 });
    check('receive parcel for customer', r.status === 201 && r.data?.status === 'in_locker', msg(r));
    r = await admin.post('/api/admin/inbound/receive', { suiteId, trackingNumber: `V22B${uid}`, description: 'Spices', store: 'Amazon India', weightKg: 0.6, lengthCm: 20, widthCm: 15, heightCm: 10 });
    check('receive second parcel', r.status === 201, msg(r));
    r = await cust.get('/api/me/parcels');
    const parcels = r.data?.items ?? [];
    check('locker has 2 parcels', parcels.length === 2, msg(r));
    r = await cust.post('/api/me/shipments', { parcelIds: [idOf(parcels[0])], addressId, service: 'standard' });
    const shipA = r.data;
    check('shipment A (GB rule absent, US addr) priced', r.status === 201 && shipA?.price?.totalINR > 0, msg(r));
    r = await cust.post('/api/me/shipments', { parcelIds: [idOf(parcels[1])], addressId, service: 'economy', originCountry: 'US' });
    check('shipment from non-origin refused', r.status === 400, msg(r));
    r = await cust.post('/api/me/shipments', { parcelIds: [idOf(parcels[1])], addressId, service: 'economy' });
    const shipB = r.data;
    check('shipment B created', r.status === 201, msg(r));
    const customs = { purpose: 'gift', items: [{ description: 'Cotton kurta', category: 'clothing', quantity: 1, valueINR: 900 }] };
    for (const s of [shipA, shipB]) {
      r = await cust.put(`/api/me/shipments/${idOf(s)}/customs`, customs);
      check(`customs ${s?.code}`, r.status === 200 && r.data?.shipment?.status === 'awaiting_payment', msg(r));
    }
    r = await cust.post(`/api/me/shipments/${idOf(shipA)}/pay`, { gateway: 'razorpay', currency: 'USD' });
    check('shipment razorpay without keys -> clear 400', r.status === 400 && /razorpay/i.test(r.json?.error?.message ?? ''), msg(r));
    r = await cust.post(`/api/me/shipments/${idOf(shipA)}/pay`, { gateway: 'mock', currency: 'INR' });
    check('shipment mock payment started', r.status === 200 && r.data?.paymentId, msg(r));
    r = await cust.post(`/api/payments/mock/${r.data?.paymentId}/complete`, { outcome: 'success' });
    check('shipment mock payment paid', r.status === 200 && r.data?.status === 'paid', msg(r));
    r = await cust.get(`/api/me/shipments/${idOf(shipA)}`);
    check('shipment A paid', r.data?.status === 'paid', msg(r));
    r = await cust.post(`/api/me/shipments/${idOf(shipB)}/pay`, { gateway: 'wallet', currency: 'INR' });
    check('shipment B paid from wallet', r.status === 200 && r.data?.status === 'paid', msg(r));
    const dueB = r.data?.amount;
    r = await cust.get('/api/me/wallet');
    check('wallet debited', r.data?.balanceINR === 5000 - dueB, `${r.data?.balanceINR} vs ${5000 - dueB}`);
    r = await cust.get('/api/me/invoices');
    check('invoices for paid shipments', (r.data?.items?.length ?? 0) >= 2, msg(r));

    head('Webhooks');
    const evt = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_x', order_id: 'order_x', amount: 100, currency: 'INR' } } } });
    r = await pub.req('POST', '/api/webhooks/razorpay', evt, { headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'bad' } });
    check('razorpay webhook bad signature -> 401', r.status === 401, msg(r));
    r = await pub.req('POST', '/api/webhooks/razorpay', evt, { headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': crypto.createHmac('sha256', 'guess').update(evt).digest('hex') } });
    check('razorpay webhook guessed secret -> 401', r.status === 401, msg(r));
    r = await pub.req('POST', '/api/webhooks/razorpay', evt, { headers: { 'Content-Type': 'application/json' } });
    check('razorpay webhook no signature -> 401', r.status === 401, msg(r));
    r = await pub.req('POST', '/api/webhooks/stripe', '{}', { headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=bad' } });
    check('stripe webhook bad signature refused', r.status === 400 || r.status === 401, msg(r));

    // ============ Roles ============
    head('Roles');
    const staffEmail = `content-${uid}@example.com`;
    r = await admin.post('/api/admin/staff', { name: 'E2E Content', email: staffEmail, phone: `+9197${uid}8`, role: 'content', password: 'Content1234x' });
    check('owner creates content staff', r.status === 201, msg(r));
    const staffId = idOf(r.data);
    const content = new Client(ADMIN);
    r = await content.post('/api/auth/admin/login', { identifier: staffEmail, password: 'Content1234x' });
    check('content staff login', r.status === 200 && r.data?.user?.role === 'content', msg(r));
    r = await content.get('/api/admin/lanes');
    check('content staff cannot open lanes (403)', r.status === 403, msg(r));
    r = await content.post('/api/admin/lanes/bulk', { codes: ['US'], set: { active: false } });
    check('content staff cannot bulk-edit lanes (403)', r.status === 403, msg(r));
    r = await content.get('/api/admin/storefront/pages');
    check('content staff can open storefront', r.status === 200, msg(r));
    r = await content.get('/api/admin/media?limit=5');
    check('content staff can open media', r.status === 200, msg(r));
    r = await content.get('/api/admin/storefront/navigation');
    check('content staff can open navigation', r.status === 200, msg(r));
    r = await content.get('/api/admin/settings/site');
    check('content staff can open contact details (/settings/site)', r.status === 200, msg(r));
    r = await content.get('/api/admin/rates');
    check('content staff cannot open rates (403)', r.status === 403, msg(r));
    r = await content.get('/api/admin/customers');
    check('content staff cannot open customers (403)', r.status === 403, msg(r));
    r = await cust.get('/api/admin/storefront/pages');
    check('customer cannot open admin storefront (403)', r.status === 403, msg(r));
    r = await pub.get('/api/admin/lanes');
    check('anonymous admin lanes -> 401', r.status === 401, msg(r));
    if (staffId) {
      r = await admin.put(`/api/admin/staff/${staffId}`, { name: 'E2E Content', email: staffEmail, phone: `+9197${uid}8`, role: 'content', status: 'blocked' });
      check('block test staff', r.status === 200, msg(r));
    }
  } catch (err) {
    console.error('CRASH during tests:', err);
    failed++;
  } finally {
    if (restore.length) head('Restore');
    for (const undo of restore.reverse()) {
      try {
        await undo();
      } catch (err) {
        console.error('Restore step failed:', err);
        failed++;
      }
    }
  }

  console.log(`\nRESULT: ${results.length - failed}/${results.length} passed, ${failed} failed`);
  const bySection = {};
  for (const r of results) {
    bySection[r.section] ??= { pass: 0, fail: 0 };
    bySection[r.section][r.pass ? 'pass' : 'fail']++;
  }
  console.table(bySection);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error('CRASH', e);
  process.exit(2);
});
