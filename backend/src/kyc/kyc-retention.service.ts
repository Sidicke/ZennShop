import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KycDossierStatus, StoragePurpose, StoredObjectStatus } from '@prisma/client';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER_TOKEN, type StorageProvider } from '../storage/storage-provider.interface';

export interface KycRetentionPolicy {
  approvedRetentionDays: number;
  rejectedRetentionDays: number;
  replacedRetentionDays: number;
  abandonedRetentionDays: number;
  autoDeletionEnabled: boolean;
}

const DEFAULT_RETENTION_POLICY: KycRetentionPolicy = {
  approvedRetentionDays: 7,
  rejectedRetentionDays: 15,
  replacedRetentionDays: 1,
  abandonedRetentionDays: 30,
  autoDeletionEnabled: false,
};

export interface RetentionCleanupResult {
  dryRun: boolean;
  skippedPolicyDisabled: boolean;
  eligibleCount: number;
  deletedCount: number;
  failedCount: number;
  skippedConcurrentCount: number;
  eligibleIds: string[];
  errors: Array<{ objectId: string; message: string }>;
}

@Injectable()
export class KycRetentionService {
  private readonly logger = new Logger(KycRetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly provider: StorageProvider,
  ) {}

  async getPolicy(): Promise<KycRetentionPolicy> {
    const settings = await this.prisma.platformSettings.findUnique({ where: { id: 'global' } });
    const data = (settings?.data as Record<string, any> | null) ?? {};
    const rp = data?.retentionPolicy ?? {};
    return {
      approvedRetentionDays: Math.max(1, Number(rp.approvedRetentionDays ?? DEFAULT_RETENTION_POLICY.approvedRetentionDays)),
      rejectedRetentionDays: Math.max(1, Number(rp.rejectedRetentionDays ?? DEFAULT_RETENTION_POLICY.rejectedRetentionDays)),
      replacedRetentionDays: Math.max(1, Number(rp.replacedRetentionDays ?? DEFAULT_RETENTION_POLICY.replacedRetentionDays)),
      abandonedRetentionDays: Math.max(1, Number(rp.abandonedRetentionDays ?? DEFAULT_RETENTION_POLICY.abandonedRetentionDays)),
      autoDeletionEnabled: rp.autoDeletionEnabled === true,
    };
  }

  async updatePolicy(
    admin: AuthenticatedUser,
    patch: Partial<KycRetentionPolicy>,
  ): Promise<KycRetentionPolicy> {
    const current = await this.getPolicy();
    const isProd = (this.config.get<string>('NODE_ENV') ?? process.env.NODE_ENV) === 'production';
    if (isProd && patch.autoDeletionEnabled === true && this.config.get<string>('KYC_AUTO_DELETION_ENABLED') !== 'true') {
      throw new BadRequestException(
        'En production, la suppression automatique nécessite également KYC_AUTO_DELETION_ENABLED=true après validation explicite.',
      );
    }

    const next: KycRetentionPolicy = {
      approvedRetentionDays:
        patch.approvedRetentionDays !== undefined ? Math.max(1, Number(patch.approvedRetentionDays)) : current.approvedRetentionDays,
      rejectedRetentionDays:
        patch.rejectedRetentionDays !== undefined ? Math.max(1, Number(patch.rejectedRetentionDays)) : current.rejectedRetentionDays,
      replacedRetentionDays:
        patch.replacedRetentionDays !== undefined ? Math.max(1, Number(patch.replacedRetentionDays)) : current.replacedRetentionDays,
      abandonedRetentionDays:
        patch.abandonedRetentionDays !== undefined ? Math.max(1, Number(patch.abandonedRetentionDays)) : current.abandonedRetentionDays,
      autoDeletionEnabled:
        patch.autoDeletionEnabled !== undefined ? Boolean(patch.autoDeletionEnabled) : current.autoDeletionEnabled,
    };

    const existing = await this.prisma.platformSettings.findUnique({ where: { id: 'global' } });
    const existingData = (existing?.data as Record<string, any> | null) ?? {};
    await this.prisma.platformSettings.upsert({
      where: { id: 'global' },
      update: {
        data: { ...existingData, retentionPolicy: next } as any,
        updatedById: admin.id,
      },
      create: {
        id: 'global',
        data: { ...existingData, retentionPolicy: next } as any,
        updatedById: admin.id,
      },
    });

    await this.prisma.adminLog.create({
      data: {
        adminId: admin.id,
        action: 'kyc.retention_policy.updated',
        targetType: 'platform_settings',
        targetId: 'global',
        details: next as any,
      },
    });

    return next;
  }

