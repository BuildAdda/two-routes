'use client';

// Image library (Google Drive or local storage). Used full-page in /media
// (manage mode) and inside the <ImagePicker> modal (pick mode).

import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { MEDIA_FOLDERS, MEDIA_NAME_RX, type MediaAsset, type MediaFolder } from '@tworoutes/shared';
import { Button, cn } from '@tworoutes/ui';
import { ApiClientError, api, errorMessage } from '@tworoutes/ui/api';
import { EmptyState, ErrorState, LoadingState, Modal, useConfirm, useToast } from '../feedback';
import { SelectField, TextField } from '../form';
import { formatBytes, idOf, slugify } from '@/lib/site';

export type Asset = MediaAsset & { _id?: string };
interface MediaStatus {
  provider: 'drive' | 'local';
  folderUrl?: string;
}

export const FOLDER_LABEL: Record<MediaFolder, string> = {
  brand: 'Brand & logo',
  home: 'Home page',
  'how-it-works': 'How it works',
  services: 'Services',
  about: 'About us',
  rates: 'Rates',
  contact: 'Contact',
  stores: 'Store logos',
  'ship-to': 'Country pages',
  banners: 'Banners',
  blog: 'Blog',
  policies: 'Policies',
  themes: 'Festival themes',
  misc: 'Other',
};
export const FOLDER_OPTIONS = MEDIA_FOLDERS.map((f) => ({ value: f, label: FOLDER_LABEL[f] }));

const PAGE_SIZE = 40;

function assetsOf(data: unknown): Asset[] {
  if (Array.isArray(data)) return data as Asset[];
  if (data && typeof data === 'object') {
    const d = data as { items?: Asset[]; assets?: Asset[]; id?: string; _id?: string };
    if (Array.isArray(d.items)) return d.items;
    if (Array.isArray(d.assets)) return d.assets;
    if (d.id || d._id) return [data as Asset];
  }
  return [];
}

/** Human description of one "where used" entry returned by the API. */
function describeUsage(u: unknown): string {
  if (typeof u === 'string') return u;
  if (u && typeof u === 'object') {
    const o = u as Record<string, unknown>;
    const parts = [o.title ?? o.label ?? o.name, o.where ?? o.kind ?? o.type ?? o.collection, o.field ?? o.path ?? o.slug].filter((x) => typeof x === 'string' && x);
    if (parts.length > 0) return parts.join(' – ');
  }
  return 'A page or section on the website';
}

// =====================================================================
// Upload dialog
// =====================================================================

interface Pending {
  file: File;
  preview: string;
  name: string;
  alt: string;
  screen: '' | 'desktop' | 'mobile';
  description: string;
  nameTouched: boolean;
  status: 'ready' | 'uploading' | 'done' | 'error';
  error?: string;
}

function extOf(file: File): string {
  const fromName = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  if (fromName) return fromName === 'jpg' || fromName === 'jpeg' ? fromName : fromName;
  const fromType = file.type.split('/')[1]?.replace('svg+xml', 'svg').replace('x-icon', 'ico');
  return fromType ?? 'webp';
}

export function suggestName(folder: string, section: string, description: string, screen: string, ext: string): string {
  const parts = [folder, slugify(section, 30) || 'image', slugify(description, 50) || 'photo'];
  if (screen) parts.push(screen);
  return `${parts.join('-').replace(/-+/g, '-')}.${ext}`;
}

