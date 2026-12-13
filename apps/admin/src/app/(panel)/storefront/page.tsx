'use client';

// Website Pages & Policies: every page of the public website, grouped into
// main pages, the owner's own pages and legal policies.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { POLICY_SLUGS, RESERVED_SLUGS, type StorefrontPage } from '@tworoutes/shared';
import { Button, PageHeader, cn, formatDate } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';
import { useStaff } from '@/components/AdminShell';
import { Denied } from '@/components/kit';
import { EmptyState, ErrorState, LoadingState, Modal, useConfirm, useToast } from '@/components/feedback';
import { TextField } from '@/components/form';
import { loadPages } from '@/components/LinkField';
import { WEB_URL, idOf, itemsOf, previewUrl, slugify } from '@/lib/site';
import { useApi } from '@/lib/useApi';

type Row = StorefrontPage & { _id?: string };

const POLICY_TITLES: Record<string, string> = {
  privacy: 'Privacy Policy',
  terms: 'Terms & Conditions',
  'refund-policy': 'Refund Policy',
  'shipping-policy': 'Shipping Policy',
  'cancellation-policy': 'Cancellation Policy',
  'cookie-policy': 'Cookie Policy',
};
const UNDELETABLE = new Set(['privacy', 'terms']);

function NewPageDialog({ open, onClose, existing, preset }: { open: boolean; onClose: () => void; existing: Set<string>; preset?: { slug: string; title: string; kind: 'custom' | 'policy' } }) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setTitle(preset?.title ?? '');
      setSlug(preset?.slug ?? '');
      setSlugTouched(Boolean(preset));
      setError(null);
    }
  }, [open, preset]);

  const kind = preset?.kind ?? 'custom';
  const reserved = kind === 'custom' && (RESERVED_SLUGS as readonly string[]).includes(slug);
  const taken = existing.has(slug);
  const slugError = !slug ? undefined : !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? 'Use lower-case words joined by hyphens, e.g. student-shipping' : reserved ? 'This address is used by a built-in page. Please choose another.' : taken ? 'A page with this address already exists.' : undefined;
  const titleError = title && title.trim().length < 2 ? 'Please enter at least 2 characters' : undefined;

  async function create() {
    if (saving) return;
    if (!title.trim() || !slug || slugError || titleError) {
      setError(!title.trim() ? 'Please enter a page title.' : 'Please fix the page address.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body =
        kind === 'policy'
          ? { slug, kind, title: title.trim(), published: false, inSitemap: true, version: new Date().toISOString().slice(0, 10), effectiveDate: new Date().toISOString(), blocks: [{ id: 'policy-body', type: 'richText', visible: true, html: '' }], seo: { noIndex: false } }
          : { slug, kind, title: title.trim(), published: false, inSitemap: true, blocks: [], seo: { noIndex: false } };
      const saved = await api<Row>('/admin/storefront/pages', { body });
      void loadPages(true);
      toast.success('Page created. Add sections, then switch it on when ready.');
      router.push(`/storefront/${idOf(saved)}`);
    } catch (err) {
      console.error('[admin] create page failed', { slug }, err);
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={kind === 'policy' ? `Create ${title || 'policy'}` : 'Create a new page'}
      description={kind === 'policy' ? undefined : 'Give it a title. The web address is filled in for you.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void create()} loading={saving}>
            Create page
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextField
          label="Page title"
          help="Shown as the big heading at the top of the page, e.g. “Shipping for students”."
          value={title}
          onChange={(t) => {
            setTitle(t);
            if (!slugTouched) setSlug(slugify(t));
          }}
          max={120}
          counter
          required
          error={titleError}
        />
        <TextField
          label="Web address"
          help={
            <>
              The page will be at{' '}
              <span className="font-medium text-navy">
                {WEB_URL}/{slug || '…'}
              </span>
            </>
          }
          value={slug}
          disabled={kind === 'policy'}
          onChange={(s) => {
            setSlugTouched(true);
            setSlug(s.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-'));
          }}
          error={slugError}
          required
        />
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[15px] text-red-700">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

function PageList({ title, description, rows, onDelete, extra }: { title: string; description: string; rows: Row[]; onDelete?: (r: Row) => void; extra?: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-lg font-semibold text-navy">{title}</h2>
      <p className="mb-3 text-[15px] text-ink-mute">{description}</p>
      {rows.length === 0 && !extra ? (
        <EmptyState title="No pages here yet" />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {rows.map((r) => (
            <li key={idOf(r)} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:gap-4">
              <div className="min-w-0 flex-1">
                <Link href={`/storefront/${idOf(r)}`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-navy hover:underline">
                  {r.title || r.slug}
                </Link>
                <p className="truncate text-sm text-ink-mute">{r.slug === 'home' ? '/' : `/${r.slug}`}</p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium', r.published ? 'bg-teal-50 text-teal-700' : 'bg-gray-100 text-gray-700')}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                  {r.published ? 'Live' : 'Hidden'}
                </span>
                {r.kind === 'policy' && r.version && <span className="text-ink-mute">Version {r.version}</span>}
                <span className="text-ink-mute">Updated {formatDate(r.updatedAt)}</span>
              </div>
              <div className="flex gap-2">
                <Link href={`/storefront/${idOf(r)}`} className="inline-flex h-11 items-center rounded-full bg-navy px-5 text-sm font-semibold text-white hover:bg-navy-600">
                  Edit
                </Link>
                <a href={previewUrl(r.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold text-navy hover:bg-surface">
                  View
                </a>
                {onDelete && (r.kind === 'custom' || (r.kind === 'policy' && !UNDELETABLE.has(r.slug))) && (
                  <button type="button" onClick={() => onDelete(r)} aria-label={`Delete ${r.title || r.slug}`} className="inline-flex h-11 items-center rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50">
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
          {extra}
        </ul>
      )}
    </section>
  );
}

export default function StorefrontPages() {
  const { can } = useStaff();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<Row[] | { items: Row[] }>('/admin/storefront/pages?limit=100');
  const [creating, setCreating] = useState<null | { slug: string; title: string; kind: 'custom' | 'policy' } | 'custom'>(null);
  const rows = useMemo(() => itemsOf(data), [data]);
  const existing = useMemo(() => new Set(rows.map((r) => r.slug)), [rows]);
  const groups = useMemo(() => {
    const byTitle = (a: Row, b: Row) => (a.title ?? a.slug ?? '').localeCompare(b.title ?? b.slug ?? '');
    return {
      system: rows.filter((r) => r.kind === 'system').sort((a, b) => (a.slug === 'home' ? -1 : b.slug === 'home' ? 1 : byTitle(a, b))),
      custom: rows.filter((r) => r.kind === 'custom').sort(byTitle),
      policies: rows.filter((r) => r.kind === 'policy').sort(byTitle),
    };
  }, [rows]);
  const [deleting, setDeleting] = useState(false);
  if (!can('storefront')) return <Denied />;

  const { system, custom, policies } = groups;
  const missingPolicies = POLICY_SLUGS.filter((s) => !existing.has(s));

  async function remove(r: Row) {
    if (deleting) return;
    const ok = await confirm({ title: `Delete “${r.title}”?`, message: 'The page disappears from the website straight away. Links to it will show “page not found”. This cannot be undone.', confirmLabel: 'Delete page' });
    if (!ok) return;
    setDeleting(true);
    try {
      await api(`/admin/storefront/pages/${idOf(r)}`, { method: 'DELETE' });
      toast.success('Page deleted');
      void loadPages(true);
      reload();
    } catch (err) {
      console.error('[admin] delete page failed', { slug: r.slug }, err);
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Website pages & policies"
        subtitle="Change the text, pictures and sections of every page. Changes appear on the website a few seconds after you save."
        actions={<Button onClick={() => setCreating('custom')}>+ New page</Button>}
      />
      {loading && !data ? (
        <LoadingState label="Loading pages…" />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <>
          <PageList title="Main pages" description="The built-in pages of the website. You can edit everything on them, but not delete them." rows={system} />
          <PageList
            title="Your pages"
            description="Extra pages you created, e.g. a page for students or a festival offer."
            rows={custom}
            onDelete={remove}
            extra={
              custom.length === 0 ? (
                <li className="px-4 py-6 text-center">
                  <p className="text-[15px] text-ink-mute">You have not created any pages yet.</p>
                  <Button className="mt-3" variant="secondary" onClick={() => setCreating('custom')}>
                    Create a page
                  </Button>
                </li>
              ) : undefined
            }
          />
          <PageList
            title="Policies"
            description="Legal pages. Privacy Policy and Terms & Conditions are required and cannot be deleted."
            rows={policies}
            onDelete={remove}
            extra={
              missingPolicies.length > 0 ? (
                <li className="px-4 py-3">
                  <p className="mb-2 text-sm text-ink-mute">Missing policies:</p>
                  <div className="flex flex-wrap gap-2">
                    {missingPolicies.map((s) => (
                      <Button key={s} variant="secondary" onClick={() => setCreating({ slug: s, title: POLICY_TITLES[s] ?? s, kind: 'policy' })}>
                        + {POLICY_TITLES[s] ?? s}
                      </Button>
                    ))}
                  </div>
                </li>
              ) : undefined
            }
          />
        </>
      )}
      <NewPageDialog open={creating !== null} onClose={() => setCreating(null)} existing={existing} preset={creating && creating !== 'custom' ? creating : undefined} />
    </>
  );
}