  async setLegalHold(
    admin: AuthenticatedUser,
    storedObjectId: string,
    legalHold: boolean,
    reason?: string,
  ) {
    const obj = await this.prisma.storedObject.findUnique({
      where: { id: storedObjectId },
      include: { verificationDocument: true },
    });
    if (!obj || obj.status === StoredObjectStatus.DELETED) {
      throw new NotFoundException('Objet de stockage introuvable ou déjà supprimé.');
    }
    if (legalHold && (!reason || reason.trim().length < 3)) {
      throw new BadRequestException('Un motif explicite est obligatoire pour activer un legalHold.');
    }

    const nextStatus = legalHold
      ? 'HELD'
      : obj.deletionScheduledAt
        ? 'SCHEDULED'
        : 'NONE';

    await this.prisma.$transaction(async (tx) => {
      await tx.storedObject.update({
        where: { id: obj.id },
        data: {
          legalHold,
          legalHoldReason: legalHold ? reason!.trim() : null,
          deletionStatus: nextStatus,
        },
      });
      if (obj.verificationDocument) {
        await tx.verificationDocument.update({
          where: { id: obj.verificationDocument.id },
          data: { legalHold },
        });
      }
      await tx.adminLog.create({
        data: {
          adminId: admin.id,
          action: legalHold ? 'kyc.legal_hold.enabled' : 'kyc.legal_hold.released',
          targetType: 'stored_object',
          targetId: obj.id,
          details: { reason: reason?.trim() || null },
        },
      });
    });

    return { objectId: obj.id, legalHold, deletionStatus: nextStatus };
  }

  /**
   * Identifie et programme les documents liés à des dossiers brouillons abandonnés.
   */
  async scheduleAbandonedDrafts(now = new Date()): Promise<number> {
    const policy = await this.getPolicy();
    const cutoff = new Date(now.getTime() - policy.abandonedRetentionDays * 24 * 60 * 60 * 1000);

    const abandonedDossiers = await this.prisma.kycDossier.findMany({
      where: {
        status: KycDossierStatus.DRAFT,
        updatedAt: { lte: cutoff },
      },
      select: { boutiqueId: true },
      take: 100,
    });
    if (abandonedDossiers.length === 0) return 0;

    const boutiqueIds = abandonedDossiers.map((d) => d.boutiqueId);
    const res = await this.prisma.storedObject.updateMany({
      where: {
        boutiqueId: { in: boutiqueIds },
        purpose: StoragePurpose.KYC_DOCUMENT,
        status: StoredObjectStatus.ACTIVE,
        legalHold: false,
        deletionStatus: 'NONE',
      },
      data: {
        retentionUntil: now,
        deletionScheduledAt: now,
        deletionStatus: 'SCHEDULED',
      },
    });
    return res.count;
  }

