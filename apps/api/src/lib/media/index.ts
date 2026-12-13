// Media library service: validates images, stores them through the provider
// (Google Drive or local disk), keeps MediaAsset rows and serves cached bytes.
import { createHash } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { imageSize } from 'image-size';
import { Banner, BlogPost, MediaAsset, Setting, Store, StorefrontPage } from '@tworoutes/db';
import { MEDIA_FOLDERS, type MediaAsset as MediaAssetDto, type MediaFolder } from '@tworoutes/shared';
import { env } from '../../config/env';
import { AppError, escapeRegex } from '../http';
import { logger } from '../logger';
import { bust, cached } from '../redis';
import { storageRoot } from '../storage';
import { DriveProvider } from './drive';
import { LocalProvider } from './local';
import { EXT_BY_DETECTED, MIME_BY_EXT, buildMediaName, extOf, isSafeSvg, isValidMediaName, mediaUrl, withSuffix } from './names';
import type { MediaProvider } from './provider';

export * from './names';
export type { MediaProvider, StoredFile } from './provider';

let provider: MediaProvider | null = null;

export function driveConfigured(): boolean {
  const oauth = env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET && env.GOOGLE_OAUTH_REFRESH_TOKEN;
  const sa = env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY && env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
  return Boolean(oauth || sa);
}

/** Drive when credentials exist, otherwise local disk (same API). */
export function getMediaProvider(): MediaProvider {
  if (provider) return provider;
  if (env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET && env.GOOGLE_OAUTH_REFRESH_TOKEN) {
    provider = new DriveProvider({
      oauth: { clientId: env.GOOGLE_OAUTH_CLIENT_ID, clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET, refreshToken: env.GOOGLE_OAUTH_REFRESH_TOKEN },
      rootFolderId: env.GOOGLE_DRIVE_ROOT_FOLDER_ID,
    });
  } else if (env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY && env.GOOGLE_DRIVE_ROOT_FOLDER_ID) {
    provider = new DriveProvider({
      serviceAccount: { email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL, privateKey: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, '\n') },
      rootFolderId: env.GOOGLE_DRIVE_ROOT_FOLDER_ID,
    });
  } else {
    if (env.GOOGLE_SERVICE_ACCOUNT_EMAIL && !env.GOOGLE_DRIVE_ROOT_FOLDER_ID) {
      logger.warn('Service-account Drive mode needs GOOGLE_DRIVE_ROOT_FOLDER_ID (a Shared Drive folder); using local storage');
    }
    provider = new LocalProvider(storageRoot);
  }
  logger.info({ provider: provider.kind }, 'Media provider ready');
  return provider;
}

/** Tests can inject a fake provider. */
export function setMediaProvider(p: MediaProvider | null): void {
  provider = p;
}

// ---------------- DTO ----------------
type AssetLean = {
  _id: unknown;
  driveFileId: string;
  name: string;
  folder: string;
  alt: string;
  url: string;
  mimeType: string;
  sizeBytes?: number | null;
  width?: number | null;
  height?: number | null;
  createdAt?: Date | string | null;
};

export function toMediaDto(a: AssetLean): MediaAssetDto {
  return {
    id: String(a._id),
    driveFileId: a.driveFileId,
    name: a.name,
    folder: a.folder as MediaFolder,
    alt: a.alt,
    url: a.url,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes ?? 0,
    width: a.width ?? undefined,
    height: a.height ?? undefined,
    createdAt: new Date(a.createdAt ?? Date.now()).toISOString(),
  };
}

// ---------------- Image checks ----------------
export interface ProcessedImage {
  data: Buffer;
  ext: string;
  mimeType: string;
  width?: number;
  height?: number;
}

async function toWebp(data: Buffer): Promise<Buffer | null> {
  try {
    const sharp = (await import('sharp')).default;
    return await sharp(data).rotate().webp({ quality: 82 }).toBuffer();
  } catch (err) {
    logger.warn({ err }, 'WebP conversion skipped (sharp not available or failed)');
    return null;
  }
}

