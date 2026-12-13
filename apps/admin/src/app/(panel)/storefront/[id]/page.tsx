'use client';

// Page editor: title, intro, header image, SEO and the section builder.
// Policies get a Word-like text editor with "Import from Word or PDF".

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { storefrontPageSchema, type Block, type StorefrontPage, type StorefrontPageInput } from '@tworoutes/shared';
import { Button, cn, formatDate } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { useStaff } from '@/components/AdminShell';
import { Denied } from '@/components/kit';
import { ErrorState, LoadingState, useConfirm, useToast, useUnsavedChanges } from '@/components/feedback';
import { FieldErrors, FormSection, SaveBar, TextField, Toggle, zodIssuesToErrors } from '@/components/form';
import { loadPages } from '@/components/LinkField';
import { ImagePicker, ImageUrlPicker } from '@/components/media/ImagePicker';
import { RichTextEditor } from '@/components/RichTextEditor';
import { SectionBuilder } from '@/components/blocks/SectionBuilder';
import { WEB_URL, pagePath, previewUrl, stripMeta } from '@/lib/site';

type Loaded = StorefrontPage & { _id?: string; createdAt?: string; __v?: number };
/** Form state: same as the page, but the effective date is a yyyy-mm-dd string for the date box. */
type Form = Omit<StorefrontPageInput, 'effectiveDate'> & { effectiveDate?: string };

const POLICY_BLOCK_ID = 'policy-body';

function toForm(p: Loaded): Form {
  const rest = stripMeta(p as unknown as Record<string, unknown>) as unknown as StorefrontPageInput;
  const date = rest.effectiveDate ? new Date(rest.effectiveDate as unknown as string) : null;
  const form: Form = {
    ...rest,
    blocks: Array.isArray(rest.blocks) ? rest.blocks : [],
    seo: { ...(rest.seo ?? {}), noIndex: rest.seo?.noIndex ?? false },
    effectiveDate: date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : undefined,
  };
  if (form.kind === 'policy' && !form.blocks.some((b) => b.type === 'richText')) {
    form.blocks = [{ id: POLICY_BLOCK_ID, type: 'richText', visible: true, html: '' }, ...form.blocks];
  }
  return form;
}

