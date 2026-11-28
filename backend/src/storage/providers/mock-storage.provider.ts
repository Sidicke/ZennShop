import { HeadObjectResult, PresignedUploadResult, StorageProvider } from '../storage-provider.interface';

interface StoredEntry {
  body: Buffer;
  contentType: string;
}

export class MockStorageProvider implements StorageProvider {
  readonly providerName = 'mock';
  private readonly store = new Map<string, StoredEntry>();

  private key(bucket: string, objectKey: string): string {
    return `${bucket}::${objectKey}`;
  }

  clear(): void {
    this.store.clear();
  }

  async getPresignedUploadUrl(params: {
    bucket: string;
    objectKey: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<PresignedUploadResult> {
    return {
      uploadUrl: `mock://upload/${encodeURIComponent(params.bucket)}/${encodeURIComponent(params.objectKey)}?ttl=${params.expiresInSeconds}`,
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
    return `mock://read/${encodeURIComponent(params.bucket)}/${encodeURIComponent(params.objectKey)}?ttl=${params.expiresInSeconds}`;
  }

  async putObject(params: {
    bucket: string;
    objectKey: string;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    this.store.set(this.key(params.bucket, params.objectKey), {
      body: Buffer.from(params.body),
      contentType: params.contentType,
    });
  }

  async headObject(params: { bucket: string; objectKey: string }): Promise<HeadObjectResult> {
    const found = this.store.get(this.key(params.bucket, params.objectKey));
    if (!found) {
      return { exists: false, contentLength: 0 };
    }
    return {
      exists: true,
      contentLength: found.body.length,
      contentType: found.contentType,
    };
  }

  async readObjectBytes(params: {
    bucket: string;
    objectKey: string;
    maxBytes?: number;
  }): Promise<Buffer> {
    const found = this.store.get(this.key(params.bucket, params.objectKey));
    if (!found) {
      throw new Error('Objet introuvable dans le stockage mock.');
    }
    return params.maxBytes ? found.body.subarray(0, params.maxBytes) : found.body;
  }

  async deleteObject(params: { bucket: string; objectKey: string }): Promise<void> {
    this.store.delete(this.key(params.bucket, params.objectKey));
  }
}