/** Validates type (by content, not by the browser mime), size and SVG safety; reads width/height. */
export async function processImage(data: Buffer, opts: { convert?: boolean } = {}): Promise<ProcessedImage> {
  const maxBytes = env.MEDIA_MAX_MB * 1024 * 1024;
  if (data.length === 0) throw AppError.badRequest('The file is empty');
  if (data.length > maxBytes) throw AppError.badRequest(`Images must be smaller than ${env.MEDIA_MAX_MB} MB`);
  let detected: { type?: string; width?: number; height?: number };
  try {
    detected = imageSize(new Uint8Array(data));
  } catch (err) {
    logger.debug({ err }, 'image-size could not read upload');
    throw AppError.badRequest('This file is not a supported image (use WEBP, PNG, JPG, SVG, AVIF, GIF or ICO)');
  }
  const ext = detected.type ? EXT_BY_DETECTED[detected.type] : undefined;
  if (!ext) throw AppError.badRequest('This file is not a supported image (use WEBP, PNG, JPG, SVG, AVIF, GIF or ICO)');
  if (ext === 'svg' && !isSafeSvg(data.toString('utf8'))) throw AppError.badRequest('This SVG contains scripts or links and cannot be used');

  if ((opts.convert ?? env.MEDIA_CONVERT_WEBP) && (ext === 'jpg' || ext === 'png')) {
    const webp = await toWebp(data);
    if (webp && webp.length < data.length) {
      return { data: webp, ext: 'webp', mimeType: 'image/webp', width: detected.width, height: detected.height };
    }
  }
  return { data, ext, mimeType: MIME_BY_EXT[ext] ?? 'application/octet-stream', width: detected.width, height: detected.height };
}

/** Picks a free name in the folder: explicit names must be free; derived names get -2, -3 ... */
async function freeName(folder: MediaFolder, name: string, explicit: boolean): Promise<string> {
  const ext = extOf(name);
  const base = name.slice(0, -(ext.length + 1));
  const taken = await MediaAsset.find({ folder, name: { $regex: `^${escapeRegex(base)}(-\\d+)?\\.${escapeRegex(ext)}$` } })
    .select('name')
    .lean();
  const names = new Set(taken.map((t) => t.name));
  if (!names.has(name)) return name;
  if (explicit) throw AppError.conflict(`An image named "${name}" already exists in ${folder}. Choose another name or replace that image.`);
  for (let n = 2; n < 1000; n += 1) {
    const candidate = withSuffix(name, n);
    if (!names.has(candidate)) return candidate;
  }
  throw AppError.conflict('Too many images with this name');
}

export interface UploadInput {
  buffer: Buffer;
  originalName?: string;
  folder: MediaFolder;
  alt: string;
  name?: string;
  uploadedBy?: string;
  /** Override MEDIA_CONVERT_WEBP (the seed keeps original file types so references match). */
  convert?: boolean;
}

export async function uploadAsset(input: UploadInput): Promise<MediaAssetDto> {
  if (!MEDIA_FOLDERS.includes(input.folder)) throw AppError.badRequest('Unknown folder');
  const image = await processImage(input.buffer, { convert: input.convert });
  let wanted: string;
  try {
    wanted = buildMediaName(input.folder, image.ext, input.name, input.originalName);
  } catch (err) {
    logger.debug({ err }, 'Media name rejected');
    throw AppError.badRequest('Use lower-case words joined by hyphens, e.g. home-hero-sale-desktop.webp');
  }
  const name = await freeName(input.folder, wanted, Boolean(input.name));
  const stored = await getMediaProvider().upload(input.folder, name, image.mimeType, image.data);
  try {
    const doc = await MediaAsset.create({
      driveFileId: stored.id,
      provider: getMediaProvider().kind,
      name,
      folder: input.folder,
      alt: input.alt,
      url: mediaUrl(env.API_PUBLIC_URL, stored.id),
      mimeType: image.mimeType,
      sizeBytes: image.data.length,
      width: image.width,
      height: image.height,
      checksum: stored.checksum ?? createHash('md5').update(image.data).digest('hex'),
      uploadedBy: input.uploadedBy,
    });
    await writeCache(stored.id, image.data);
    return toMediaDto(doc.toObject());
  } catch (err) {
    // Keep storage and DB in step: remove the uploaded file if the row could not be saved.
    await getMediaProvider()
      .remove(stored.id)
      .catch((cleanupErr: unknown) => logger.error({ err: cleanupErr, id: stored.id }, 'Could not remove orphaned media file'));
    throw err;
  }
}

