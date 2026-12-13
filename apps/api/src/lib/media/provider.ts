// Storage backend for the public image library. Drive in production, local disk in dev.
import type { MediaFolder } from '@tworoutes/shared';

export interface StoredFile {
  /** Drive file id, or "local:<hex>.<ext>" for the local provider. Stable across rename/move. */
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  checksum?: string;
  width?: number;
  height?: number;
  createdAt?: Date;
}

export interface MediaProvider {
  readonly kind: 'drive' | 'local';
  upload(folder: MediaFolder, name: string, mimeType: string, data: Buffer): Promise<StoredFile>;
  /** Moves the file to the trash (Drive) or deletes it (local). Missing file = no error. */
  remove(id: string): Promise<void>;
  /** Rename and/or move to another folder. Id does not change. */
  rename(id: string, change: { name?: string; folder?: MediaFolder }): Promise<void>;
  /** Image files currently in a folder (used by "sync from Drive"). */
  list(folder: MediaFolder): Promise<StoredFile[]>;
  /** Full file bytes, or null if it no longer exists. */
  read(id: string): Promise<{ data: Buffer; mimeType: string } | null>;
  /** Link for admins to open the storage location (Drive folder). */
  folderUrl(): Promise<string | undefined>;
}
