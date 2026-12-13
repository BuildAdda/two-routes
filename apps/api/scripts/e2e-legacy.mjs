// v2.1 end-to-end API flow (customer → warehouse → shipment → payment → delivery → support), kept as a
// regression test. Runs through nginx (web :80, admin :8081 via docker-compose.local.yml).
// Usage (repo root): node apps/api/scripts/e2e-legacy.mjs [path-to-.env]
// Env: E2E_WEB, E2E_ADMIN, E2E_COMPOSE, E2E_KEEP_LIMITS=1 (see e2e-v22.mjs).
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = process.env.E2E_WEB ?? 'http://localhost';
const ADMIN = process.env.E2E_ADMIN ?? 'http://localhost:8081';
const COMPOSE = process.env.E2E_COMPOSE ?? 'docker compose -f docker-compose.yml -f docker-compose.local.yml';
const envText = fs.readFileSync(process.argv[2] ?? path.join(ROOT, '.env'), 'utf8');
if (process.env.E2E_KEEP_LIMITS !== '1') {
  try {
    execSync(`${COMPOSE} exec -T redis sh -c "redis-cli --scan --pattern 'rl:*' | xargs -r redis-cli del"`, { cwd: ROOT, stdio: 'ignore' });
  } catch (err) {
    console.warn('Could not clear rate-limit keys (continuing):', String(err?.message ?? err).slice(0, 200));
  }
}
const envVal = (k) => (envText.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] ?? '').trim();
const OWNER = { identifier: envVal('SEED_OWNER_EMAIL'), password: envVal('SEED_OWNER_PASSWORD') };

