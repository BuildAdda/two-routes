// Local-disk provider (development / no Drive credentials). Same API as Drive.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { MediaFolder } from '@tworoutes/shared';
import { logger } from '../logger';
import { extOf, mimeForName } from './names';
import type { MediaProvider, StoredFile } from './provider';

const LOCAL_ID_RX = /^local:([a-z0-9]+\.[a-z0-9]+)$/;

export class LocalProvider implements MediaProvider {
  readonly kind = 'local' as const;
  private readonly dir: string;

  constructor(storageRoot: string) {
    this.dir = path.join(storageRoot, 'media');
  }

  private fileFor(id: string): string | null {
    const match = LOCAL_ID_RX.exec(id);
    return match?.[1] ? path.join(this.dir, match[1]) : null;
  }

  async upload(_folder: MediaFolder, name: string, mimeType: string, data: Buffer): Promise<StoredFile> {
    await mkdir(this.dir, { recursive: true });
    const file = `${randomBytes(12).toString('hex')}.${extOf(name) || 'bin'}`;
    await writeFile(path.join(this.dir, file), data);
    return { id: `local:${file}`, name, mimeType, sizeBytes: data.length, createdAt: new Date() };
  }

  async remove(id: string): Promise<void> {
    const file = this.fileFor(id);
    if (!file) return;
    try {
      await unlink(file);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      logger.debug({ id }, 'Local media already removed');
    }
  }

  async rename(): Promise<void> {
    // Name and folder are metadata only on disk (file name is the stable id).
  }

  /** Local files carry no folder information; sync only works with Drive. */
  async list(): Promise<StoredFile[]> {
    return [];
  }

  async read(id: string): Promise<{ data: Buffer; mimeType: string } | null> {
    const file = this.fileFor(id);
    if (!file) return null;
    try {
      return { data: await readFile(file), mimeType: mimeForName(file) };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
  }

  async folderUrl(): Promise<string | undefined> {
    return undefined;
  }

  /** Count of files on disk (status page). */
  async count(): Promise<number> {
    try {
      const files = await readdir(this.dir);
      const stats = await Promise.all(files.map((f) => stat(path.join(this.dir, f))));
      return stats.filter((s) => s.isFile()).length;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return 0;
      throw err;
    }
  }
}
