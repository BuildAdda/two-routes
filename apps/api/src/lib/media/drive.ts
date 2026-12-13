// Google Drive provider.
// - OAuth refresh-token mode: files live in the owner's own Drive (works with personal Gmail).
// - Service-account mode: for Shared Drives only (service accounts have no My Drive storage).
// Files are NOT shared publicly; the API streams them (GET /api/media/:id) with long caching.
import { Readable } from 'node:stream';
import { google, type drive_v3 } from 'googleapis';
import type { MediaFolder } from '@tworoutes/shared';
import { logger } from '../logger';
import { MIME_BY_EXT } from './names';
import type { MediaProvider, StoredFile } from './provider';

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const ROOT_FALLBACK_NAME = 'TwoRoutes Media';
const IMAGE_MIMES = new Set(Object.values(MIME_BY_EXT));
const FILE_FIELDS = 'id, name, mimeType, size, md5Checksum, createdTime, imageMediaMetadata(width, height), parents';
// Shared Drive support on every call.
const ALL_DRIVES = { supportsAllDrives: true } as const;

export interface DriveConfig {
  oauth?: { clientId: string; clientSecret: string; refreshToken: string };
  serviceAccount?: { email: string; privateKey: string };
  rootFolderId?: string;
}

/** q-string literal escaping for Drive queries. */
const q = (v: string) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

function toStored(f: drive_v3.Schema$File): StoredFile | null {
  if (!f.id || !f.name) return null;
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType ?? 'application/octet-stream',
    sizeBytes: Number(f.size ?? 0),
    checksum: f.md5Checksum ?? undefined,
    width: f.imageMediaMetadata?.width ?? undefined,
    height: f.imageMediaMetadata?.height ?? undefined,
    createdAt: f.createdTime ? new Date(f.createdTime) : undefined,
  };
}

export class DriveProvider implements MediaProvider {
  readonly kind = 'drive' as const;
  private readonly drive: drive_v3.Drive;
  private rootId: string | null;
  private readonly folderIds = new Map<string, string>();
  private readonly pending = new Map<string, Promise<string>>();

  constructor(private readonly cfg: DriveConfig) {
    if (cfg.oauth) {
      const auth = new google.auth.OAuth2(cfg.oauth.clientId, cfg.oauth.clientSecret);
      auth.setCredentials({ refresh_token: cfg.oauth.refreshToken });
      this.drive = google.drive({ version: 'v3', auth });
    } else if (cfg.serviceAccount) {
      const auth = new google.auth.JWT({
        email: cfg.serviceAccount.email,
        key: cfg.serviceAccount.privateKey,
        scopes: ['https://www.googleapis.com/auth/drive'],
      });
      this.drive = google.drive({ version: 'v3', auth });
    } else {
      throw new Error('DriveProvider needs OAuth or service-account credentials');
    }
    this.rootId = cfg.rootFolderId ?? null;
  }

  private async findFolder(name: string, parent: string): Promise<string | null> {
    const res = await this.drive.files.list({
      q: `name = ${q(name)} and mimeType = '${FOLDER_MIME}' and ${q(parent)} in parents and trashed = false`,
      fields: 'files(id)',
      pageSize: 1,
      includeItemsFromAllDrives: true,
      ...ALL_DRIVES,
    });
    return res.data.files?.[0]?.id ?? null;
  }

  private async createFolder(name: string, parent: string): Promise<string> {
    const res = await this.drive.files.create({ requestBody: { name, mimeType: FOLDER_MIME, parents: [parent] }, fields: 'id', ...ALL_DRIVES });
    if (!res.data.id) throw new Error(`Drive did not return an id for folder ${name}`);
    logger.info({ name }, 'Created Google Drive folder');
    return res.data.id;
  }

  private async root(): Promise<string> {
    if (this.rootId) return this.rootId;
    // No root configured: use (or create) "TwoRoutes Media" in My Drive.
    const id = (await this.findFolder(ROOT_FALLBACK_NAME, 'root')) ?? (await this.createFolder(ROOT_FALLBACK_NAME, 'root'));
    this.rootId = id;
    return id;
  }