  /**
   * Worker de nettoyage idempotent et sûr en concurrence :
   * 1. Identifie les documents éligibles à expiration.
   * 2. Vérifie l'absence de legalHold.
   * 3. Verrouille atomiquement chaque objet (SCHEDULED/FAILED -> PROCESSING).
   * 4. Supprime physiquement l'objet chez le fournisseur de stockage.
   * 5. Met à jour PostgreSQL uniquement si la suppression physique a réussi.
   */
  async runCleanup(options?: {
    dryRun?: boolean;
    now?: Date;
    limit?: number;
    force?: boolean;
  }): Promise<RetentionCleanupResult> {
    const dryRun = options?.dryRun ?? false;
    const now = options?.now ?? new Date();
    const limit = Math.min(200, Math.max(1, options?.limit ?? 50));

    const policy = await this.getPolicy();
    const isProd = (this.config.get<string>('NODE_ENV') ?? process.env.NODE_ENV) === 'production';
    const prodEnvEnabled = this.config.get<string>('KYC_AUTO_DELETION_ENABLED') === 'true';

    if (!dryRun && !options?.force) {
      if (!policy.autoDeletionEnabled || (isProd && !prodEnvEnabled)) {
        return {
          dryRun,
          skippedPolicyDisabled: true,
          eligibleCount: 0,
          deletedCount: 0,
          failedCount: 0,
          skippedConcurrentCount: 0,
          eligibleIds: [],
          errors: [],
        };
      }
    }

    const candidates = await this.prisma.storedObject.findMany({
      where: {
        purpose: StoragePurpose.KYC_DOCUMENT,
        status: { not: StoredObjectStatus.DELETED },
        legalHold: false,
        deletionStatus: { in: ['SCHEDULED', 'FAILED'] },
        deletionScheduledAt: { lte: now },
      },
      include: {
        verificationDocument: { select: { id: true, legalHold: true } },
      },
      orderBy: { deletionScheduledAt: 'asc' },
      take: limit,
    });

    const eligible = candidates.filter((c) => !c.verificationDocument?.legalHold);
    const eligibleIds = eligible.map((e) => e.id);

    if (dryRun) {
      return {
        dryRun: true,
        skippedPolicyDisabled: false,
        eligibleCount: eligible.length,
        deletedCount: 0,
        failedCount: 0,
        skippedConcurrentCount: 0,
        eligibleIds,
        errors: [],
      };
    }

    let deletedCount = 0;
    let failedCount = 0;
    let skippedConcurrentCount = 0;
    const errors: Array<{ objectId: string; message: string }> = [];

    for (const item of eligible) {
      // Verrou atomique anti-concurrence
      const claim = await this.prisma.storedObject.updateMany({
        where: {
          id: item.id,
          legalHold: false,
          status: { not: StoredObjectStatus.DELETED },
          deletionStatus: { in: ['SCHEDULED', 'FAILED'] },
        },
        data: { deletionStatus: 'PROCESSING' },
      });
      if (claim.count === 0) {
        skippedConcurrentCount += 1;
        continue;
      }

      try {
        await this.provider.deleteObject({
          bucket: item.bucket,
          objectKey: item.objectKey,
        });

        await this.prisma.$transaction(async (tx) => {
          await tx.storedObject.update({
            where: { id: item.id },
            data: {
              status: StoredObjectStatus.DELETED,
              deletedAt: now,
              deletionStatus: 'DELETED',
              publicUrl: null,
              lastDeletionError: null,
            },
          });

          if (item.verificationDocument) {
            await tx.verificationDocument.update({
              where: { id: item.verificationDocument.id },
              data: {
                storedObjectId: null,
                storageKey: null,
              },
            });
          }

          this.logger.log(
            `[kyc-retention] purged storedObject=${item.id} purpose=${item.purpose} at=${now.toISOString()}`,
          );
        });

        deletedCount += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message.slice(0, 240) : 'Erreur fournisseur';
        failedCount += 1;
        errors.push({ objectId: item.id, message });
        this.logger.warn(`[kyc-retention] échec suppression object=${item.id} : ${message}`);

        await this.prisma.storedObject.update({
          where: { id: item.id },
          data: {
            deletionStatus: 'FAILED',
            deletionAttempts: { increment: 1 },
            lastDeletionError: message,
          },
        });
      }
    }

    return {
      dryRun: false,
      skippedPolicyDisabled: false,
      eligibleCount: eligible.length,
      deletedCount,
      failedCount,
      skippedConcurrentCount,
      eligibleIds,
      errors,
    };
  }
}