export async function updateAsset(id: string, change: { alt?: string; name?: string; folder?: MediaFolder }): Promise<MediaAssetDto> {
  const asset = await MediaAsset.findById(id);
  if (!asset) throw AppError.notFound('Image');
  const folder = (change.folder ?? asset.folder) as MediaFolder;
  let name = asset.name;
  if (change.name && change.name !== asset.name) {
    if (!isValidMediaName(change.name)) throw AppError.badRequest('Use lower-case words joined by hyphens, e.g. home-hero-sale-desktop.webp');
    if (extOf(change.name) !== extOf(asset.name)) throw AppError.badRequest(`Keep the file type .${extOf(asset.name)}`);
    name = change.name;
  }
  if (name !== asset.name || folder !== asset.folder) {
    if (await MediaAsset.exists({ folder, name, _id: { $ne: asset._id } })) {
      throw AppError.conflict(`An image named "${name}" already exists in ${folder}`);
    }
    await getMediaProvider().rename(asset.driveFileId, {
      name: name !== asset.name ? name : undefined,
      folder: folder !== asset.folder ? folder : undefined,
    });
  }
  asset.set({ name, folder, ...(change.alt ? { alt: change.alt } : {}) });
  await asset.save();
  await bust(assetCacheKey(asset.driveFileId));
  return toMediaDto(asset.toObject());
}

// ---------------- Usage ----------------
export interface MediaUsage {
  kind: 'page' | 'banner' | 'blog' | 'store' | 'setting';
  id: string;
  /** "Page: Home (/home)" — one-line summary. */
  label: string;
  /** Human name of the record, e.g. "Home". */
  title: string;
  /** Where inside it, e.g. "Page section: Hero" or "Banner image". */
  where: string;
}

const BLOCK_LABEL: Record<string, string> = {
  hero: 'Hero', bannerSlider: 'Banner slider', steps: 'Steps', features: 'Features', cards: 'Cards', testimonials: 'Testimonials',
  imageText: 'Image + text', richText: 'Text', logoStrip: 'Logo strip', cta: 'Call to action',
};

/** Where an image is referenced (by URL / Drive id / mediaId). */
export async function findUsage(asset: { _id: unknown; driveFileId: string }): Promise<MediaUsage[]> {
  const needles = [`/api/media/${asset.driveFileId}`, `"mediaId":"${String(asset._id)}"`];
  const hit = (value: unknown) => {
    const text = JSON.stringify(value ?? '');
    return needles.some((n) => text.includes(n));
  };
  const rx = { $regex: escapeRegex(`/api/media/${asset.driveFileId}`) };
  const [pages, banners, posts, stores, settings] = await Promise.all([
    StorefrontPage.find().select('slug title heroImage blocks seo').lean(),
    Banner.find({ $or: [{ imageDesktop: rx }, { imageMobile: rx }] }).select('title').lean(),
    BlogPost.find({ $or: [{ coverImage: rx }, { body: rx }] }).select('title').lean(),
    Store.find({ logo: rx }).select('name').lean(),
    Setting.find({ key: { $in: ['navigation', 'branding', 'site'] } }).lean(),
  ]);
  return [
    ...pages.flatMap((p) => {
      const places: string[] = [];
      if (hit(p.heroImage)) places.push('Page header image');
      if (hit(p.seo)) places.push('SEO share image');
      for (const block of (p.blocks ?? []) as { type?: string; heading?: string }[]) {
        if (hit(block)) places.push(`Page section: ${block.heading || BLOCK_LABEL[block.type ?? ''] || block.type || 'section'}`);
      }
      return places.map((where) => ({ kind: 'page' as const, id: String(p._id), title: p.title, where, label: `Page: ${p.title} (/${p.slug}) — ${where}` }));
    }),
    ...banners.map((b) => ({ kind: 'banner' as const, id: String(b._id), title: b.title, where: 'Banner image', label: `Banner: ${b.title}` })),
    ...posts.map((b) => ({ kind: 'blog' as const, id: String(b._id), title: b.title, where: 'Blog article', label: `Blog: ${b.title}` })),
    ...stores.map((s) => ({ kind: 'store' as const, id: String(s._id), title: s.name, where: 'Store logo', label: `Store: ${s.name}` })),
    ...settings
      .filter((s) => hit(s.value))
      .map((s) => {
        const title = s.key === 'branding' ? 'Branding & SEO' : s.key === 'navigation' ? 'Menus' : 'Contact details';
        return { kind: 'setting' as const, id: s.key, title, where: 'Site settings', label: `Settings: ${title}` };
      }),
  ];
}

export async function deleteAsset(id: string, force: boolean): Promise<{ deleted: true } | { deleted: false; usage: MediaUsage[] }> {
  const asset = await MediaAsset.findById(id).lean();
  if (!asset) throw AppError.notFound('Image');
  if (!force) {
    const usage = await findUsage(asset);
    if (usage.length > 0) return { deleted: false, usage };
  }
  await getMediaProvider().remove(asset.driveFileId);
  await MediaAsset.deleteOne({ _id: asset._id });
  await Promise.all([bust(assetCacheKey(asset.driveFileId)), dropCache(asset.driveFileId)]);
  return { deleted: true };
}

