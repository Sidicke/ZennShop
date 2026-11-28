import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { HeadObjectResult, PresignedUploadResult, StorageProvider } from '../storage-provider.interface';

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export class R2StorageProvider implements StorageProvider {
  readonly providerName = 'r2';
  private readonly client: S3Client;

  constructor(config: R2StorageConfig) {
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async getPresignedUploadUrl(params: {
    bucket: string;
    objectKey: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<PresignedUploadResult> {
    const command = new PutObjectCommand({
      Bucket: params.bucket,
      Key: params.objectKey,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
    });
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: params.expiresInSeconds,
    });
    return {
      uploadUrl,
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
    const command = new GetObjectCommand({
      Bucket: params.bucket,
      Key: params.objectKey,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: params.expiresInSeconds,
    });
  }

  async putObject(params: {
    bucket: string;
    objectKey: string;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: params.bucket,
        Key: params.objectKey,
        Body: params.body,
        ContentType: params.contentType,
      }),
    );
  }

  async headObject(params: { bucket: string; objectKey: string }): Promise<HeadObjectResult> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: params.bucket,
          Key: params.objectKey,
        }),
      );
      return {
        exists: true,
        contentLength: Number(res.ContentLength ?? 0),
        contentType: res.ContentType,
      };
    } catch (err: any) {
      if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') {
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
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: params.bucket,
        Key: params.objectKey,
        ...(params.maxBytes ? { Range: `bytes=0-${params.maxBytes - 1}` } : {}),
      }),
    );
    if (!res.Body) return Buffer.alloc(0);
    const chunks: Buffer[] = [];
    for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async deleteObject(params: { bucket: string; objectKey: string }): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: params.bucket,
        Key: params.objectKey,
      }),
    );
  }
}
