export const STORAGE_PROVIDER_TOKEN = 'STORAGE_PROVIDER_TOKEN';

export interface PresignedUploadResult {
  uploadUrl: string;
  requiredHeaders: Record<string, string>;
}

export interface HeadObjectResult {
  exists: boolean;
  contentLength: number;
  contentType?: string;
}

export interface StorageProvider {
  readonly providerName: string;

  getPresignedUploadUrl(params: {
    bucket: string;
    objectKey: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds: number;
  }): Promise<PresignedUploadResult>;

  getPresignedReadUrl(params: {
    bucket: string;
    objectKey: string;
    expiresInSeconds: number;
  }): Promise<string>;

  putObject(params: {
    bucket: string;
    objectKey: string;
    body: Buffer;
    contentType: string;
  }): Promise<void>;

  headObject(params: {
    bucket: string;
    objectKey: string;
  }): Promise<HeadObjectResult>;

  readObjectBytes(params: {
    bucket: string;
    objectKey: string;
    maxBytes?: number;
  }): Promise<Buffer>;

  deleteObject(params: {
    bucket: string;
    objectKey: string;
  }): Promise<void>;
}
