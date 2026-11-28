import { createHmac, timingSafeEqual } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { HeadObjectResult, PresignedUploadResult, StorageProvider } from '../storage-provider.interface';

export interface LocalStorageConfig {
  rootDir: string;
  apiBaseUrl: string;
  signingSecret: string;
  nodeEnv?: string;
}

export interface LocalSignedTokenPayload {
  action: 'upload' | 'read';
  bucket: string;
  objectKey: string;
  contentType?: string;
  contentLength?: number;
  exp: number;
}

const SAFE_BUCKET_RE = /^[a-z0-9._-]+$/i;
const SAFE_KEY_RE = /^[a-zA-Z0-9._/-]+$/;

export class LocalStorageProvider implements StorageProvider {
  readonly providerName = 'local';
  private readonly rootDir: string;
  private readonly apiBaseUrl: string;
  private readonly signingSecret: string;

  constructor(config: LocalStorageConfig) {
    const env = (config.nodeEnv ?? process.env.NODE_ENV ?? 'development').trim().toLowerCase();
    if (env === 'production') {
      throw new Error(
        '[storage] LocalStorageProvider est strictement interdit en production. Configurez STORAGE_PROVIDER=r2.',
      );
    }
    this.rootDir = path.resolve(config.rootDir);
    this.apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, '');
    this.signingSecret = config.signingSecret;
  }

  /**
   * Résout un chemin sur disque en bloquant toute tentative de path traversal.
   */
  resolveSafePath(bucket: string, objectKey: string): string {
    if (!bucket || !SAFE_BUCKET_RE.test(bucket) || bucket.includes('..')) {
      throw new Error('Nom de bucket invalide.');
    }
    if (
      !objectKey ||
      objectKey.includes('\0') ||
      objectKey.includes('\\') ||
      objectKey.startsWith('/') ||
      !SAFE_KEY_RE.test(objectKey)
    ) {
      throw new Error('Clé d’objet invalide.');
    }
    const segments = objectKey.split('/');
    if (segments.some((seg) => !seg || seg === '.' || seg === '..')) {
      throw new Error('Path traversal détecté dans la clé d’objet.');
    }

    const bucketRoot = path.resolve(this.rootDir, bucket);
    const resolved = path.resolve(bucketRoot, objectKey);
    if (!resolved.startsWith(this.rootDir + path.sep) || !resolved.startsWith(bucketRoot + path.sep)) {
      throw new Error('Chemin de stockage hors du répertoire privé autorisé.');
    }
    return resolved;
  }

  signToken(payload: LocalSignedTokenPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this.signingSecret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyToken(token: string): LocalSignedTokenPayload | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    if (!encoded || !providedSig) return null;

    const expectedSig = createHmac('sha256', this.signingSecret).update(encoded).digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null;
    }

    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as LocalSignedTokenPayload;
      if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
        return null;
      }
      if (parsed.action !== 'upload' && parsed.action !== 'read') {
        return null;
      }
      this.resolveSafePath(parsed.bucket, parsed.objectKey);
      return parsed;
    } catch {
      return null;
    }
  }

  async getPresignedUploadUrl(params: {
    bucket: string;
    objectKey: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<PresignedUploadResult> {
    this.resolveSafePath(params.bucket, params.objectKey);
    const token = this.signToken({
      action: 'upload',
      bucket: params.bucket,
      objectKey: params.objectKey,
      contentType: params.contentType,
      contentLength: params.contentLength,
      exp: Date.now() + params.expiresInSeconds * 1000,
    });
    return {
      uploadUrl: `${this.apiBaseUrl}/api/v1/storage/local-upload/${token}`,
      requiredHeaders: {
        'Content-Type': params.contentType,
      },
    };
  }

  async getPresignedReadUrl(params: {
    bucket: string;
    objectKey: string;
    expiresInSeconds: number;
  }): Promise<string> {
    this.resolveSafePath(params.bucket, params.objectKey);
    const token = this.signToken({
      action: 'read',
      bucket: params.bucket,
      objectKey: params.objectKey,
      exp: Date.now() + params.expiresInSeconds * 1000,
    });
    return `${this.apiBaseUrl}/api/v1/storage/local-read/${token}`;
  }

  async putObject(params: {
    bucket: string;
    objectKey: string;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    const target = this.resolveSafePath(params.bucket, params.objectKey);
    await fs.mkdir(path.dirname(target), { recursive: true });
    const tmpTarget = `${target}.tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tmpTarget, params.body);
    await fs.rename(tmpTarget, target);
  }

  async headObject(params: { bucket: string; objectKey: string }): Promise<HeadObjectResult> {
    const target = this.resolveSafePath(params.bucket, params.objectKey);
    try {
      const stat = await fs.stat(target);
      if (!stat.isFile()) {
        return { exists: false, contentLength: 0 };
      }
      return {
        exists: true,
        contentLength: stat.size,
      };
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        return { exists: false, contentLength: 0 };
      }
      throw err;
    }
  }

  async readObjectBytes(params: {
    bucket: string;
    objectKey: string;
    maxBytes?: number;
  }): Promise<Buffer> {
    const target = this.resolveSafePath(params.bucket, params.objectKey);
    if (!params.maxBytes) {
      return fs.readFile(target);
    }
    const handle = await fs.open(target, 'r');
    try {
      const stat = await handle.stat();
      const len = Math.min(stat.size, params.maxBytes);
      const buf = Buffer.alloc(len);
      await handle.read(buf, 0, len, 0);
      return buf;
    } finally {
      await handle.close();
    }
  }

  async deleteObject(params: { bucket: string; objectKey: string }): Promise<void> {
    const target = this.resolveSafePath(params.bucket, params.objectKey);
    try {
      await fs.unlink(target);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') {
        throw err;
      }
    }
  }
}