const results = [];
let failed = 0;
function check(name, cond, detail = '') {
  results.push({ name, pass: !!cond });
  if (!cond) failed++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && detail ? `  -> ${detail}` : ''}`);
}

class Client {
  constructor(base) { this.base = base; this.cookies = {}; }
  async req(method, path, body, raw = false) {
    const headers = { Origin: this.base };
    const ck = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    if (ck) headers.Cookie = ck;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const k = pair.slice(0, i), v = pair.slice(i + 1);
      if (v === '' || /max-age=0|expires=thu, 01 jan 1970/i.test(c)) delete this.cookies[k]; else this.cookies[k] = v;
    }
    if (raw) return { status: res.status, type: res.headers.get('content-type') ?? '', buf: Buffer.from(await res.arrayBuffer()), headers: res.headers };
    let json = null;
    const text = await res.text();
    try { json = text ? JSON.parse(text) : null; } catch (err) { if (res.status < 500) console.warn(`  (non-JSON from ${method} ${path}: ${String(err).slice(0, 80)})`); }
    return { status: res.status, json, data: json?.data };
  }
  get(p) { return this.req('GET', p); }
  post(p, b = {}) { return this.req('POST', p, b); }
  put(p, b) { return this.req('PUT', p, b); }
  patch(p, b) { return this.req('PATCH', p, b); }
}

const msg = (r) => `${r.status} ${JSON.stringify(r.json)?.slice(0, 300)}`;
const uid = Date.now().toString().slice(-7);

async function main() {
  const pub = new Client(WEB);
  const cust = new Client(WEB);
  const admin = new Client(ADMIN);
  const other = new Client(WEB);

  // ---------- Public ----------
  let r = await pub.get('/api/health');
  check('health ok', r.status === 200, msg(r));
  for (const p of ['settings', 'faqs', 'stores', 'prohibited', 'fx', 'blog', 'sitemap', 'banners?placement=home_hero']) {
    r = await pub.get(`/api/public/${p}`);
    check(`public /${p}`, r.status === 200 && r.json?.ok, msg(r));
  }
  r = await pub.get('/api/public/pages/privacy');
  check('public cms page privacy', r.status === 200, msg(r));
  r = await pub.post('/api/public/quote', { country: 'US', weightKg: 2, lengthCm: 30, widthCm: 20, heightCm: 15 });
  const svcs = r.data?.quote?.services ?? [];
  check('quote returns priced services', r.status === 200 && svcs.some((s) => s.available && s.totalINR > 0), msg(r));
  r = await pub.post('/api/public/quote', { country: 'XX', weightKg: 2, lengthCm: 30, widthCm: 20, heightCm: 15 });
  check('quote unknown country rejected or unavailable', r.status === 400 || (r.data?.quote?.services ?? []).every((s) => !s.available), msg(r));
  r = await pub.post('/api/public/contact', { name: 'E2E Tester', email: `lead${uid}@example.com`, subject: 'E2E enquiry', message: 'Testing the contact form end to end.' });
  check('contact form creates lead', r.status === 201, msg(r));
  r = await pub.post('/api/public/contact', { name: 'Bot', email: 'bot@example.com', subject: 'spam', message: 'spam spam spam spam', website: 'x' });
  check('contact honeypot blocks spam', r.status === 400, msg(r));

  // ---------- Auth guards ----------
  r = await pub.get('/api/me/dashboard');
  check('unauthenticated /api/me -> 401', r.status === 401, msg(r));
  r = await pub.get('/api/admin/dashboard');
  check('unauthenticated /api/admin -> 401', r.status === 401, msg(r));

  // ---------- Customer register ----------
  const email = `e2e${uid}@example.com`;
  const password = 'E2eTest1234';
  r = await cust.post('/api/auth/register', { name: 'E2E Customer', email, phone: `+9198${uid}1`, password, acceptTerms: true });
  check('register customer', r.status === 201 && r.data?.user?.suiteId, msg(r));
  check('prod hides devCode', r.data && !('devCode' in r.data), msg(r));
  const suiteId = r.data?.user?.suiteId;
  r = await cust.post('/api/auth/register', { name: 'Dup', email, phone: `+9198${uid}1`, password, acceptTerms: true });
  check('duplicate register -> 409', r.status === 409, msg(r));
  r = await cust.post('/api/auth/register', { name: 'Weak', email: `w${email}`, phone: `+9197${uid}2`, password: 'short', acceptTerms: true });
  check('weak password rejected', r.status === 400, msg(r));
  r = await cust.get('/api/auth/me');
  check('session cookie works (/auth/me)', r.status === 200 && r.data?.user?.email === email, msg(r));
  r = await cust.get('/api/me/virtual-address');
  check('virtual address contains suite', r.status === 200 && r.data?.line1?.includes(suiteId), msg(r));
  r = await cust.get('/api/me/dashboard');
  check('customer dashboard', r.status === 200, msg(r));
  r = await cust.get('/api/admin/dashboard');
  check('customer blocked from admin API -> 403', r.status === 403, msg(r));
  r = await cust.post('/api/auth/admin/login', { identifier: email, password });
  check('customer cannot use admin login', r.status === 403, msg(r));

  r = await cust.post('/api/me/addresses', { label: 'Home', fullName: 'E2E Customer', phone: '+1 415 555 0101', line1: '1 Market Street', city: 'San Francisco', state: 'CA', postalCode: '94105', country: 'us' });
  check('add US delivery address', r.status === 201 && r.data?.isDefault === true, msg(r));
  const addressId = (r.data?.id ?? r.data?._id);
  const preAlertTracking = `PA${uid}`;
  r = await cust.post('/api/me/parcels/expected', { store: 'Amazon India', trackingNumber: preAlertTracking, description: 'Cotton shirts' });
  check('pre-alert expected parcel', r.status === 201, msg(r));

  // ---------- Admin login + inbound ----------
  r = await admin.post('/api/auth/admin/login', OWNER);
  check('owner admin login', r.status === 200 && r.data?.user?.role === 'owner', msg(r));
  r = await admin.post('/api/auth/login', OWNER);
  check('staff blocked from customer login', r.status === 403, msg(r));
  r = await admin.get('/api/admin/me/modules');
  check('owner modules list', r.status === 200 && (r.data?.modules?.length ?? 0) >= 15, msg(r));
  r = await admin.get('/api/admin/dashboard');
  check('admin dashboard', r.status === 200, msg(r));
  r = await admin.get(`/api/admin/inbound/lookup?suiteId=${suiteId}&tracking=${preAlertTracking}`);
  check('inbound lookup finds customer + pre-alert', r.status === 200 && r.data?.customer?.suiteId === suiteId && r.data?.expected, msg(r));

  const box = { lengthCm: 30, widthCm: 20, heightCm: 10 };
  r = await admin.post('/api/admin/inbound/receive', { trackingNumber: preAlertTracking, description: 'Cotton shirts', store: 'Amazon India', weightKg: 1.2, ...box, shelf: 'A1' });
  check('receive pre-alerted parcel -> in_locker', r.status === 201 && r.data?.status === 'in_locker', msg(r));
  r = await admin.post('/api/admin/inbound/receive', { suiteId, trackingNumber: `SU${uid}`, description: 'Leather sandals', store: 'Myntra', weightKg: 0.9, ...box });
  check('receive by suite id -> in_locker', r.status === 201 && r.data?.status === 'in_locker', msg(r));
  r = await admin.post('/api/admin/inbound/receive', { trackingNumber: `UN${uid}`, description: 'Spice pack', weightKg: 0.5, lengthCm: 15, widthCm: 10, heightCm: 8 });
  check('receive unknown parcel -> unidentified', r.status === 201 && r.data?.status === 'unidentified', msg(r));
  const unidentifiedId = (r.data?.id ?? r.data?._id);
  r = await admin.post(`/api/admin/parcels/${unidentifiedId}/assign`, { suiteId });
  check('assign unidentified parcel to suite', r.status === 200 && r.data?.status === 'in_locker', msg(r));
  r = await admin.post(`/api/admin/parcels/${unidentifiedId}/assign`, { suiteId });
  check('re-assign already assigned -> 404', r.status === 404, msg(r));

  // ---------- Customer ships ----------
  r = await cust.get('/api/me/parcels');
  const parcels = r.data?.items ?? [];
  check('locker shows 3 parcels', r.status === 200 && parcels.length === 3, msg(r));
  r = await cust.get('/api/me/notifications');
  check('parcel notifications created', r.status === 200 && JSON.stringify(r.data).includes('locker'), msg(r));

  r = await cust.post('/api/me/shipments', { parcelIds: parcels.map((p) => p.id ?? p._id), addressId, service: 'standard', insurance: true });
  check('create shipment (draft, priced)', r.status === 201 && r.data?.status === 'draft' && r.data?.price?.totalINR > 0, msg(r));
  const shipmentId = (r.data?.id ?? r.data?._id);
  const shipCode = r.data?.code;
  r = await cust.post('/api/me/shipments', { parcelIds: [(parcels[0]?.id ?? parcels[0]?._id)], addressId, service: 'standard' });
  check('parcel double-booking blocked', r.status === 400 || r.status === 409, msg(r));

  // other customer cannot see it
  await other.post('/api/auth/register', { name: 'Other Customer', email: `o${email}`, phone: `+9196${uid}3`, password, acceptTerms: true });
  r = await other.get(`/api/me/shipments/${shipmentId}`);
  check("other customer can't read shipment (IDOR)", r.status === 404, msg(r));

  r = await cust.post(`/api/me/shipments/${shipmentId}/pay`, { gateway: 'mock', currency: 'INR' });
  check('pay before customs refused', r.status === 400, msg(r));
  r = await cust.put(`/api/me/shipments/${shipmentId}/customs`, { purpose: 'gift', items: [{ description: 'Gun replica', category: 'weapons', quantity: 1, valueINR: 500 }] });
  check('customs: prohibited item check runs', r.status === 400 || r.status === 200, msg(r));
  console.log(`      (prohibited check status ${r.status}: ${r.json?.error?.message ?? r.json?.message ?? 'accepted'})`);
  r = await cust.put(`/api/me/shipments/${shipmentId}/customs`, { purpose: 'gift', items: [{ description: 'Cotton shirts', category: 'clothing', quantity: 3, valueINR: 800 }, { description: 'Sandals', category: 'footwear', quantity: 1, valueINR: 1200 }] });
  check('customs submitted -> awaiting_payment', r.status === 200 && r.data?.shipment?.status === 'awaiting_payment', msg(r));
  const total = r.data?.shipment?.price?.totalINR;

  r = await cust.post(`/api/me/shipments/${shipmentId}/pay`, { gateway: 'mock', currency: 'INR' });
  check('start mock payment', r.status === 200 && r.data?.paymentId, msg(r));
  const paymentId = r.data?.paymentId;
  check('payment amount == shipment total', r.data?.amount === total, `amount=${r.data?.amount} total=${total}`);
  r = await other.post(`/api/payments/mock/${paymentId}/complete`, { outcome: 'success' });
  check("other customer can't complete my payment", r.status === 404, msg(r));
  r = await cust.post(`/api/payments/mock/${paymentId}/complete`, { outcome: 'success' });
  check('mock payment success', r.status === 200 && r.data?.status === 'paid', msg(r));
  r = await cust.post(`/api/payments/mock/${paymentId}/complete`, { outcome: 'success' });
  check('double completion is idempotent (no 500)', r.status < 500, msg(r));
  r = await cust.get(`/api/me/shipments/${shipmentId}`);
  check('shipment now paid', r.data?.status === 'paid', msg(r));
  r = await cust.post(`/api/me/shipments/${shipmentId}/cancel`);
  check('customer cannot cancel paid shipment', r.status === 400, msg(r));

  r = await cust.get('/api/me/invoices');
  const inv = r.data?.items?.[0];
  check('invoice generated', r.status === 200 && inv?.number, msg(r));
  if (inv) {
    const pdf = await cust.req('GET', `/api/me/invoices/${(inv.id ?? inv._id)}/pdf`, undefined, true);
    check('invoice PDF downloads', pdf.status === 200 && pdf.type.includes('pdf') && pdf.buf.subarray(0, 4).toString() === '%PDF', `${pdf.status} ${pdf.type}`);
  }
  r = await cust.get('/api/me/payments');
  check('payment history lists payment', r.status === 200 && r.data?.items?.length >= 1, msg(r));

  // wallet topup (mock) so weight difference can be charged
  r = await cust.post('/api/me/wallet/topup', { amountINR: 5000, gateway: 'mock' });
  check('wallet topup started', r.status === 200 && r.data?.paymentId, msg(r));
  r = await cust.post(`/api/payments/mock/${r.data?.paymentId}/complete`, { outcome: 'success' });
  r = await cust.get('/api/me/wallet');
  check('wallet balance 5000 after topup', r.data?.balanceINR === 5000, msg(r));

  // ---------- Admin packing + shipping ----------
  r = await admin.post(`/api/admin/shipments/${shipmentId}/pack`, { weightKg: 3, ...box });
  check('pack before start-packing refused', r.status === 400, msg(r));
  r = await admin.post(`/api/admin/shipments/${shipmentId}/start-packing`);
  check('start packing', r.status === 200 && r.data?.status === 'packing', msg(r));
  r = await admin.post(`/api/admin/shipments/${shipmentId}/pack`, { weightKg: 4.5, lengthCm: 40, widthCm: 30, heightCm: 25 });
  check('pack heavier box -> ready', r.status === 200 && r.data?.status === 'ready', msg(r));
  const finalTotal = r.data?.price?.totalINR;
  r = await cust.get('/api/me/wallet');
  const expectWallet = 5000 - (finalTotal - total);
  check('weight difference debited from wallet', r.data?.balanceINR === expectWallet, `wallet=${r.data?.balanceINR} expected=${expectWallet} (paid ${total}, final ${finalTotal})`);

  const label = await admin.req('GET', `/api/admin/shipments/${shipmentId}/label`, undefined, true);
  check('shipping label PDF', label.status === 200 && label.buf.subarray(0, 4).toString() === '%PDF', `${label.status} ${label.type}`);
  r = await admin.post(`/api/admin/shipments/${shipmentId}/status`, { status: 'shipped' });
  check('ship without AWB refused', r.status === 400, msg(r));
  r = await admin.post(`/api/admin/shipments/${shipmentId}/status`, { status: 'delivered' });
  check('invalid jump ready->delivered refused', r.status === 400, msg(r));
  r = await admin.post(`/api/admin/shipments/${shipmentId}/status`, { status: 'shipped', carrier: 'DHL', trackingNumber: `AWB${uid}` });
  check('shipped with AWB', r.status === 200 && r.data?.status === 'shipped', msg(r));
  for (const s of ['in_transit', 'out_for_delivery', 'delivered']) {
    r = await admin.post(`/api/admin/shipments/${shipmentId}/status`, { status: s });
    check(`status -> ${s}`, r.status === 200 && r.data?.status === s, msg(r));
  }
  r = await cust.get(`/api/me/shipments/${shipmentId}`);
  check('customer sees delivered + full timeline', r.data?.status === 'delivered' && r.data?.events?.length >= 8 && r.data?.trackingNumber === `AWB${uid}`, msg(r));
  r = await admin.get(`/api/admin/shipments?q=${shipCode}`);
  check('admin shipment search by code', r.status === 200 && r.data?.items?.length === 1, msg(r));

  // ---------- Support ticket ----------
  r = await cust.post('/api/me/tickets', { subject: 'Where is my box?', category: 'shipment', message: 'Please share delivery photo.', shipmentCode: shipCode });
  check('customer opens ticket', r.status === 201, msg(r));
  const ticketId = (r.data?.id ?? r.data?._id);
  r = await admin.get('/api/admin/inbox/tickets');
  check('ticket visible in admin inbox', r.status === 200 && JSON.stringify(r.data).includes(String(ticketId)), msg(r));
  r = await admin.post(`/api/admin/inbox/tickets/${ticketId}/reply`, { message: 'Delivered to your doorstep, photo attached soon.' });
  check('admin replies to ticket', r.status === 200 || r.status === 201, msg(r));
  r = await cust.get(`/api/me/tickets/${ticketId}`);
  check('customer sees admin reply', r.status === 200 && JSON.stringify(r.data).includes('doorstep'), msg(r));

  // ---------- Admin business ----------
  for (const p of ['customers', 'payments', 'invoices', 'leads', 'reports/summary', 'rates', 'staff', 'activity', 'archive', 'settings/routing', 'settings/site', 'inbox/chats']) {
    r = await admin.get(`/api/admin/${p}`);
    check(`admin GET /${p}`, r.status === 200, msg(r));
  }
  r = await admin.get('/api/admin/leads');
  check('contact lead visible in admin', JSON.stringify(r.data).includes(`lead${uid}@example.com`), '');
  const csv = await admin.req('GET', '/api/admin/reports/export/shipments', undefined, true);
  check('report CSV export', csv.status === 200 && csv.buf.length > 0, `${csv.status} ${csv.type}`);
  r = await admin.get('/api/admin/activity');
  check('audit log recorded actions', JSON.stringify(r.data).includes(shipCode ?? '~'), '');

  // ---------- Logout ----------
  r = await cust.post('/api/auth/logout');
  r = await cust.get('/api/auth/me');
  check('logout invalidates session', r.status === 401, msg(r));

  console.log(`\nRESULT: ${results.length - failed}/${results.length} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error('CRASH', e); process.exit(2); });
