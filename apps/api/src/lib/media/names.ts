// Media naming + image type checks. Pure (no I/O) so it is unit-tested.
import { MEDIA_NAME_RX, type MediaFolder } from '@tworoutes/shared';

export const MIME_BY_EXT: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  gif: 'image/gif',
  ico: 'image/x-icon',
};

/** image-size type → our file extension. */
export const EXT_BY_DETECTED: Record<string, string> = {
  webp: 'webp',
  png: 'png',
  jpg: 'jpg',
  svg: 'svg',
  heif: 'avif',
  gif: 'gif',
  ico: 'ico',
};

export function extOf(name: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(name);
  return (match?.[1] ?? '').toLowerCase();
}

export function mimeForName(name: string): string {
  return MIME_BY_EXT[extOf(name)] ?? 'application/octet-stream';
}

export function isValidMediaName(name: string): boolean {
  return MEDIA_NAME_RX.test(name);
}

/** "Hero Image (Final) 2.JPG" → "hero-image-final-2" */
export function slugifyBase(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

/**
 * Builds a convention-following file name: <folder>-<words>.<ext>.
 * `requested` (admin-typed name) wins over the original upload name; the folder
 * prefix is added when missing; the extension always matches the real file type.
 */
export function buildMediaName(folder: MediaFolder, ext: string, requested?: string, originalName?: string): string {
  const source = requested?.trim() || originalName || 'image';
  let base = slugifyBase(source) || 'image';
  if (base !== folder && !base.startsWith(`${folder}-`)) base = `${folder}-${base}`;
  const name = `${base}.${ext.toLowerCase() === 'jpeg' ? 'jpg' : ext.toLowerCase()}`;
  if (!isValidMediaName(name)) throw new Error(`Invalid media name: ${name}`);
  return name;
}

/** home-hero.webp → home-hero-2.webp (used when the name is taken in the folder). */
export function withSuffix(name: string, n: number): string {
  const ext = extOf(name);
  return `${name.slice(0, -(ext.length + 1))}-${n}.${ext}`;
}

/** Very small SVG safety check: no scripts, event handlers or javascript: URLs. */
export function isSafeSvg(svg: string): boolean {
  const text = svg.toLowerCase();
  return !/<script|<foreignobject|\son[a-z]+\s*=|javascript:|<iframe|<embed|<object/.test(text);
}

/** Public URL for an asset id (Drive file id or local:<file>). */
export function mediaUrl(apiPublicUrl: string, driveFileId: string): string {
  // Drive ids ([A-Za-z0-9_-]) and local ids (local:<hex>.<ext>) are URL-safe as they are.
  return `${apiPublicUrl.replace(/\/+$/, '')}/api/media/${driveFileId}`;
}

/** Ids we accept on the public stream route (Drive ids and local ids). */
export const MEDIA_ID_RX = /^(local:[a-z0-9]+\.[a-z0-9]+|[A-Za-z0-9_-]{10,200})$/;
