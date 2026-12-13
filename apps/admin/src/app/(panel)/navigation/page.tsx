'use client';

// Menus, Branding & SEO: header + footer menus, logo, default SEO,
// announcement bar, analytics, festival theme and the website contact details.

import { useEffect, useMemo, useState } from 'react';
import { brandingSchema, navigationSchema, siteSettingsSchema, type Branding, type Navigation } from '@tworoutes/shared';
import { PageHeader, cn } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { useStaff } from '@/components/AdminShell';
import { Denied } from '@/components/kit';
import { ErrorState, LoadingState, useConfirm, useToast, useUnsavedChanges } from '@/components/feedback';
import { FieldErrors, FormSection, RepeatableList, SaveBar, Tabs, TagInput, TextField, Toggle, zodIssuesToErrors } from '@/components/form';
import { LinkField } from '@/components/LinkField';
import { ImagePicker, ImageUrlPicker } from '@/components/media/ImagePicker';
import { ThemeTab } from '@/components/theme/ThemeTab';
import { previewUrl, stripMeta } from '@/lib/site';

type Tab = 'menus' | 'branding' | 'theme' | 'contact';
const TAB_KEYS: Tab[] = ['menus', 'branding', 'theme', 'contact'];
type NavLink = Navigation['header'][number];

/** Generic load → edit → validate → save hook used by the three tabs. */
function useEditable<T>(endpoint: string, fallback: T, normalise: (raw: unknown) => T) {
  const [value, setValue] = useState<T | null>(null);
  const [snapshot, setSnapshot] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError(null);
    api<unknown>(endpoint, { signal: c.signal })
      .then((raw) => {
        const v = raw ? normalise(raw) : fallback;
        setValue(v);
        setSnapshot(JSON.stringify(v));
      })
      .catch((err: unknown) => {
        if ((err as Error).name === 'AbortError') return;
        console.error('[admin] load failed', { endpoint }, err);
        setError(errorMessage(err));
      });
    return () => c.abort();
  }, [endpoint, tick]);
  const dirty = value !== null && JSON.stringify(value) !== snapshot;
  return { value, setValue, snapshot, setSnapshot, error, reload: () => setTick((t) => t + 1), dirty };
}

const DEFAULT_NAV: Navigation = { header: [], mobileExtra: [], footerColumns: [], headerCta: { loggedOutLabel: 'Sign up free', loggedInLabel: 'My account' } };
const DEFAULT_BRANDING: Branding = {
  defaultTitle: 'TwoRoutes – Shop from India, ship worldwide',
  titleTemplate: '%s | TwoRoutes',
  defaultDescription: 'Shop from any Indian store and ship to your door abroad with TwoRoutes.',
  keywords: [],
  announcement: { enabled: false, tone: 'navy' },
  verification: {},
  theme: { key: 'default', effects: true, decorateLogo: true },
  themeSchedule: [],
};

function LinkItem({ item, update }: { item: NavLink; update: (n: NavLink) => void }) {
  return (
    <>
      <TextField label="Link text" help="What visitors see, e.g. “Rates”." value={item.label} onChange={(label) => update({ ...item, label })} path="label" max={40} required />
      <LinkField label="Goes to" value={item.href} onChange={(href) => update({ ...item, href })} path="href" required />
      <Toggle label="Open in a new tab" help="Use for links to other websites." checked={item.newTab} onChange={(newTab) => update({ ...item, newTab })} />
    </>
  );
}

const newLink = (): NavLink => ({ label: 'New link', href: '/', newTab: false });

// =====================================================================
// Menus
// =====================================================================