function UploadDialog({ open, onClose, defaultFolder, onUploaded }: { open: boolean; onClose: () => void; defaultFolder: MediaFolder; onUploaded: (assets: Asset[]) => void }) {
  const toast = useToast();
  const [folder, setFolder] = useState<MediaFolder>(defaultFolder);
  const [section, setSection] = useState('');
  const [items, setItems] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Object URLs for the thumbnails: revoked when the dialog resets or closes for good
  // (not on every edit — that would break the previews while the user types).
  const previews = useRef<Set<string>>(new Set());
  const revokeAll = () => {
    previews.current.forEach((u) => URL.revokeObjectURL(u));
    previews.current.clear();
  };
  useEffect(() => revokeAll, []);

  useEffect(() => {
    if (open) {
      revokeAll();
      setFolder(defaultFolder);
      setItems([]);
      setSection('');
    }
  }, [open, defaultFolder]);

  // Keep suggested names in step with folder / section / screen until the user edits the name.
  useEffect(() => {
    setItems((all) => all.map((p) => (p.nameTouched ? p : { ...p, name: suggestName(folder, section, p.description, p.screen, extOf(p.file)) })));
  }, [folder, section]);

  const addFiles = (files: FileList | File[]) => {
    const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(svg|ico|webp|avif)$/i.test(f.name));
    if (list.length === 0) {
      toast.error('Please choose image files (JPG, PNG, WebP, SVG).');
      return;
    }
    setItems((all) => [
      ...all,
      ...list.map((file) => {
        const base = file.name.replace(/\.[^.]+$/, '');
        const screen: Pending['screen'] = /mobile|mweb/i.test(base) ? 'mobile' : /desktop|dweb/i.test(base) ? 'desktop' : '';
        const description = slugify(base.replace(/[-_ ]?(mobile|desktop|mweb|dweb)$/i, ''), 50);
        const conforms = MEDIA_NAME_RX.test(file.name.toLowerCase()) && file.name.toLowerCase().startsWith(`${folder}-`);
        return {
          file,
          preview: (() => {
            const u = URL.createObjectURL(file);
            previews.current.add(u);
            return u;
          })(),
          description,
          screen,
          name: conforms ? file.name.toLowerCase() : suggestName(folder, section, description, screen, extOf(file)),
          nameTouched: conforms,
          alt: '',
          status: 'ready' as const,
        };
      }),
    ]);
  };

  const update = (i: number, patch: Partial<Pending>) => setItems((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const problems = (p: Pending, i: number): string[] => {
    const out: string[] = [];
    if (!MEDIA_NAME_RX.test(p.name)) out.push('File name: use lower-case words joined by hyphens, ending in .webp / .png / .jpg / .svg');
    if (items.some((o, j) => j !== i && o.name === p.name)) out.push('Two files have the same name');
    if (p.alt.trim().length < 3) out.push('Describe the image (at least 3 characters) — this is read aloud to blind visitors and helps Google');
    if (p.file.size > 10 * 1024 * 1024) out.push('This file is larger than 10 MB. Please make it smaller first.');
    return out;
  };

  async function uploadAll() {
    if (busy) return;
    const invalid = items.some((p, i) => p.status !== 'done' && problems(p, i).length > 0);
    if (invalid) {
      toast.error('Please fix the highlighted fields first.');
      return;
    }
    setBusy(true);
    const uploaded: Asset[] = [];
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p || p.status === 'done') continue;
      update(i, { status: 'uploading', error: undefined });
      const fd = new FormData();
      fd.append('files', p.file, p.name);
      fd.append('folder', folder);
      fd.append('alt', p.alt.trim());
      fd.append('name', p.name);
      try {
        // Sequential on purpose: keeps Drive quota happy and progress readable.
        // eslint-disable-next-line no-await-in-loop
        const res = await api<unknown>('/admin/media', { body: fd });
        uploaded.push(...assetsOf(res));
        update(i, { status: 'done' });
      } catch (err) {
        console.error('[admin] media upload failed', { name: p.name, folder }, err);
        update(i, { status: 'error', error: errorMessage(err) });
      }
    }
    setBusy(false);
    if (uploaded.length > 0) {
      toast.success(`${uploaded.length} image${uploaded.length === 1 ? '' : 's'} uploaded`);
      onUploaded(uploaded);
    }
  }

  const allDone = items.length > 0 && items.every((p) => p.status === 'done');
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="Upload images"
      description="Add one or more pictures. Each one needs a short description."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {allDone ? 'Close' : 'Cancel'}
          </Button>
          {!allDone && (
            <Button onClick={() => void uploadAll()} loading={busy} disabled={items.length === 0}>
              Upload {items.length > 0 ? `${items.filter((p) => p.status !== 'done').length} image(s)` : ''}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Folder" help="Where the picture is used. Keeps the library tidy." value={folder} onChange={(v) => setFolder(v as MediaFolder)} options={FOLDER_OPTIONS} />
          <TextField label="Section" help="Which part of the page, e.g. hero, steps, logo. Used in the file name." value={section} onChange={setSection} placeholder="hero" />
        </div>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          className={cn('flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center', drag ? 'border-teal bg-teal-50' : 'border-line bg-surface')}
        >
          <p className="text-[15px] font-medium text-navy">Drag & drop pictures here</p>
          <p className="text-sm text-ink-mute">or</p>
          <Button variant="secondary" onClick={() => input.current?.click()}>
            Choose files
          </Button>
          <input
            ref={input}
            type="file"
            accept="image/*,.svg,.ico,.webp,.avif"
            multiple
            className="sr-only"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <p className="text-sm text-ink-mute">Best: WebP or PNG, under 500 KB. Banners: desktop 1920×640, mobile 750×900.</p>
        </div>
        {items.length > 0 && (
          <ul className="space-y-3">
            {items.map((p, i) => {
              const errs = p.status === 'done' ? [] : problems(p, i);
              return (
                <li key={p.preview} className="rounded-xl border border-line p-3">
                  <div className="flex gap-3">
                    <img src={p.preview} alt="" className="h-20 w-20 shrink-0 rounded-lg border border-line bg-surface object-contain" />
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm text-ink-mute">
                          {p.file.name} · {formatBytes(p.file.size)}
                        </p>
                        {p.status === 'done' && <span className="text-sm font-semibold text-teal">Uploaded ✓</span>}
                        {p.status === 'uploading' && <span className="text-sm text-ink-mute">Uploading…</span>}
                        {p.status !== 'done' && p.status !== 'uploading' && (
                          <button type="button" className="h-11 px-2 text-sm font-medium text-red-600" onClick={() => setItems((all) => all.filter((_, j) => j !== i))}>
                            Remove
                          </button>
                        )}
                      </div>
                      {p.status !== 'done' && (
                        <>
                          <TextField
                            label="Describe the picture (alt text)"
                            help="What is in the picture? e.g. “Parcel being packed in our Delhi warehouse”."
                            value={p.alt}
                            onChange={(alt) => update(i, { alt })}
                            max={160}
                            counter
                            required
                          />
                          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                            <TextField
                              label="File name"
                              help="Suggested automatically: folder-section-description.webp"
                              value={p.name}
                              onChange={(name) => update(i, { name: name.toLowerCase().replace(/\s+/g, '-'), nameTouched: true })}
                            />
                            <SelectField
                              label="Screen"
                              value={p.screen}
                              onChange={(s) => {
                                const screen = s as Pending['screen'];
                                update(i, { screen, ...(p.nameTouched ? {} : { name: suggestName(folder, section, p.description, screen, extOf(p.file)) }) });
                              }}
                              options={[
                                { value: '', label: 'All screens' },
                                { value: 'desktop', label: 'Desktop only' },
                                { value: 'mobile', label: 'Mobile only' },
                              ]}
                            />
                          </div>
                          {errs.length > 0 && (
                            <ul className="list-disc space-y-0.5 pl-5 text-sm text-red-600">
                              {errs.map((e) => (
                                <li key={e}>{e}</li>
                              ))}
                            </ul>
                          )}
                          {p.error && (
                            <p role="alert" className="text-sm font-medium text-red-600">
                              Upload failed: {p.error}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}

// =====================================================================
// Edit dialog (manage mode)
// =====================================================================

function EditDialog({ asset, onClose, onSaved, onDeleted }: { asset: Asset | null; onClose: () => void; onSaved: (a: Asset) => void; onDeleted: (id: string) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [alt, setAlt] = useState('');
  const [name, setName] = useState('');
  const [folder, setFolder] = useState<MediaFolder>('misc');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (asset) {
      setAlt(asset.alt ?? '');
      setName(asset.name ?? '');
      setFolder(asset.folder ?? 'misc');
      setError(null);
    }
  }, [asset]);
  if (!asset) return null;
  const id = idOf(asset);
  const nameError = MEDIA_NAME_RX.test(name) ? undefined : 'Use lower-case words joined by hyphens, e.g. home-hero-sale-desktop.webp';
  const altError = alt.trim().length < 3 ? 'Please describe the picture (at least 3 characters)' : undefined;

  async function save() {
    if (!asset || nameError || altError || saving || removing) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await api<Asset>(`/admin/media/${id}`, { method: 'PUT', body: { alt: alt.trim(), name, folder } });
      toast.success('Image details saved');
      onSaved({ ...asset, ...(saved && typeof saved === 'object' ? saved : {}), alt: alt.trim(), name, folder });
    } catch (err) {
      console.error('[admin] media update failed', { id }, err);
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (saving || removing) return;
    setRemoving(true);
    try {
      await removeInner();
    } finally {
      setRemoving(false);
    }
  }

  async function removeInner() {
    let usage: unknown[] = [];
    let usageUnknown = false;
    try {
      const res = await api<unknown>(`/admin/media/${id}/usage`);
      usage = Array.isArray(res) ? res : Array.isArray((res as { usage?: unknown[] })?.usage) ? (res as { usage: unknown[] }).usage : [];
    } catch (err) {
      // Used to fall through to "not used anywhere", which was not known to be true.
      console.error('[admin] media usage lookup failed', { id }, err);
      usageUnknown = true;
    }
    const ok = await confirm({
      title: usage.length ? 'This image is in use' : 'Delete this image?',
      message: usageUnknown ? (
        'We could not check where this image is used. If it is still on a page, that page will show an empty space. This cannot be undone.'
      ) : usage.length ? (
        <div className="space-y-2">
          <p>Deleting it will leave an empty space on these parts of the website:</p>
          <ul className="list-disc space-y-1 pl-5">
            {usage.map((u, i) => (
              <li key={`${describeUsage(u)}-${i}`}>{describeUsage(u)}</li>
            ))}
          </ul>
          <p>Replace the image there first, or delete anyway.</p>
        </div>
      ) : (
        'It is not used anywhere on the website. This cannot be undone.'
      ),
      confirmLabel: usage.length ? 'Delete anyway' : 'Delete image',
    });
    if (!ok) return;
    try {
      await api(`/admin/media/${id}${usage.length ? '?force=1' : ''}`, { method: 'DELETE' });
      toast.success('Image deleted');
      onDeleted(id);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        const again = await confirm({ title: 'This image is in use', message: 'It is still used on the website. Delete anyway?', confirmLabel: 'Delete anyway' });
        if (!again) return;
        try {
          await api(`/admin/media/${id}?force=1`, { method: 'DELETE' });
          toast.success('Image deleted');
          onDeleted(id);
        } catch (err2) {
          console.error('[admin] forced media delete failed', { id }, err2);
          toast.error(errorMessage(err2));
        }
        return;
      }
      console.error('[admin] media delete failed', { id }, err);
      toast.error(errorMessage(err));
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Image details"
      size="lg"
      footer={
        <>
          <Button variant="danger" onClick={() => void remove()} loading={removing} disabled={saving} className="sm:mr-auto">
            Delete
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving} disabled={removing}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-line bg-[repeating-conic-gradient(#f3f4f6_0_25%,#fff_0_50%)] bg-[length:20px_20px]">
            <img src={asset.url} alt={asset.alt} className="max-h-full max-w-full object-contain" />
          </div>
          <p className="text-sm text-ink-mute">
            {asset.width && asset.height ? `${asset.width}×${asset.height}px · ` : ''}
            {formatBytes(asset.sizeBytes)} · {asset.mimeType}
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={asset.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center text-sm font-medium text-teal underline">
              Open full size
            </a>
            <button
              type="button"
              className="h-11 px-2 text-sm font-medium text-navy underline"
              onClick={() => {
                // navigator.clipboard is missing on plain-http pages; it used to throw here.
                if (!navigator.clipboard?.writeText) {
                  toast.error('Copying is not available here. Use “Open full size” and copy the address bar.');
                  return;
                }
                navigator.clipboard.writeText(asset.url).then(
                  () => toast.success('Link copied'),
                  (err: unknown) => {
                    console.error('[admin] clipboard failed', err);
                    toast.error('Could not copy the link');
                  },
                );
              }}
            >
              Copy link
            </button>
          </div>
        </div>
        <div className="space-y-4">
          <TextField label="Description (alt text)" help="Read aloud to blind visitors and used by Google." value={alt} onChange={setAlt} max={160} counter required error={altError} />
          <TextField label="File name" help="Lower-case words joined by hyphens. Renaming also renames it in Google Drive." value={name} onChange={(v) => setName(v.toLowerCase().replace(/\s+/g, '-'))} error={nameError} />
          <SelectField label="Folder" help="Moving it also moves it in Google Drive." value={folder} onChange={(v) => setFolder(v as MediaFolder)} options={FOLDER_OPTIONS} />
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

// =====================================================================
// Library
// =====================================================================

export function MediaLibrary({ mode, onPick, defaultFolder, selectedUrl }: { mode: 'manage' | 'pick'; onPick?: (asset: Asset) => void; defaultFolder?: MediaFolder; selectedUrl?: string }) {
  const toast = useToast();
  const [folder, setFolder] = useState<MediaFolder | ''>(defaultFolder ?? '');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Asset[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<MediaStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  // Each list request gets a number; replies from an older folder / search are ignored.
  const requestSeq = useRef(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(qInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    if (mode !== 'manage') return;
    let alive = true;
    api<MediaStatus>('/admin/media/status')
      .then((s) => {
        if (alive) setStatus(s ?? null);
      })
      .catch((err: unknown) => {
        console.error('[admin] media status failed', err);
        // Previously left "Checking where images are stored…" on screen for ever.
        if (alive) setStatusError(errorMessage(err));
      });
    return () => {
      alive = false;
    };
  }, [mode]);

  const load = useCallback(
    async (p: number, signal?: AbortSignal) => {
      const params = new URLSearchParams({ page: String(p), limit: String(PAGE_SIZE) });
      if (folder) params.set('folder', folder);
      if (q) params.set('q', q);
      const seq = ++requestSeq.current;
      setLoading(true);
      setError(null);
      try {
        const res = await api<unknown>(`/admin/media?${params.toString()}`, { signal });
        if (seq !== requestSeq.current) return;
        const list = assetsOf(res);
        const pages = (res as { pages?: number })?.pages;
        setItems((prev) => (p === 1 ? list : [...prev, ...list]));
        setHasMore(pages ? p < pages : list.length === PAGE_SIZE);
        setPage(p);
      } catch (err) {
        if ((err as Error).name === 'AbortError' || seq !== requestSeq.current) return;
        console.error('[admin] media list failed', { folder, q, page: p }, err);
        if (p === 1) setError(errorMessage(err));
        else toast.error(errorMessage(err));
      } finally {
        if (!signal?.aborted && seq === requestSeq.current) setLoading(false);
      }
    },
    [folder, q, toast],
  );

  useEffect(() => {
    const c = new AbortController();
    void load(1, c.signal);
    return () => c.abort();
  }, [load, tick]);

  async function sync() {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await api<{ added?: number; created?: number; count?: number }>('/admin/media/sync', { method: 'POST' });
      const n = res?.added ?? res?.created ?? res?.count;
      toast.success(typeof n === 'number' ? `Sync finished: ${n} new image${n === 1 ? '' : 's'} found` : 'Sync finished');
      setTick((t) => t + 1);
    } catch (err) {
      console.error('[admin] media sync failed', err);
      toast.error(errorMessage(err));
    } finally {
      setSyncing(false);
    }
  }

  const uploadFolder: MediaFolder = folder || defaultFolder || 'misc';

  return (
    <div className="space-y-4">
      {mode === 'manage' && (
        <div className={cn('flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between', status?.provider === 'drive' ? 'border-teal-100 bg-teal-50' : 'border-orange-100 bg-orange-50')}>
          <div>
            {statusError ? (
              <p role="alert" className="text-[15px] text-orange-700">Could not check where images are stored: {statusError}</p>
            ) : status === null ? (
              <p className="text-[15px] text-ink-soft">Checking where images are stored…</p>
            ) : status.provider === 'drive' ? (
              <>
                <p className="text-[15px] font-semibold text-teal-700">Connected to Google Drive</p>
                <p className="text-sm text-teal-700">Every upload is saved in your Drive folder, sorted into sub-folders.</p>
              </>
            ) : (
              <>
                <p className="text-[15px] font-semibold text-orange-700">Local storage — Google Drive not connected</p>
                <p className="text-sm text-orange-700">Images are saved on the server for now. Ask your developer to add the Google Drive keys (see the setup guide) to store them in Drive.</p>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {status?.provider === 'drive' && status.folderUrl && (
              <a href={status.folderUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-teal-100 bg-white px-4 text-[15px] font-semibold text-teal-700">
                Open Drive folder
              </a>
            )}
            {status?.provider === 'drive' && (
              <Button variant="secondary" onClick={() => void sync()} loading={syncing}>
                Sync from Drive
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="sm:w-80">
          <span className="sr-only">Search images</span>
          <input type="search" value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Search by name or description" className="h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] focus:border-teal focus:outline-none focus:ring-4 focus:ring-teal/15" />
        </label>
        <Button onClick={() => setUploadOpen(true)}>+ Upload images</Button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Folders">
        {[['', 'All folders'] as const, ...FOLDER_OPTIONS.map((o) => [o.value, o.label] as const)].map(([value, label]) => (
          <button
            key={value || 'all'}
            type="button"
            aria-pressed={folder === value}
            onClick={() => setFolder(value as MediaFolder | '')}
            className={cn('h-11 shrink-0 rounded-full border px-4 text-sm font-medium', folder === value ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink-soft hover:bg-surface')}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => setTick((t) => t + 1)} />
      ) : loading && items.length === 0 ? (
        <LoadingState label="Loading images…" />
      ) : items.length === 0 ? (
        <EmptyState title={q || folder ? 'No images match' : 'No images yet'} text={q || folder ? 'Try another folder or search word.' : 'Upload your first picture to start the library.'} action={<Button onClick={() => setUploadOpen(true)}>Upload images</Button>} />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-label={`${items.length} images`}>
            {items.map((a) => {
              const selected = selectedUrl && a.url === selectedUrl;
              return (
                <li key={idOf(a)}>
                  <button
                    type="button"
                    onClick={() => (mode === 'pick' ? onPick?.(a) : setEditing(a))}
                    aria-label={`${mode === 'pick' ? 'Choose' : 'Edit'} ${a.name}`}
                    className={cn('group block w-full overflow-hidden rounded-xl border bg-white text-left shadow-card transition hover:border-teal focus-visible:ring-4', selected ? 'border-teal ring-2 ring-teal' : 'border-line')}
                  >
                    <span className="flex aspect-[4/3] items-center justify-center bg-[repeating-conic-gradient(#f3f4f6_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
                      <img src={a.url} alt={a.alt} loading="lazy" className="max-h-full max-w-full object-contain" />
                    </span>
                    <span className="block space-y-0.5 p-2.5">
                      <span className="block truncate text-sm font-medium text-navy">{a.name}</span>
                      <span className="block truncate text-sm text-ink-mute">{a.alt || 'No description'}</span>
                      <span className="block text-sm text-ink-mute">
                        {FOLDER_LABEL[a.folder] ?? a.folder} · {formatBytes(a.sizeBytes)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <div className="flex justify-center">
              <Button variant="secondary" loading={loading} onClick={() => !loading && void load(page + 1)}>
                Show more
              </Button>
            </div>
          )}
        </>
      )}

      <UploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        defaultFolder={uploadFolder}
        onUploaded={(assets) => {
          setTick((t) => t + 1);
          if (mode === 'pick' && assets.length === 1 && assets[0]) {
            setUploadOpen(false);
            onPick?.(assets[0]);
          }
        }}
      />
      {mode === 'manage' && (
        <EditDialog
          asset={editing}
          onClose={() => setEditing(null)}
          onSaved={(a) => {
            setItems((all) => all.map((x) => (idOf(x) === idOf(a) ? a : x)));
            setEditing(null);
          }}
          onDeleted={(id) => {
            setItems((all) => all.filter((x) => idOf(x) !== id));
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
