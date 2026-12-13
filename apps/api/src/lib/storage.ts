import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env';
import { AppError } from './http';

// Local disk storage. Swap `saveFile`/`readStored` for S3 in production
// (see setup-guide/05-third-party-services.md) without touching callers.

export const storageRoot = path.resolve(env.STORAGE_DIR);
export const UPLOAD_URL_PREFIX = '/api/uploads';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
const DOC_TYPES = new Set([...IMAGE_TYPES, 'application/pdf']);

export const uploadImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_TYPES.has(file.mimetype)) cb(null, true);
    else cb(AppError.badRequest('Only JPG, PNG, WEBP, AVIF or GIF images are allowed'));
  },
});

export const uploadDocs = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (DOC_TYPES.has(file.mimetype)) cb(null, true);
    else cb(AppError.badRequest('Only images or PDF files are allowed'));
  },
});

function safeFolder(folder: string): string {
  if (!/^[a-z0-9-]+$/.test(folder)) throw new Error(`Bad storage folder: ${folder}`);
  return folder;
}

/** Saves a buffer and returns its public URL path. */
export async function saveFile(folder: string, originalName: string, data: Buffer): Promise<string> {
  const dir = path.join(storageRoot, 'public', safeFolder(folder));
  await mkdir(dir, { recursive: true });
  const ext = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 6) || '.bin';
  const name = `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}${ext}`;
  await writeFile(path.join(dir, name), data);
  return `${UPLOAD_URL_PREFIX}/${folder}/${name}`;
}

const privateRoot = path.join(storageRoot, 'private');

/** Resolves a path inside the private folder; rejects anything that escapes it (../, absolute paths). */
function privatePath(relPath: string): string {
  const full = path.resolve(privateRoot, relPath);
  const rel = path.relative(privateRoot, full);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Invalid private storage path: ${relPath}`);
  return full;
}

/** Private files (archives) live outside the public folder. */
export async function writePrivate(relPath: string, data: Buffer): Promise<string> {
  const full = privatePath(relPath);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return relPath;
}

export async function readPrivate(relPath: string): Promise<Buffer> {
  return readFile(privatePath(relPath));
}

export async function removePrivate(relPath: string): Promise<void> {
  const full = privatePath(relPath);
  try {
    await unlink(full);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
}