function MenusTab({ onDirty }: { onDirty: (d: boolean) => void }) {
  const toast = useToast();
  const ed = useEditable<Navigation>('/admin/storefront/navigation', DEFAULT_NAV, (raw) => {
    const r = stripMeta(raw as Record<string, unknown>) as Partial<Navigation>;
    const list = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);
    return {
      ...DEFAULT_NAV,
      ...r,
      // Guard against null / missing arrays from older saved documents (they crashed the list editors).
      header: list(r.header),
      mobileExtra: list(r.mobileExtra),
      footerColumns: list(r.footerColumns).map((c) => ({ ...c, title: c?.title ?? '', links: list(c?.links) })),
      headerCta: { ...DEFAULT_NAV.headerCta, ...(r.headerCta ?? {}) },
    };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => onDirty(ed.dirty), [ed.dirty, onDirty]);
  if (ed.error) return <ErrorState message={ed.error} onRetry={ed.reload} />;
  const nav = ed.value;
  if (!nav) return <LoadingState />;
  const set = (patch: Partial<Navigation>) => ed.setValue({ ...nav, ...patch });

  async function save() {
    if (saving) return;
    const parsed = navigationSchema.safeParse(nav);
    if (!parsed.success) {
      setErrors(zodIssuesToErrors(parsed.error.issues));
      toast.error('Please fix the fields marked in red.');
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await api('/admin/storefront/navigation', { method: 'PUT', body: parsed.data });
      ed.setSnapshot(JSON.stringify(nav));
      toast.success('Menus saved. The website updates in a few seconds.');
    } catch (err) {
      console.error('[admin] save navigation failed', err);
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FieldErrors errors={errors}>
      <div className="space-y-6">
        <FormSection title="Header menu" description="Links across the top of every page (up to 8). Keep them short.">
          <RepeatableList label="Menu links" path="header" items={nav.header} max={8} addLabel="Add menu link" itemTitle={(l) => l?.label ?? ''} newItem={newLink} onChange={(header) => set({ header })} renderItem={(item, update) => <LinkItem item={item} update={update} />} />
        </FormSection>
        <FormSection title="Extra links on phones" description="Only shown in the phone menu, under the main links (e.g. Blog, Contact).">
          <RepeatableList label="Phone-only links" path="mobileExtra" items={nav.mobileExtra} max={8} addLabel="Add phone link" itemTitle={(l) => l?.label ?? ''} newItem={newLink} onChange={(mobileExtra) => set({ mobileExtra })} renderItem={(item, update) => <LinkItem item={item} update={update} />} />
        </FormSection>
        <FormSection title="Header button" description="The orange button at the top right.">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Text for visitors" help="Shown to people who are not logged in." value={nav.headerCta.loggedOutLabel} onChange={(loggedOutLabel) => set({ headerCta: { ...nav.headerCta, loggedOutLabel } })} path="headerCta.loggedOutLabel" max={30} required />
            <TextField label="Text for customers" help="Shown to people who are logged in." value={nav.headerCta.loggedInLabel} onChange={(loggedInLabel) => set({ headerCta: { ...nav.headerCta, loggedInLabel } })} path="headerCta.loggedInLabel" max={30} required />
          </div>
        </FormSection>
        <FormSection title="Footer" description="The dark area at the bottom of every page.">
          <TextField label="Footer tagline" help="One or two sentences under the logo." value={nav.footerTagline} onChange={(footerTagline) => set({ footerTagline })} path="footerTagline" max={300} counter multiline rows={2} />
          <RepeatableList
            label="Footer columns"
            help="Up to 5 columns, each with a title and up to 10 links."
            path="footerColumns"
            items={nav.footerColumns}
            max={5}
            addLabel="Add column"
            itemTitle={(c) => c?.title ?? ''}
            newItem={() => ({ title: 'New column', links: [] })}
            onChange={(footerColumns) => set({ footerColumns })}
            renderItem={(col, update) => (
              <>
                <TextField label="Column title" help="e.g. “Company” or “Help”." value={col.title} onChange={(title) => update({ ...col, title })} path="title" max={40} required />
                <RepeatableList label="Links" path="links" items={col.links} max={10} addLabel="Add link" itemTitle={(l) => l?.label ?? ''} newItem={newLink} onChange={(links) => update({ ...col, links })} renderItem={(item, upd) => <LinkItem item={item} update={upd} />} />
              </>
            )}
          />
          <TextField label="Small print" help="Shown at the very bottom, e.g. “GSTIN 07ABC…”. The © year is added automatically." value={nav.footerNote} onChange={(footerNote) => set({ footerNote })} path="footerNote" max={200} counter />
        </FormSection>
      </div>
      <SaveBar dirty={ed.dirty} saving={saving} onSave={() => void save()} onReset={() => ed.setValue(JSON.parse(ed.snapshot) as Navigation)} saveLabel="Save menus" />
    </FieldErrors>
  );
}

// =====================================================================
// Branding & SEO
// =====================================================================

const TONES = [
  { value: 'navy', label: 'Dark', swatch: 'bg-navy' },
  { value: 'orange', label: 'Orange', swatch: 'bg-orange' },
  { value: 'teal', label: 'Green-blue', swatch: 'bg-teal' },
] as const;

function BrandingTab({ onDirty }: { onDirty: (d: boolean) => void }) {
  const toast = useToast();
  const ed = useEditable<Branding>('/admin/storefront/branding', DEFAULT_BRANDING, (raw) => {
    const r = stripMeta(raw as Record<string, unknown>) as Partial<Branding>;
    return {
      ...DEFAULT_BRANDING,
      ...r,
      announcement: { ...DEFAULT_BRANDING.announcement, ...(r.announcement ?? {}) },
      verification: { ...(r.verification ?? {}) },
      // Festival theme + yearly plan are edited on their own tab; kept here unchanged so saving branding never drops them.
      theme: { ...DEFAULT_BRANDING.theme, ...(r.theme ?? {}) },
      themeSchedule: Array.isArray(r.themeSchedule) ? r.themeSchedule : [],
      keywords: Array.isArray(r.keywords) ? r.keywords : [],
    };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => onDirty(ed.dirty), [ed.dirty, onDirty]);
  if (ed.error) return <ErrorState message={ed.error} onRetry={ed.reload} />;
  const b = ed.value;
  if (!b) return <LoadingState />;
  const set = (patch: Partial<Branding>) => ed.setValue({ ...b, ...patch });
  const ann = b.announcement;

  async function save() {
    if (saving) return;
    const parsed = brandingSchema.safeParse(b);
    if (!parsed.success) {
      setErrors(zodIssuesToErrors(parsed.error.issues));
      toast.error('Please fix the fields marked in red.');
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await api('/admin/storefront/branding', { method: 'PUT', body: parsed.data as unknown as Record<string, unknown> });
      ed.setSnapshot(JSON.stringify(b));
      toast.success('Branding saved. The website updates in a few seconds.');
    } catch (err) {
      console.error('[admin] save branding failed', err);
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FieldErrors errors={errors}>
      <div className="space-y-6">
        <FormSection title="Logo & icons" description="Upload in the Image Library (folder “Brand & logo”) or straight from here.">
          <ImagePicker label="Logo" help="Used on white backgrounds (header). SVG or PNG, about 320×80." value={b.logo} onChange={(logo) => set({ logo })} path="logo" folder="brand" />
          <ImagePicker label="Light logo" help="White version for dark backgrounds (footer, dark sections)." value={b.logoLight} onChange={(logoLight) => set({ logoLight })} path="logoLight" folder="brand" />
          <ImageUrlPicker label="Browser tab icon (favicon)" help="Small square picture shown in the browser tab. SVG or PNG, 512×512." value={b.favicon} onChange={(favicon) => set({ favicon })} path="favicon" folder="brand" />
          <ImagePicker label="Default social sharing picture" help="Shown when a page without its own picture is shared on WhatsApp or Facebook. 1200×630." value={b.ogDefault} onChange={(ogDefault) => set({ ogDefault })} path="ogDefault" folder="brand" />
        </FormSection>

        <FormSection title="Announcement bar" description="A thin coloured strip above the header for news or offers.">
          <Toggle label="Show the announcement bar" help="Turn off when the offer ends." checked={ann.enabled} onChange={(enabled) => set({ announcement: { ...ann, enabled } })} />
          {ann.enabled && (
            <>
              <TextField label="Message" help="Short, e.g. “Diwali offer: 10% off all shipments till 5 Nov”." value={ann.text} onChange={(text) => set({ announcement: { ...ann, text } })} path="announcement.text" max={160} counter required />
              <LinkField label="Link (optional)" value={ann.href} onChange={(href) => set({ announcement: { ...ann, href: href || undefined } })} path="announcement.href" />
              <fieldset className="min-w-0">
                <legend className="mb-1.5 text-[15px] font-medium text-ink">Colour</legend>
                <div className="flex flex-wrap gap-2">
                  {TONES.map((t) => (
                    <label key={t.value} className={cn('flex h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-[15px]', ann.tone === t.value ? 'border-navy ring-2 ring-navy/20' : 'border-line')}>
                      <input type="radio" name="ann-tone" className="sr-only" checked={ann.tone === t.value} onChange={() => set({ announcement: { ...ann, tone: t.value } })} />
                      <span className={cn('h-5 w-5 rounded-full', t.swatch)} aria-hidden="true" />
                      {t.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className={cn('rounded-lg px-4 py-2 text-center text-sm font-medium text-white', TONES.find((t) => t.value === ann.tone)?.swatch, ann.tone === 'orange' && 'text-navy')} aria-label="Preview">
                {ann.text || 'Your message here'}
              </div>
            </>
          )}
        </FormSection>

        <FormSection title="Default Google settings" description="Used for any page that does not have its own Google title or description.">
          <TextField label="Home page Google title" help="The title of the website in Google. Best under 60 characters." value={b.defaultTitle} onChange={(defaultTitle) => set({ defaultTitle })} path="defaultTitle" max={70} counter required />
          <TextField label="Title pattern for other pages" help="%s is replaced by the page title, e.g. “%s | TwoRoutes” gives “Rates | TwoRoutes”." value={b.titleTemplate} onChange={(titleTemplate) => set({ titleTemplate })} path="titleTemplate" max={40} required />
          <TextField label="Default Google description" help="Two short sentences about the business (20–160 characters)." value={b.defaultDescription} onChange={(defaultDescription) => set({ defaultDescription })} path="defaultDescription" max={160} counter multiline rows={3} required />
          <TagInput label="Keywords" help="Words people search for, e.g. “courier from India”. Press Enter after each. Up to 20." value={b.keywords} onChange={(keywords) => set({ keywords })} path="keywords" max={20} />
        </FormSection>

        <FormSection title="Business hours" description="Shown on the Contact page and in the footer.">
          <TextField label="Opening hours" help="e.g. “Mon–Sat, 10 am – 7 pm IST”." value={b.businessHours} onChange={(businessHours) => set({ businessHours })} path="businessHours" max={120} />
        </FormSection>

        <FormSection title="Google, Bing & analytics" description="Codes from Google Search Console, Bing Webmaster Tools and Google Analytics. Ask your developer if unsure.">
          <TextField label="Google verification code" help="Only the code from the “HTML tag” option (the part inside content=“…”)." value={b.verification.google} onChange={(google) => set({ verification: { ...b.verification, google } })} path="verification.google" max={100} />
          <TextField label="Bing verification code" help="The code from Bing Webmaster Tools (msvalidate.01)." value={b.verification.bing} onChange={(bing) => set({ verification: { ...b.verification, bing } })} path="verification.bing" max={100} />
          <TextField label="Google Analytics ID" help="Starts with G-, e.g. G-AB12CD34EF. Empty = no analytics." value={b.gaMeasurementId} onChange={(gaMeasurementId) => set({ gaMeasurementId: gaMeasurementId.trim().toUpperCase() })} path="gaMeasurementId" max={30} placeholder="G-XXXXXXXXXX" />
        </FormSection>

        <p className="text-[15px] text-ink-mute">Festival decorations (Diwali, Christmas, Holi…) are set on the “Festival theme” tab.</p>
      </div>
      <SaveBar dirty={ed.dirty} saving={saving} onSave={() => void save()} onReset={() => ed.setValue(JSON.parse(ed.snapshot) as Branding)} saveLabel="Save branding" />
    </FieldErrors>
  );
}

// =====================================================================
// Contact details (was CMS → Website details)
// =====================================================================

interface SiteSettings {
  companyName: string;
  legalName?: string;
  gstin?: string;
  supportEmail: string;
  contactEmail: string;
  phone: string;
  whatsapp: string;
  officeAddress: string;
  warehouseAddress: { line1: string; line2?: string; city: string; state: string; postalCode: string; phone: string };
  social: Record<string, string>;
  mapEmbedUrl?: string;
}
const SOCIAL = [
  ['facebook', 'Facebook'],
  ['instagram', 'Instagram'],
  ['youtube', 'YouTube'],
  ['linkedin', 'LinkedIn'],
  ['x', 'X (Twitter)'],
] as const;
const EMPTY_SITE: SiteSettings = { companyName: '', supportEmail: '', contactEmail: '', phone: '', whatsapp: '', officeAddress: '', warehouseAddress: { line1: '', city: '', state: '', postalCode: '', phone: '' }, social: {} };

function ContactTab({ onDirty }: { onDirty: (d: boolean) => void }) {
  const toast = useToast();
  const ed = useEditable<SiteSettings>('/admin/settings/site', EMPTY_SITE, (raw) => {
    const r = stripMeta(raw as Record<string, unknown>) as Partial<SiteSettings>;
    return { ...EMPTY_SITE, ...r, warehouseAddress: { ...EMPTY_SITE.warehouseAddress, ...(r.warehouseAddress ?? {}) }, social: { ...(r.social ?? {}) } };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => onDirty(ed.dirty), [ed.dirty, onDirty]);
  if (ed.error) return <ErrorState message={ed.error} onRetry={ed.reload} />;
  const s = ed.value;
  if (!s) return <LoadingState />;
  const set = (patch: Partial<SiteSettings>) => ed.setValue({ ...s, ...patch });
  const setW = (k: keyof SiteSettings['warehouseAddress']) => (v: string) => set({ warehouseAddress: { ...s.warehouseAddress, [k]: v } });

  async function save() {
    if (!s || saving) return;
    const social = Object.fromEntries(Object.entries(s.social ?? {}).filter(([, v]) => typeof v === 'string' && v.trim()));
    const body = { ...s, social };
    const parsed = siteSettingsSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(zodIssuesToErrors(parsed.error.issues));
      toast.error('Please fix the fields marked in red.');
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await api('/admin/settings/site', { method: 'PUT', body: parsed.data as unknown as Record<string, unknown> });
      ed.setSnapshot(JSON.stringify(s));
      toast.success('Contact details saved. The website updates in a few seconds.');
    } catch (err) {
      console.error('[admin] save site settings failed', err);
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <FieldErrors errors={errors}>
      <div className="space-y-6">
        <FormSection title="Business" description="Shown in the footer, on invoices and on the Contact page.">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="Brand name" help="e.g. TwoRoutes" value={s.companyName} onChange={(companyName) => set({ companyName })} path="companyName" required max={120} />
            <TextField label="Legal company name" help="As registered, e.g. “TwoRoutes Logistics Pvt Ltd”." value={s.legalName} onChange={(legalName) => set({ legalName })} path="legalName" max={160} />
            <TextField label="GSTIN" help="Printed on GST invoices." value={s.gstin} onChange={(gstin) => set({ gstin: gstin.toUpperCase() })} path="gstin" max={20} />
          </div>
        </FormSection>
        <FormSection title="How customers reach you">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField label="Phone" help="With country code, e.g. +91 98xxxxxxx." type="tel" value={s.phone} onChange={(phone) => set({ phone })} path="phone" required />
            <TextField label="WhatsApp number" help="With country code. Used for the WhatsApp button." type="tel" value={s.whatsapp} onChange={(whatsapp) => set({ whatsapp })} path="whatsapp" required />
            <TextField label="Contact email" help="General enquiries (contactus@…)." type="email" value={s.contactEmail} onChange={(contactEmail) => set({ contactEmail })} path="contactEmail" required />
            <TextField label="Support email" help="Customer help (support@…)." type="email" value={s.supportEmail} onChange={(supportEmail) => set({ supportEmail })} path="supportEmail" required />
          </div>
          <TextField label="Office address" help="Shown on the Contact page." value={s.officeAddress} onChange={(officeAddress) => set({ officeAddress })} path="officeAddress" multiline rows={2} required max={400} />
          <TextField label="Google Maps link (optional)" help="In Google Maps: Share → Embed a map → copy the link inside src=&quot;…&quot;." value={s.mapEmbedUrl} onChange={(mapEmbedUrl) => set({ mapEmbedUrl })} path="mapEmbedUrl" max={1000} />
        </FormSection>
        <FormSection title="Main warehouse address" description="Customers’ Indian shopping address (with their Suite ID). Other countries’ warehouses are set in Shipping Countries.">
          <TextField label="Address line 1" value={s.warehouseAddress.line1} onChange={setW('line1')} path="warehouseAddress.line1" required help="Building, street." />
          <TextField label="Address line 2 (optional)" value={s.warehouseAddress.line2} onChange={setW('line2')} path="warehouseAddress.line2" help="Area, landmark." />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="City" value={s.warehouseAddress.city} onChange={setW('city')} path="warehouseAddress.city" required />
            <TextField label="State" value={s.warehouseAddress.state} onChange={setW('state')} path="warehouseAddress.state" required />
            <TextField label="PIN code" value={s.warehouseAddress.postalCode} onChange={setW('postalCode')} path="warehouseAddress.postalCode" required inputMode="numeric" />
            <TextField label="Warehouse phone" type="tel" value={s.warehouseAddress.phone} onChange={setW('phone')} path="warehouseAddress.phone" required />
          </div>
        </FormSection>
        <FormSection title="Social media (optional)" description="Full links to your pages. Empty boxes are hidden on the website.">
          <div className="grid gap-4 md:grid-cols-2">
            {SOCIAL.map(([k, label]) => (
              <TextField key={k} label={label} help={`e.g. https://${k === 'x' ? 'x' : k}.com/tworoutes`} type="url" value={s.social[k]} onChange={(v) => set({ social: { ...s.social, [k]: v.trim() } })} path={`social.${k}`} />
            ))}
          </div>
        </FormSection>
      </div>
      <SaveBar dirty={ed.dirty} saving={saving} onSave={() => void save()} onReset={() => ed.setValue(JSON.parse(ed.snapshot) as SiteSettings)} saveLabel="Save contact details" />
    </FieldErrors>
  );
}

export default function NavigationPage() {
  const { can } = useStaff();
  const confirm = useConfirm();
  const [tab, setTab] = useState<Tab>('menus');
  // Deep link: /navigation?tab=theme
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (wanted && (TAB_KEYS as string[]).includes(wanted)) setTab(wanted as Tab);
  }, []);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  const tabs = useMemo<[Tab, string][]>(() => {
    const t: [Tab, string][] = [
      ['menus', 'Menus'],
      ['branding', 'Branding & SEO'],
      ['theme', 'Festival theme'],
    ];
    if (can('cms') || can('navigation')) t.push(['contact', 'Contact details']);
    return t;
  }, [can]);
  if (!can('navigation')) return <Denied />;

  return (
    <>
      <PageHeader
        title="Menus, branding & SEO"
        subtitle="The header, footer, logo, Google settings, festival theme and contact details used on every page."
        actions={
          <a href={previewUrl('/')} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-navy hover:bg-surface">
            Preview on website
          </a>
        }
      />
      <Tabs
        label="Settings"
        tabs={tabs}
        value={tab}
        onChange={async (t) => {
          if (t === tab) return;
          if (dirty && !(await confirm({ title: 'Leave without saving?', message: 'Your changes on this tab will be lost.', confirmLabel: 'Leave without saving' }))) return;
          setDirty(false);
          setTab(t);
        }}
      />
      {tab === 'menus' && <MenusTab onDirty={setDirty} />}
      {tab === 'branding' && <BrandingTab onDirty={setDirty} />}
      {tab === 'theme' && <ThemeTab onDirty={setDirty} />}
      {tab === 'contact' && <ContactTab onDirty={setDirty} />}
    </>
  );
}