function GooglePreview({ title, description, path }: { title: string; description: string; path: string }) {
  const host = WEB_URL.replace(/^https?:\/\//, '');
  const t = title.length > 60 ? `${title.slice(0, 57)}…` : title;
  const d = description.length > 160 ? `${description.slice(0, 157)}…` : description;
  return (
    <div className="rounded-xl border border-line bg-white p-4" aria-label="Google result preview">
      <p className="mb-2 text-sm font-medium text-ink-mute">How it may look on Google</p>
      <p className="truncate text-sm text-[#202124]">
        {host}
        {path === '/' ? '' : ` › ${path.slice(1).replace(/\//g, ' › ')}`}
      </p>
      <p className="truncate text-[18px] leading-snug text-[#1a0dab]">{t || 'Page title'}</p>
      <p className="line-clamp-2 text-sm text-[#4d5156]">{d || 'Add a description so people know what the page is about.'}</p>
    </div>
  );
}

export default function PageEditor() {
  const { can } = useStaff();
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [snapshot, setSnapshot] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!id) return;
    const c = new AbortController();
    setLoadError(null);
    api<Loaded>(`/admin/storefront/pages/${id}`, { signal: c.signal })
      .then((p) => {
        const f = toForm(p);
        setLoaded(p);
        setForm(f);
        setSnapshot(JSON.stringify(f));
        setErrors({});
      })
      .catch((err: unknown) => {
        if ((err as Error).name === 'AbortError') return;
        console.error('[admin] load page failed', { id }, err);
        setLoadError(errorMessage(err));
      });
    return () => c.abort();
  }, [id, tick]);

  const dirty = useMemo(() => form !== null && JSON.stringify(form) !== snapshot, [form, snapshot]);
  useUnsavedChanges(dirty);

  if (!can('storefront')) return <Denied />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => setTick((t) => t + 1)} />;
  if (!form || !loaded) return <LoadingState label="Loading page…" />;

  const isPolicy = form.kind === 'policy';
  const isSystem = form.kind === 'system';
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const setSeo = (patch: Partial<Form['seo']>) => setForm((f) => (f ? { ...f, seo: { ...f.seo, ...patch } } : f));
  const policyIndex = form.blocks.findIndex((b) => b.type === 'richText');
  const policyBlock = policyIndex >= 0 ? (form.blocks[policyIndex] as Extract<Block, { type: 'richText' }>) : null;
  const setPolicyHtml = (html: string) =>
    setForm((f) => {
      if (!f) return f;
      const idx = f.blocks.findIndex((b) => b.type === 'richText');
      if (idx < 0) return { ...f, blocks: [{ id: POLICY_BLOCK_ID, type: 'richText', visible: true, html }, ...f.blocks] };
      return { ...f, blocks: f.blocks.map((b, i) => (i === idx ? { ...b, html } : b)) as Block[] };
    });

  async function save() {
    if (!form || saving) return;
    const payload = { ...form, effectiveDate: form.effectiveDate ? new Date(`${form.effectiveDate}T00:00:00Z`).toISOString() : undefined };
    const parsed = storefrontPageSchema.safeParse(payload);
    if (!parsed.success) {
      const errs = zodIssuesToErrors(parsed.error.issues);
      setErrors(errs);
      const n = Object.keys(errs).length;
      toast.error(`Please fix ${n} field${n === 1 ? '' : 's'} marked in red, then save again.`);
      window.setTimeout(() => document.querySelector('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const saved = await api<Loaded>(`/admin/storefront/pages/${id}`, { method: 'PUT', body: parsed.data as unknown as Record<string, unknown> });
      const next = saved && typeof saved === 'object' && 'slug' in saved ? toForm(saved) : form;
      setLoaded(saved && typeof saved === 'object' && 'slug' in saved ? saved : loaded);
      setForm(next);
      setSnapshot(JSON.stringify(next));
      setImported(null);
      void loadPages(true);
      toast.success('Saved. The website updates in a few seconds.');
    } catch (err) {
      console.error('[admin] save page failed', { id, slug: form.slug }, err);
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!form || saving) return;
    const ok = await confirm({ title: `Delete “${form.title}”?`, message: 'The page disappears from the website straight away. This cannot be undone.', confirmLabel: 'Delete page' });
    if (!ok) return;
    try {
      await api(`/admin/storefront/pages/${id}`, { method: 'DELETE' });
      setSnapshot(JSON.stringify(form));
      void loadPages(true);
      toast.success('Page deleted');
      router.push('/storefront');
    } catch (err) {
      console.error('[admin] delete page failed', { id }, err);
      toast.error(errorMessage(err));
    }
  }

  async function importDoc(file: File) {
    const okType = /\.(docx|pdf)$/i.test(file.name);
    if (!okType) {
      toast.error('Please choose a Word (.docx) or PDF file.');
      return;
    }
    if ((policyBlock?.html ?? '').replace(/<[^>]+>/g, '').trim()) {
      const go = await confirm({ title: 'Replace the current text?', message: 'The text in the editor will be replaced with the document. Nothing is saved until you press Save.', confirmLabel: 'Replace text', tone: 'primary' });
      if (!go) return;
    }
    const fd = new FormData();
    fd.append('file', file);
    setImporting(true);
    try {
      const res = await api<{ html: string }>('/admin/storefront/pages/import', { body: fd });
      if (!res?.html?.trim()) {
        toast.error('No text was found in that document. Is it a scanned image? Please try another file.');
        return;
      }
      setPolicyHtml(res.html);
      setImported(file.name);
      toast.info('Document imported. Please read it through, then press Save.');
    } catch (err) {
      console.error('[admin] import document failed', { name: file.name, size: file.size }, err);
      toast.error(errorMessage(err));
    } finally {
      setImporting(false);
    }
  }

  const path = pagePath(form.slug);
  const canDelete = form.kind === 'custom' || (isPolicy && form.slug !== 'privacy' && form.slug !== 'terms');

  return (
    <FieldErrors errors={errors}>
      <nav aria-label="Breadcrumb" className="mb-2 text-sm">
        <Link href="/storefront" className="inline-flex h-11 items-center font-medium text-teal hover:underline">
          ← All pages
        </Link>
      </nav>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-navy sm:text-2xl">{form.title || 'Untitled page'}</h1>
          <p className="mt-1 text-sm text-ink-mute">
            {isPolicy ? 'Policy' : isSystem ? 'Main page' : 'Your page'} · {path} · Last saved {formatDate(loaded.updatedAt, true)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={previewUrl(path)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-navy hover:bg-surface">
            Preview on website
          </a>
          {canDelete && (
            <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => void remove()}>
              Delete page
            </Button>
          )}
        </div>
      </div>
      {dirty && <p className="mb-4 rounded-xl bg-orange-50 px-4 py-2 text-sm text-orange-700">Preview shows the last saved version. Save first to see your changes on the website.</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <FormSection title="Page details" description="The heading and short text at the top of the page.">
            <TextField label="Page title" help="The big heading at the top of the page." value={form.title} onChange={(title) => set({ title })} path="title" max={120} counter required />
            {form.kind === 'custom' ? (
              <TextField
                label="Web address"
                help={`The page is at ${WEB_URL}/${form.slug || '…'}. Changing it breaks old links.`}
                value={form.slug}
                onChange={(slug) => set({ slug: slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-') })}
                path="slug"
                required
              />
            ) : (
              <p className="text-sm text-ink-mute">
                Web address: <span className="font-medium text-navy">{WEB_URL + path}</span> (fixed for built-in pages and policies)
              </p>
            )}
            {form.slug !== 'home' && <TextField label="Short intro (optional)" help="One line shown under the page title." value={form.intro} onChange={(intro) => set({ intro })} path="intro" max={300} counter multiline rows={2} />}
            {!isPolicy && form.slug !== 'home' && <ImagePicker label="Header picture (optional)" help="Wide picture behind the page title. Best size 1920×600." value={form.heroImage} onChange={(heroImage) => set({ heroImage })} path="heroImage" folder="misc" />}
            <Toggle label="Show this page on the website" help="Turn off to hide the page while you work on it. Visitors see “page not found”." checked={form.published} onChange={(published) => set({ published })} />
          </FormSection>

          {isPolicy ? (
            <FormSection
              title="Policy text"
              description="Type the policy here, or import it from a Word or PDF file."
              actions={
                <>
                  <Button variant="accent" size="lg" loading={importing} onClick={() => fileInput.current?.click()}>
                    Import from Word or PDF
                  </Button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    aria-label="Choose a Word or PDF file"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void importDoc(f);
                    }}
                  />
                </>
              }
            >
              {imported && (
                <p role="status" className="rounded-xl bg-teal-50 px-4 py-3 text-[15px] text-teal-700">
                  Imported from <b>{imported}</b>. Check headings, lists and links below, then press <b>Save changes</b>. Nothing is saved yet.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Version" help="Change the version when users must accept again." value={form.version} onChange={(version) => set({ version })} path="version" max={20} placeholder="2026-12-01" />
                <TextField label="Effective from" help="The date this version starts to apply." type="date" value={form.effectiveDate} onChange={(effectiveDate) => set({ effectiveDate: effectiveDate || undefined })} path="effectiveDate" />
              </div>
              <RichTextEditor label="Policy text" page value={policyBlock?.html ?? ''} onChange={setPolicyHtml} path={`blocks.${Math.max(policyIndex, 0)}.html`} minHeight={480} help="Use Heading for each numbered part. Tables are allowed." />
            </FormSection>
          ) : (
            <FormSection title="Sections" description="The building blocks of the page, top to bottom. Drag or use the arrows to change the order. The eye hides a section without deleting it.">
              <SectionBuilder blocks={form.blocks} onChange={(blocks) => set({ blocks })} />
            </FormSection>
          )}
        </div>

        <aside className="min-w-0 space-y-6">
          <FormSection title="Google & social sharing" description="How the page looks in Google results and when shared on WhatsApp or Facebook.">
            <TextField label="Google title" help="Leave empty to use the page title. Best under 60 characters." value={form.seo.title} onChange={(title) => setSeo({ title })} path="seo.title" max={70} counter />
            <TextField label="Google description" help="One or two sentences that make people click. Best 120–160 characters." value={form.seo.description} onChange={(description) => setSeo({ description })} path="seo.description" max={160} counter multiline rows={3} />
            <GooglePreview title={form.seo.title || form.title} description={form.seo.description || form.intro || ''} path={path} />
            <ImageUrlPicker label="Social sharing picture" help="Shown when the link is shared. Best size 1200×630. Empty = the default from Branding." value={form.seo.ogImage} onChange={(ogImage) => setSeo({ ogImage })} path="seo.ogImage" folder="brand" />
            <Toggle label="Hide from Google" help="Turn on for thank-you pages or drafts you don’t want in search results." checked={form.seo.noIndex} onChange={(noIndex) => setSeo({ noIndex })} />
            <Toggle label="List in sitemap" help="Helps Google find the page. Leave on for normal pages." checked={form.inSitemap} onChange={(inSitemap) => set({ inSitemap })} />
          </FormSection>
          {errors._form && <p className={cn('rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700')}>{errors._form}</p>}
        </aside>
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        onSave={() => void save()}
        onReset={async () => {
          const ok = await confirm({ title: 'Undo all changes?', message: 'Everything goes back to the last saved version.', confirmLabel: 'Undo changes', tone: 'primary' });
          if (ok) {
            setForm(JSON.parse(snapshot) as Form);
            setErrors({});
            setImported(null);
          }
        }}
      />
    </FieldErrors>
  );
}

