import type { Readable } from 'node:stream';

export type UploadTarget = {
  /** Absolute URL, or a path relative to the API base URL when it starts with "/". */
  uploadUrl: string;
  headers: Record<string, string>;
  expiresIn: number;
};

export interface StorageDriver {
  readonly name: 's3' | 'local';
  createUpload(key: string, mimeType: string, sizeBytes: number): Promise<UploadTarget>;
  /** Same URL rules as `UploadTarget.uploadUrl`. */
  createDownload(key: string, fileName: string): Promise<{ url: string; expiresIn: number }>;
  /** Size in bytes, or null when the object does not exist. */
  size(key: string): Promise<number | null>;
  read(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

export type LocalTokenPayload = {
  /** Any `purpose` makes the token unusable as an access token. */
  purpose: 'storage-upload' | 'storage-download';
  key: string;
  sizeBytes?: number;
  fileName?: string;
};

export type LocalDownload = { stream: Readable; sizeBytes: number; fileName: string };
