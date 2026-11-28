import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StoragePurpose, StorageVisibility, StoredObjectStatus } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ConfirmUploadDto, RequestUploadDto } from './dto/storage.dto';
import { STORAGE_PROVIDER_TOKEN, type StorageProvider } from './storage-provider.interface';
import { LocalStorageProvider } from './providers/local-storage.provider';
import { inspectFileBytes } from './validators/file-signature.validator';

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const DOC_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

const PURPOSE_POLICY: Record<
  StoragePurpose,
  { visibility: StorageVisibility; allowedMimes: readonly string[]; folder: string; requiresBoutique: boolean }
> = {
  PRODUCT_IMAGE: { visibility: 'PUBLIC', allowedMimes: IMAGE_MIMES, folder: 'products', requiresBoutique: true },
  BOUTIQUE_LOGO: { visibility: 'PUBLIC', allowedMimes: IMAGE_MIMES, folder: 'boutiques/logos', requiresBoutique: true },
  BOUTIQUE_COVER: { visibility: 'PUBLIC', allowedMimes: IMAGE_MIMES, folder: 'boutiques/covers', requiresBoutique: true },
  USER_AVATAR: { visibility: 'PUBLIC', allowedMimes: IMAGE_MIMES, folder: 'avatars', requiresBoutique: false },
  KYC_DOCUMENT: { visibility: 'PRIVATE', allowedMimes: DOC_MIMES, folder: 'kyc', requiresBoutique: true },
  SHOP_CERTIFICATION_DOC: { visibility: 'PRIVATE', allowedMimes: DOC_MIMES, folder: 'certification', requiresBoutique: true },
  DISPUTE_EVIDENCE: { visibility: 'PRIVATE', allowedMimes: DOC_MIMES, folder: 'disputes', requiresBoutique: false },
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly publicBucket: string;
  private readonly privateBucket: string;
  private readonly publicBaseUrl: string;
  private readonly maxImageBytes: number;
  private readonly maxDocBytes: number;
  private readonly uploadTtlSeconds: number;
  private readonly privateReadTtlSeconds: number;
  private readonly quarantineEnabled: boolean;
  private readonly maxUploadsPerHour: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly provider: StorageProvider,
  ) {
    this.publicBucket = config.get<string>('R2_PUBLIC_BUCKET')?.trim() || 'zennshop-public';
    this.privateBucket = config.get<string>('R2_PRIVATE_BUCKET')?.trim() || 'zennshop-private';
    this.publicBaseUrl = (config.get<string>('R2_PUBLIC_BASE_URL')?.trim() || '').replace(/\/+$/, '');
    this.maxImageBytes = Math.max(64 * 1024, Number(config.get<string>('STORAGE_MAX_IMAGE_BYTES') || 5 * 1024 * 1024));
    this.maxDocBytes = Math.max(64 * 1024, Number(config.get<string>('STORAGE_MAX_DOCUMENT_BYTES') || 10 * 1024 * 1024));
    this.uploadTtlSeconds = Math.max(60, Math.min(900, Number(config.get<string>('STORAGE_UPLOAD_TTL_SECONDS') || 300)));
    this.privateReadTtlSeconds = Math.max(30, Math.min(300, Number(config.get<string>('STORAGE_PRIVATE_READ_TTL_SECONDS') || 120)));
    this.quarantineEnabled = config.get<string>('STORAGE_QUARANTINE_ENABLED') !== 'false';
    this.maxUploadsPerHour = Math.max(5, Number(config.get<string>('STORAGE_MAX_UPLOADS_PER_HOUR') || 60));
  }

  private maxBytesForPurpose(purpose: StoragePurpose): number {
    return PURPOSE_POLICY[purpose].visibility === 'PRIVATE' ? this.maxDocBytes : this.maxImageBytes;
  }

  private bucketForVisibility(visibility: StorageVisibility): string {
    return visibility === 'PUBLIC' ? this.publicBucket : this.privateBucket;
  }

  private buildPublicUrl(objectKey: string): string | null {
    if (this.publicBaseUrl) {
      return `${this.publicBaseUrl}/${objectKey}`;
    }
    if (this.provider.providerName === 'mock') {
      return `mock://public/${objectKey}`;
    }
    return null;
  }

  private assertLocalProvider(): LocalStorageProvider {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Le stockage local est désactivé en production.');
    }
    if (!(this.provider instanceof LocalStorageProvider)) {
      throw new BadRequestException('Le fournisseur de stockage local n’est pas actif.');
    }
    return this.provider;
  }

  /**
   * Réceptionne un upload binaire local via URL signée (développement uniquement).
   */
  async handleLocalUpload(token: string, contentType: string, body: Buffer) {
    const localProvider = this.assertLocalProvider();
    const payload = localProvider.verifyToken(token);
    if (!payload || payload.action !== 'upload') {
      throw new ForbiddenException('Jeton d’upload local invalide ou expiré.');
    }
    if (!contentType || payload.contentType !== contentType) {
      throw new BadRequestException('Type Content-Type non conforme à l’autorisation.');
    }

    const record = await this.prisma.storedObject.findUnique({
      where: { objectKey: payload.objectKey },
    });
    if (!record || record.bucket !== payload.bucket || record.status !== StoredObjectStatus.PENDING_UPLOAD) {
      throw new BadRequestException('Autorisation d’upload introuvable ou déjà consommée.');
    }
    if (record.expiresAt && record.expiresAt < new Date()) {
      throw new BadRequestException('Autorisation d’upload expirée.');
    }

    const maxBytes = this.maxBytesForPurpose(record.purpose);
    if (!body || body.length <= 0 || body.length > maxBytes) {
      throw new BadRequestException(
        `Taille de fichier invalide (maximum ${Math.round(maxBytes / (1024 * 1024))} Mo).`,
      );
    }

    await localProvider.putObject({
      bucket: record.bucket,
      objectKey: record.objectKey,
      body,
      contentType,
    });

    return { uploaded: true, sizeBytes: body.length };
  }

  /**
   * Sert un document stocké localement via URL temporaire signée (développement uniquement).
   */
  async handleLocalRead(token: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const localProvider = this.assertLocalProvider();
    const payload = localProvider.verifyToken(token);
    if (!payload || payload.action !== 'read') {
      throw new ForbiddenException('Lien de lecture local invalide ou expiré.');
    }

    const record = await this.prisma.storedObject.findUnique({
      where: { objectKey: payload.objectKey },
    });
    if (!record || record.bucket !== payload.bucket || record.status === StoredObjectStatus.DELETED) {
      throw new NotFoundException('Document introuvable ou supprimé.');
    }
    if (record.status !== StoredObjectStatus.ACTIVE) {
      throw new BadRequestException('Document indisponible pour consultation.');
    }

    const buffer = await localProvider.readObjectBytes({
      bucket: record.bucket,
      objectKey: record.objectKey,
    });

    return {
      buffer,
      mimeType: record.detectedMimeType || record.declaredMimeType || 'application/octet-stream',
    };
  }

  /**
   * Étape 1 : Demande d'autorisation temporaire d'upload direct vers R2.
   * Vérifie propriétaire, boutique, type MIME déclaré, taille max et quota horaire.
   */
  async requestUpload(user: AuthenticatedUser, dto: RequestUploadDto) {
    const policy = PURPOSE_POLICY[dto.purpose];
    if (!policy) {
      throw new BadRequestException('Usage de fichier non pris en charge.');
    }

    if (!policy.allowedMimes.includes(dto.mimeType)) {
      throw new BadRequestException('Format de fichier non autorisé.');
    }

    const maxBytes = this.maxBytesForPurpose(dto.purpose);
    if (dto.sizeBytes <= 0 || dto.sizeBytes > maxBytes) {
      throw new BadRequestException(
        `Taille de fichier invalide (maximum ${Math.round(maxBytes / (1024 * 1024))} Mo).`,
      );
    }

    if (policy.requiresBoutique) {
      if (!dto.boutiqueId) {
        throw new BadRequestException('Identifiant de boutique requis pour ce type de fichier.');
      }
      const owned = await this.prisma.boutique.findFirst({
        where: { id: dto.boutiqueId, ...(user.role === 'ADMIN' ? {} : { ownerId: user.id }) },
        select: { id: true, status: true },
      });
      if (!owned) {
        throw new ForbiddenException('Boutique introuvable ou non autorisée.');
      }
      if (owned.status === 'CLOSED') {
        throw new ForbiddenException('Les uploads sont bloqués pour cette boutique.');
      }
    }

    // Quota horaire par utilisateur (anti-abus)
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentCount = await this.prisma.storedObject.count({
      where: { ownerId: user.id, createdAt: { gte: oneHourAgo } },
    });
    if (recentCount >= this.maxUploadsPerHour) {
      throw new ForbiddenException('Quota horaire d’upload atteint. Réessayez plus tard.');
    }

    const ext = MIME_TO_EXT[dto.mimeType] || 'bin';
    const scopeId = dto.boutiqueId || user.id;
    const objectKey = `${policy.folder}/${scopeId}/${randomUUID()}.${ext}`;
    const bucket = this.bucketForVisibility(policy.visibility);
    const expiresAt = new Date(Date.now() + this.uploadTtlSeconds * 1000);

    const record = await this.prisma.storedObject.create({
      data: {
        ownerId: user.id,
        boutiqueId: dto.boutiqueId ?? null,
        purpose: dto.purpose,
        visibility: policy.visibility,
        bucket,
        objectKey,
        declaredMimeType: dto.mimeType,
        declaredSizeBytes: dto.sizeBytes,
        status: StoredObjectStatus.PENDING_UPLOAD,
        expiresAt,
      },
    });

    const presigned = await this.provider.getPresignedUploadUrl({
      bucket,
      objectKey,
      contentType: dto.mimeType,
      contentLength: dto.sizeBytes,
      expiresInSeconds: this.uploadTtlSeconds,
    });

    return {
      objectId: record.id,
      visibility: record.visibility,
      uploadUrl: presigned.uploadUrl,
      method: 'PUT' as const,
      requiredHeaders: presigned.requiredHeaders,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Étape 2 : Confirmation côté backend.
   * Vérifie réellement la présence, la taille, la signature binaire (magic bytes) et
   * les dimensions image sur R2 avant validation.
   */
  async confirmUpload(user: AuthenticatedUser, dto: ConfirmUploadDto) {
    const record = await this.prisma.storedObject.findUnique({
      where: { id: dto.objectId },
    });
    if (!record) {
      throw new NotFoundException('Autorisation d’upload introuvable.');
    }
    if (record.ownerId !== user.id && user.role !== 'ADMIN') {
      throw new ForbiddenException('Accès refusé à cet objet.');
    }
    if (record.status === StoredObjectStatus.ACTIVE) {
      return {
        objectId: record.id,
        status: record.status,
        visibility: record.visibility,
        publicUrl: record.visibility === 'PUBLIC' ? record.publicUrl : null,
        mimeType: record.detectedMimeType ?? record.declaredMimeType,
        sizeBytes: record.actualSizeBytes ?? record.declaredSizeBytes,
        width: record.width,
        height: record.height,
      };
    }
    if (record.status !== StoredObjectStatus.PENDING_UPLOAD) {
      throw new BadRequestException('Cet upload ne peut plus être confirmé.');
    }
    if (record.expiresAt && record.expiresAt < new Date()) {
      await this.rejectAndDelete(record.id, record.bucket, record.objectKey, 'Autorisation d’upload expirée.');
      throw new BadRequestException('Autorisation d’upload expirée.');
    }

    const head = await this.provider.headObject({
      bucket: record.bucket,
      objectKey: record.objectKey,
    });
    if (!head.exists) {
      throw new BadRequestException('Fichier introuvable sur le stockage. Effectuez d’abord l’upload.');
    }

    const maxBytes = this.maxBytesForPurpose(record.purpose);
    if (head.contentLength <= 0 || head.contentLength > maxBytes) {
      await this.rejectAndDelete(record.id, record.bucket, record.objectKey, 'Taille réelle du fichier non conforme.');
      throw new BadRequestException('La taille réelle du fichier dépasse la limite autorisée.');
    }

    if (record.visibility === 'PRIVATE' && this.quarantineEnabled) {
      await this.prisma.storedObject.update({
        where: { id: record.id },
        data: { status: StoredObjectStatus.QUARANTINE },
      });
    }

    const sampleBytes = await this.provider.readObjectBytes({
      bucket: record.bucket,
      objectKey: record.objectKey,
      maxBytes: 256 * 1024,
    });
    const policy = PURPOSE_POLICY[record.purpose];
    const inspection = inspectFileBytes(sampleBytes, policy.allowedMimes);
    if (!inspection.valid || !inspection.detectedMimeType) {
      await this.rejectAndDelete(
        record.id,
        record.bucket,
        record.objectKey,
        inspection.reason || 'Signature de fichier invalide.',
      );
      throw new BadRequestException(inspection.reason || 'Fichier rejeté par les contrôles de sécurité.');
    }

    const sha256 = createHash('sha256').update(sampleBytes).digest('hex');
    const publicUrl = record.visibility === 'PUBLIC' ? this.buildPublicUrl(record.objectKey) : null;

    const updated = await this.prisma.storedObject.update({
      where: { id: record.id },
      data: {
        status: StoredObjectStatus.ACTIVE,
        detectedMimeType: inspection.detectedMimeType,
        actualSizeBytes: head.contentLength,
        width: inspection.width ?? null,
        height: inspection.height ?? null,
        sha256,
        publicUrl,
        confirmedAt: new Date(),
        expiresAt: null,
      },
    });

    return {
      objectId: updated.id,
      status: updated.status,
      visibility: updated.visibility,
      publicUrl: updated.visibility === 'PUBLIC' ? updated.publicUrl : null,
      mimeType: updated.detectedMimeType,
      sizeBytes: updated.actualSizeBytes,
      width: updated.width,
      height: updated.height,
    };
  }

  /**
   * Génère une URL temporaire de lecture pour un fichier privé (KYC, preuve litige).
   * Strictement réservé au propriétaire ou à l'administrateur.
   */
  async getPrivateReadUrl(user: AuthenticatedUser, objectId: string) {
    const record = await this.prisma.storedObject.findUnique({
      where: { id: objectId },
    });
    if (!record || record.status === StoredObjectStatus.DELETED) {
      throw new NotFoundException('Fichier introuvable.');
    }
    if (record.visibility !== 'PRIVATE') {
      return {
        objectId: record.id,
        url: record.publicUrl,
        expiresAt: null,
      };
    }

    const isOwner = record.ownerId === user.id;
    const isAdmin = user.role === 'ADMIN';
    if (!isOwner && !isAdmin) {
      throw new ForbiddenException('Accès refusé à ce document privé.');
    }
    if (record.status !== StoredObjectStatus.ACTIVE) {
      throw new BadRequestException('Ce document n’est pas disponible pour consultation.');
    }

    const url = await this.provider.getPresignedReadUrl({
      bucket: record.bucket,
      objectKey: record.objectKey,
      expiresInSeconds: this.privateReadTtlSeconds,
    });

    if (isAdmin && record.purpose === StoragePurpose.KYC_DOCUMENT) {
      await this.prisma.adminLog.create({
        data: {
          adminId: user.id,
          action: 'kyc.document.viewed',
          targetType: 'stored_object',
          targetId: record.id,
          targetLabel: record.boutiqueId,
          details: { purpose: record.purpose },
        },
      });
    }

    return {
      objectId: record.id,
      url,
      expiresAt: new Date(Date.now() + this.privateReadTtlSeconds * 1000).toISOString(),
    };
  }

  /** Suppression contrôlée : refuse si le fichier est sous conservation légale / litige (`legalHold`). */
  async deleteObject(user: AuthenticatedUser, objectId: string) {
    const record = await this.prisma.storedObject.findUnique({ where: { id: objectId } });
    if (!record || record.status === StoredObjectStatus.DELETED) {
      throw new NotFoundException('Fichier introuvable.');
    }
    if (record.ownerId !== user.id && user.role !== 'ADMIN') {
      throw new ForbiddenException('Suppression non autorisée.');
    }
    if (record.legalHold) {
      throw new ForbiddenException('Ce document est protégé par une obligation de conservation légale ou un litige.');
    }

    await this.provider.deleteObject({ bucket: record.bucket, objectKey: record.objectKey }).catch((err) => {
      this.logger.warn(`[storage] échec suppression distante object=${record.id} : ${(err as Error).message}`);
    });

    await this.prisma.storedObject.update({
      where: { id: record.id },
      data: { status: StoredObjectStatus.DELETED, deletedAt: new Date(), publicUrl: null },
    });

    return { deleted: true, objectId: record.id };
  }

  /** Upload serveur direct utilisé uniquement par le script de migration Base64 → R2. */
  async uploadBufferForMigration(params: {
    ownerId: string;
    boutiqueId?: string | null;
    purpose: StoragePurpose;
    buffer: Buffer;
    mimeType: string;
  }) {
    const policy = PURPOSE_POLICY[params.purpose];
    const inspection = inspectFileBytes(params.buffer, policy.allowedMimes);
    if (!inspection.valid || !inspection.detectedMimeType) {
      throw new BadRequestException(inspection.reason || 'Image Base64 invalide.');
    }
    const ext = MIME_TO_EXT[inspection.detectedMimeType] || 'jpg';
    const scopeId = params.boutiqueId || params.ownerId;
    const objectKey = `${policy.folder}/${scopeId}/${randomUUID()}.${ext}`;
    const bucket = this.bucketForVisibility(policy.visibility);

    await this.provider.putObject({
      bucket,
      objectKey,
      body: params.buffer,
      contentType: inspection.detectedMimeType,
    });

    const publicUrl = policy.visibility === 'PUBLIC' ? this.buildPublicUrl(objectKey) : null;
    const sha256 = createHash('sha256').update(params.buffer).digest('hex');

    return this.prisma.storedObject.create({
      data: {
        ownerId: params.ownerId,
        boutiqueId: params.boutiqueId ?? null,
        purpose: params.purpose,
        visibility: policy.visibility,
        bucket,
        objectKey,
        publicUrl,
        declaredMimeType: params.mimeType,
        detectedMimeType: inspection.detectedMimeType,
        declaredSizeBytes: params.buffer.length,
        actualSizeBytes: params.buffer.length,
        width: inspection.width ?? null,
        height: inspection.height ?? null,
        sha256,
        status: StoredObjectStatus.ACTIVE,
        confirmedAt: new Date(),
      },
    });
  }

  /** Nettoyage des autorisations d'upload expirées (fichiers orphelins). */
  async cleanupExpiredPendingUploads(): Promise<number> {
    const expired = await this.prisma.storedObject.findMany({
      where: {
        status: StoredObjectStatus.PENDING_UPLOAD,
        expiresAt: { lt: new Date() },
      },
      take: 100,
    });
    for (const item of expired) {
      await this.provider.deleteObject({ bucket: item.bucket, objectKey: item.objectKey }).catch(() => {});
      await this.prisma.storedObject.update({
        where: { id: item.id },
        data: { status: StoredObjectStatus.DELETED, deletedAt: new Date() },
      });
    }
    return expired.length;
  }

  private async rejectAndDelete(id: string, bucket: string, objectKey: string, reason: string) {
    await this.provider.deleteObject({ bucket, objectKey }).catch(() => {});
    await this.prisma.storedObject.update({
      where: { id },
      data: {
        status: StoredObjectStatus.REJECTED,
        rejectionReason: reason,
      },
    });
  }
}
