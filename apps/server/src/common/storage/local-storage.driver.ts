import type { JwtService } from '@nestjs/jwt';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, resolve, sep } from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import type { LocalDownload, LocalTokenPayload, StorageDriver } from './storage.types';

const EXPIRES_IN = 900;

/** Stores files on the API server's disk. Used when S3 is not configured. */
export class LocalStorageDriver implements StorageDriver {
  readonly name = 'local';
  private readonly root: string;

  constructor(
    root: string,
    private readonly jwt: JwtService,
    private readonly secret: string,
  ) {
    this.root = resolve(root);
  }

  async createUpload(key: string, mimeType: string, sizeBytes: number) {
    const token = await this.sign({ purpose: 'storage-upload', key, sizeBytes });
    return {
      uploadUrl: `/storage/local?token=${token}`,
      headers: { 'Content-Type': mimeType },
      expiresIn: EXPIRES_IN,
    };
  }

  async createDownload(key: string, fileName: string) {
    const token = await this.sign({ purpose: 'storage-download', key, fileName });
    return { url: `/storage/local?token=${token}`, expiresIn: EXPIRES_IN };
  }

  /** Writes to a temp file first so a failed upload never leaves a partial object. */
  async receive(token: string, body: Readable) {
    const { key, sizeBytes = 0 } = await this.verify(token, 'storage-upload');
    const target = this.path(key);
    const temp = `${target}.${randomUUID()}.part`;
    await mkdir(dirname(target), { recursive: true });

    let received = 0;
    const limit = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        received += chunk.length;
        if (received > sizeBytes) done(new Error('Upload is larger than declared'));
        else done(null, chunk);
      },
    });

    try {
      await pipeline(body, limit, createWriteStream(temp));
      if (received !== sizeBytes) throw new Error('Upload is smaller than declared');
      await rename(temp, target);
    } catch (err) {
      await rm(temp, { force: true });
      throw err;
    }
  }

  async open(token: string): Promise<LocalDownload | null> {
    const { key, fileName } = await this.verify(token, 'storage-download');
    const sizeBytes = await this.size(key);
    if (sizeBytes === null) return null;
    return {
      stream: createReadStream(this.path(key)),
      sizeBytes,
      fileName: fileName ?? basename(key),
    };
  }

  async size(key: string) {
    try {
      return (await stat(this.path(key))).size;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
  }

  read(key: string) {
    return readFile(this.path(key));
  }

  async remove(key: string) {
    await rm(this.path(key), { force: true });
  }

  private path(key: string) {
    const path = resolve(this.root, key);
    if (!path.startsWith(this.root + sep)) throw new Error('Invalid storage key');
    return path;
  }

  private sign(payload: LocalTokenPayload) {
    return this.jwt.signAsync(payload, { secret: this.secret, expiresIn: EXPIRES_IN });
  }

  private async verify(token: string, purpose: LocalTokenPayload['purpose']) {
    const payload = await this.jwt.verifyAsync<LocalTokenPayload>(token, { secret: this.secret });
    if (payload.purpose !== purpose) throw new Error('Wrong token purpose');
    return payload;
  }
}