// ---------------- Sync (Drive files added by hand) ----------------
export async function syncFromProvider(uploadedBy?: string): Promise<{ added: number; skipped: number; invalid: string[] }> {
  const p = getMediaProvider();
  if (p.kind !== 'drive') return { added: 0, skipped: 0, invalid: [] };
  let added = 0;
  let skipped = 0;
  const invalid: string[] = [];
  const lists = await Promise.all(MEDIA_FOLDERS.map(async (folder) => ({ folder, files: await p.list(folder) })));
  const known = new Set((await MediaAsset.find().select('driveFileId').lean()).map((a) => a.driveFileId));
  for (const { folder, files } of lists) {
    for (const f of files) {
      if (known.has(f.id)) {
        skipped += 1;
        continue;
      }
      const name = f.name.toLowerCase();
      if (!isValidMediaName(name)) {
        invalid.push(`${folder}/${f.name}`);
        continue;
      }
      // Sequential on purpose: unique (folder, name) conflicts are handled one by one.
      // eslint-disable-next-line no-await-in-loop
      const exists = await MediaAsset.exists({ folder, name });
      if (exists) {
        invalid.push(`${folder}/${f.name} (name already used)`);
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      await MediaAsset.create({
        driveFileId: f.id,
        provider: 'drive',
        name,
        folder,
        alt: name.replace(/\.[a-z0-9]+$/, '').replace(/-/g, ' '),
        url: mediaUrl(env.API_PUBLIC_URL, f.id),
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        width: f.width,
        height: f.height,
        checksum: f.checksum,
        uploadedBy,
      });
      added += 1;
    }
  }
  return { added, skipped, invalid };
}

// ---------------- Serving ----------------
const assetCacheKey = (driveFileId: string) => `cache:media:asset:${driveFileId}`;
// Resolved once: env does not change at runtime.
const MEDIA_CACHE_DIR = path.resolve(env.MEDIA_CACHE_DIR ?? path.join(storageRoot, 'cache', 'media'));
const cacheDir = () => MEDIA_CACHE_DIR;
const cacheFile = (driveFileId: string) => path.join(cacheDir(), createHash('sha1').update(driveFileId).digest('hex'));

async function writeCache(driveFileId: string, data: Buffer): Promise<void> {
  if (getMediaProvider().kind === 'local') return; // already on disk
  try {
    await mkdir(cacheDir(), { recursive: true });
    await writeFile(cacheFile(driveFileId), data);
  } catch (err) {
    logger.warn({ err, driveFileId }, 'Media disk cache write failed');
  }
}

async function dropCache(driveFileId: string): Promise<void> {
  try {
    await unlink(cacheFile(driveFileId));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') logger.warn({ err, driveFileId }, 'Media disk cache delete failed');
  }
}

export interface ServedMedia {
  data: Buffer;
  mimeType: string;
  etag: string;
}

/** Bytes for GET /api/media/:id. Disk cache first, then the provider. null = unknown id. */
export async function readMedia(driveFileId: string): Promise<ServedMedia | null> {
  const asset = await cached(assetCacheKey(driveFileId), 3600, () =>
    MediaAsset.findOne({ driveFileId }).select('mimeType checksum provider').lean(),
  );
  if (!asset) return null;
  const etag = `"${asset.checksum ?? createHash('sha1').update(driveFileId).digest('hex')}"`;
  const p = getMediaProvider();
  if (p.kind === 'drive') {
    try {
      return { data: await readFile(cacheFile(driveFileId)), mimeType: asset.mimeType, etag };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') logger.warn({ err, driveFileId }, 'Media disk cache read failed');
    }
  }
  if (asset.provider && asset.provider !== p.kind) {
    logger.warn({ driveFileId, stored: asset.provider, active: p.kind }, 'Image was stored with another media provider');
    return null;
  }
  const file = await p.read(driveFileId);
  if (!file) return null;
  await writeCache(driveFileId, file.data);
  return { data: file.data, mimeType: asset.mimeType || file.mimeType, etag };
}

export async function mediaStatus(): Promise<{ provider: 'drive' | 'local'; folderUrl?: string; assets: number }> {
  const p = getMediaProvider();
  const [folderUrl, assets] = await Promise.all([p.folderUrl(), MediaAsset.countDocuments()]);
  return { provider: p.kind, folderUrl, assets };
}