  /** Sub-folder id, created on first use. Concurrent callers share one lookup. */
  async folderId(folder: MediaFolder): Promise<string> {
    const known = this.folderIds.get(folder);
    if (known) return known;
    const inFlight = this.pending.get(folder);
    if (inFlight) return inFlight;
    const task = (async () => {
      const root = await this.root();
      const id = (await this.findFolder(folder, root)) ?? (await this.createFolder(folder, root));
      this.folderIds.set(folder, id);
      return id;
    })().finally(() => this.pending.delete(folder));
    this.pending.set(folder, task);
    return task;
  }

  async upload(folder: MediaFolder, name: string, mimeType: string, data: Buffer): Promise<StoredFile> {
    const parent = await this.folderId(folder);
    const res = await this.drive.files.create({
      requestBody: { name, parents: [parent], mimeType },
      media: { mimeType, body: Readable.from(data) },
      fields: FILE_FIELDS,
      ...ALL_DRIVES,
    });
    const stored = toStored(res.data);
    if (!stored) throw new Error('Google Drive upload returned no file id');
    return { ...stored, sizeBytes: stored.sizeBytes || data.length };
  }

  async remove(id: string): Promise<void> {
    try {
      await this.drive.files.update({ fileId: id, requestBody: { trashed: true }, ...ALL_DRIVES });
    } catch (err) {
      if ((err as { code?: number }).code === 404) {
        logger.warn({ id }, 'Drive file already gone');
        return;
      }
      throw err;
    }
  }

  async rename(id: string, change: { name?: string; folder?: MediaFolder }): Promise<void> {
    let addParents: string | undefined;
    let removeParents: string | undefined;
    if (change.folder) {
      const current = await this.drive.files.get({ fileId: id, fields: 'parents', ...ALL_DRIVES });
      const target = await this.folderId(change.folder);
      const parents = current.data.parents ?? [];
      if (!parents.includes(target)) {
        addParents = target;
        removeParents = parents.join(',') || undefined;
      }
    }
    if (!change.name && !addParents) return;
    await this.drive.files.update({
      fileId: id,
      addParents,
      removeParents,
      requestBody: change.name ? { name: change.name } : {},
      ...ALL_DRIVES,
    });
  }

  async list(folder: MediaFolder): Promise<StoredFile[]> {
    const parent = await this.folderId(folder);
    const out: StoredFile[] = [];
    let pageToken: string | undefined;
    // Drive pages are sequential by design (each page needs the previous token).
    /* eslint-disable no-await-in-loop */
    do {
      const res = await this.drive.files.list({
        q: `${q(parent)} in parents and trashed = false and mimeType != '${FOLDER_MIME}'`,
        fields: `nextPageToken, files(${FILE_FIELDS})`,
        pageSize: 200,
        pageToken,
        includeItemsFromAllDrives: true,
        ...ALL_DRIVES,
      });
      for (const f of res.data.files ?? []) {
        const stored = toStored(f);
        if (stored && IMAGE_MIMES.has(stored.mimeType)) out.push(stored);
      }
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    /* eslint-enable no-await-in-loop */
    return out;
  }

  async read(id: string): Promise<{ data: Buffer; mimeType: string } | null> {
    try {
      const meta = await this.drive.files.get({ fileId: id, fields: 'mimeType, trashed', ...ALL_DRIVES });
      if (meta.data.trashed) return null;
      const res = await this.drive.files.get({ fileId: id, alt: 'media', ...ALL_DRIVES }, { responseType: 'arraybuffer' });
      return { data: Buffer.from(res.data as ArrayBuffer), mimeType: meta.data.mimeType ?? 'application/octet-stream' };
    } catch (err) {
      if ((err as { code?: number }).code === 404) return null;
      throw err;
    }
  }

  async folderUrl(): Promise<string | undefined> {
    try {
      return `https://drive.google.com/drive/folders/${await this.root()}`;
    } catch (err) {
      logger.warn({ err }, 'Could not resolve the Drive root folder');
      return undefined;
    }
  }
}
