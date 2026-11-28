import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  BoutiqueStatus,
  DeliveryDisputeStatus,
  KycDossierStatus,
  OrderStatus,
  RefundStatus,
  ShopCertificationStatus,
  StoragePurpose,
  StoredObjectStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { StorageService } from '../storage/storage.service';
import { MailService } from '../mail/mail.service';
import {
  AdminCertificationDecisionDto,
  AttachCertificationDocumentDto,
  UpdateCertificationRequestDto,
} from './dto/certification.dto';

export interface CertificationCriterionResult {
  key: string;
  label: string;
  satisfied: boolean;
  detail: string;
}

export interface CertificationPolicy {
  revenueThresholdXof: number;
  ordersThreshold: number;
  gracePeriodDays: number;
  mandatoryCategories: string[];
  autoBlockEnabled: boolean;
}

const DEFAULT_CERTIFICATION_POLICY: CertificationPolicy = {
  revenueThresholdXof: 500_000,
  ordersThreshold: 50,
  gracePeriodDays: 15,
  mandatoryCategories: [],
  autoBlockEnabled: false,
};

@Injectable()
export class CertificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  private async ensureSellerAccess(user: AuthenticatedUser, boutiqueId: string) {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        owner: { select: { id: true, email: true, name: true } },
        kycDossier: true,
        certificationDossier: true,
        certificationDocs: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable.');
    if (user.role !== 'ADMIN' && boutique.ownerId !== user.id) {
      throw new ForbiddenException('Accès refusé à la certification de cette boutique.');
    }
    return boutique;
  }

  async getPolicy(): Promise<CertificationPolicy> {
    const settings = await this.prisma.platformSettings.findUnique({ where: { id: 'global' } });
    const data = (settings?.data as Record<string, any> | null) ?? {};
    const cp = data?.certificationPolicy ?? {};
    return {
      revenueThresholdXof: Math.max(0, Number(cp.revenueThresholdXof ?? DEFAULT_CERTIFICATION_POLICY.revenueThresholdXof)),
      ordersThreshold: Math.max(1, Number(cp.ordersThreshold ?? DEFAULT_CERTIFICATION_POLICY.ordersThreshold)),
      gracePeriodDays: Math.max(1, Number(cp.gracePeriodDays ?? DEFAULT_CERTIFICATION_POLICY.gracePeriodDays)),
      mandatoryCategories: Array.isArray(cp.mandatoryCategories) ? cp.mandatoryCategories.map(String) : [],
      autoBlockEnabled: cp.autoBlockEnabled === true,
    };
  }

  async updatePolicy(
    admin: AuthenticatedUser,
    patch: Partial<CertificationPolicy>,
  ): Promise<CertificationPolicy> {
    const current = await this.getPolicy();
    const next: CertificationPolicy = {
      revenueThresholdXof:
        patch.revenueThresholdXof !== undefined ? Math.max(0, Number(patch.revenueThresholdXof)) : current.revenueThresholdXof,
      ordersThreshold:
        patch.ordersThreshold !== undefined ? Math.max(1, Number(patch.ordersThreshold)) : current.ordersThreshold,
      gracePeriodDays:
        patch.gracePeriodDays !== undefined ? Math.max(1, Number(patch.gracePeriodDays)) : current.gracePeriodDays,
      mandatoryCategories:
        Array.isArray(patch.mandatoryCategories) ? patch.mandatoryCategories.map(String) : current.mandatoryCategories,
      autoBlockEnabled:
        patch.autoBlockEnabled !== undefined ? Boolean(patch.autoBlockEnabled) : current.autoBlockEnabled,
    };

    const existing = await this.prisma.platformSettings.findUnique({ where: { id: 'global' } });
    const existingData = (existing?.data as Record<string, any> | null) ?? {};
    await this.prisma.platformSettings.upsert({
      where: { id: 'global' },
      update: {
        data: { ...existingData, certificationPolicy: next } as any,
        updatedById: admin.id,
      },
      create: {
        id: 'global',
        data: { ...existingData, certificationPolicy: next } as any,
        updatedById: admin.id,
      },
    });

    await this.prisma.adminLog.create({
      data: {
        adminId: admin.id,
        action: 'certification.policy.updated',
        targetType: 'platform_settings',
        targetId: 'global',
        details: next as any,
      },
    });

    return next;
  }

  /**
   * Calcule côté backend les seuils financiers et opérationnels d'une boutique :
   * - Exclut les commandes annulées (CANCELLED).
   * - Ne retient que les commandes payées (status PAID/SHIPPING/DELIVERED ou paidAt non nul).
   * - Exclut/déduit les commandes ayant un remboursement approuvé ou complété.
   */
  async computeBoutiqueMetrics(boutiqueId: string): Promise<{
    cumulativeRevenueXof: number;
    completedOrdersCount: number;
    currency: 'XOF';
  }> {
    const [orderAgg, completedOrdersCount, refundedOrders] = await Promise.all([
      this.prisma.order.aggregate({
        where: {
          boutiqueId,
          status: { in: [OrderStatus.PAID, OrderStatus.SHIPPING, OrderStatus.DELIVERED] },
        },
        _sum: { total: true },
      }),
      this.prisma.order.count({
        where: {
          boutiqueId,
          status: OrderStatus.DELIVERED,
        },
      }),
      this.prisma.refundRequest.findMany({
        where: {
          boutiqueId,
          status: { in: [RefundStatus.APPROVED, RefundStatus.COMPLETED] },
        },
        select: { order: { select: { total: true } } },
      }),
    ]);

    const gross = Number(orderAgg._sum?.total ?? 0);
    const refunded = refundedOrders.reduce((acc, r) => acc + Number(r.order?.total ?? 0), 0);
    return {
      cumulativeRevenueXof: Math.max(0, Math.round(gross - refunded)),
      completedOrdersCount,
      currency: 'XOF',
    };
  }

  /**
   * Évalue si la boutique a atteint un seuil de certification progressive et
   * déclenche le délai de régularisation + notification sans envoi répétitif excessif.
   */
  async evaluateProgressiveRequirement(boutiqueId: string, now = new Date()) {
    const policy = await this.getPolicy();
    const metrics = await this.computeBoutiqueMetrics(boutiqueId);

    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        owner: { select: { id: true, email: true, name: true } },
        categories: { select: { slug: true, name: true } },
      },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable.');

    const revenueReached = metrics.cumulativeRevenueXof >= policy.revenueThresholdXof;
    const ordersReached = metrics.completedOrdersCount >= policy.ordersThreshold;
    const categoryMatched =
      policy.mandatoryCategories.length > 0 &&
      boutique.categories.some(
        (c) =>
          policy.mandatoryCategories.includes(c.slug) ||
          policy.mandatoryCategories.includes(c.name),
      );

    const thresholdReason = revenueReached
      ? 'REVENUE_THRESHOLD'
      : ordersReached
        ? 'ORDERS_THRESHOLD'
        : categoryMatched
          ? 'CATEGORY_MANDATE'
          : null;

    const mandatory =
      Boolean(thresholdReason) && boutique.certificationStatus !== ShopCertificationStatus.APPROVED;

    let requiredAt = boutique.certificationRequiredAt;
    let graceDeadlineAt = boutique.certificationGraceDeadlineAt;
    let mandatoryReason = boutique.certificationMandatoryReason;

    if (mandatory && !requiredAt) {
      requiredAt = now;
      graceDeadlineAt = new Date(now.getTime() + policy.gracePeriodDays * 24 * 60 * 60 * 1000);
      mandatoryReason = thresholdReason;

      const shouldNotify =
        !boutique.certificationReminderSentAt ||
        now.getTime() - boutique.certificationReminderSentAt.getTime() > 3 * 24 * 60 * 60 * 1000;

      await this.prisma.$transaction(async (tx) => {
        await tx.boutique.update({
          where: { id: boutique.id },
          data: {
            certificationRequiredAt: requiredAt,
            certificationGraceDeadlineAt: graceDeadlineAt,
            certificationMandatoryReason: mandatoryReason,
            ...(shouldNotify ? { certificationReminderSentAt: now } : {}),
          },
        });

        if (shouldNotify) {
          await tx.notification.create({
            data: {
              boutiqueId: boutique.id,
              type: 'certification_required',
              title: 'Certification de boutique requise',
              message: `Votre boutique ${boutique.name} a atteint un seuil d'activité. Vous disposez de ${policy.gracePeriodDays} jours pour demander sa certification.`,
            },
          });

          const sellerEmail = boutique.email || boutique.owner?.email;
          if (this.mailService && sellerEmail) {
            await this.mailService.enqueueStoreStatus(
              sellerEmail,
              {
                boutiqueId: boutique.id,
                eventKey: `cert-threshold:${boutique.id}:${mandatoryReason}`,
                sellerName: boutique.owner?.name || boutique.name,
                boutiqueName: boutique.name,
                statusTitle: 'Certification de boutique requise',
                summary: `Votre boutique ${boutique.name} a atteint un seuil d'activité (${metrics.cumulativeRevenueXof.toLocaleString('fr-FR')} XOF / ${metrics.completedOrdersCount} commandes). Vous disposez de ${policy.gracePeriodDays} jours pour soumettre votre dossier de certification.`,
              },
              tx,
            );
          }
        }
      });
    }

    const daysRemaining =
      graceDeadlineAt && boutique.certificationStatus !== ShopCertificationStatus.APPROVED
        ? Math.ceil((graceDeadlineAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
        : null;

    const salesBlockedByExpiredGrace =
      policy.autoBlockEnabled &&
      Boolean(graceDeadlineAt && graceDeadlineAt <= now) &&
      boutique.certificationStatus !== ShopCertificationStatus.APPROVED;

    return {
      policy,
      metrics,
      progress: {
        revenuePercent:
          policy.revenueThresholdXof > 0
            ? Math.min(100, Math.round((metrics.cumulativeRevenueXof / policy.revenueThresholdXof) * 100))
            : 100,
        ordersPercent:
          policy.ordersThreshold > 0
            ? Math.min(100, Math.round((metrics.completedOrdersCount / policy.ordersThreshold) * 100))
            : 100,
      },
      mandatory,
      mandatoryReason,
      requiredAt: requiredAt?.toISOString() ?? null,
      graceDeadlineAt: graceDeadlineAt?.toISOString() ?? null,
      daysRemaining,
      salesBlockedByExpiredGrace,
    };
  }

  private async isOwnerKycApproved(ownerId: string, boutiqueKycStatus?: KycDossierStatus | null): Promise<boolean> {
    if (boutiqueKycStatus === KycDossierStatus.APPROVED) return true;
    const count = await this.prisma.kycDossier.count({
      where: {
        status: KycDossierStatus.APPROVED,
        OR: [{ ownerId }, { boutique: { ownerId } }],
      },
    });
    return count > 0;
  }

  /**
   * Évalue les critères configurables de certification commerciale (sans exiger
   * un historique de ventes élevé : une nouvelle boutique légitime peut être certifiée).
   */
  async evaluateCriteria(boutiqueId: string): Promise<CertificationCriterionResult[]> {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        kycDossier: { select: { status: true } },
        certificationDocs: true,
        deliveryDisputes: {
          where: { status: { in: [DeliveryDisputeStatus.OPEN, DeliveryDisputeStatus.UNDER_REVIEW] } },
          select: { id: true },
        },
      },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable.');

    const kycApproved = await this.isOwnerKycApproved(boutique.ownerId, boutique.kycDossier?.status);
    const hasContact = Boolean(boutique.phone?.trim() || boutique.email?.trim() || boutique.whatsappNumber?.trim());
    const hasStoreInfo = Boolean(boutique.description?.trim() && boutique.city?.trim());
    const hasBusinessDoc = boutique.certificationDocs.some((d) => d.status !== 'rejected');

    return [
      {
        key: 'seller_kyc',
        label: 'Identité du vendeur vérifiée (KYC)',
        satisfied: kycApproved,
        detail: kycApproved
          ? 'KYC approuvé'
          : 'Le KYC vendeur doit être approuvé en amont.',
      },
      {
        key: 'store_active',
        label: 'Boutique active',
        satisfied: boutique.status === BoutiqueStatus.ACTIVE,
        detail: `Statut actuel : ${boutique.status}`,
      },
      {
        key: 'store_info',
        label: 'Informations commerciales et localisation',
        satisfied: hasStoreInfo,
        detail: hasStoreInfo
          ? 'Description et ville renseignées'
          : 'Renseignez une description et la ville de la boutique.',
      },
      {
        key: 'contact_coherence',
        label: 'Coordonnées joignables',
        satisfied: hasContact,
        detail: hasContact ? 'Coordonnées renseignées' : 'Ajoutez un téléphone ou e-mail professionnel.',
      },
      {
        key: 'business_proof',
        label: 'Justificatif commercial fourni',
        satisfied: hasBusinessDoc,
        detail: hasBusinessDoc
          ? 'Justificatif enregistré'
          : 'Joignez au moins un justificatif commercial (registre, patente ou photo de boutique).',
      },
      {
        key: 'no_open_disputes',
        label: 'Absence de litige ouvert bloquant',
        satisfied: boutique.deliveryDisputes.length === 0,
        detail:
          boutique.deliveryDisputes.length === 0
            ? 'Aucun litige ouvert'
            : `${boutique.deliveryDisputes.length} litige(s) en cours d’examen`,
      },
    ];
  }

  async getSellerCertification(user: AuthenticatedUser, boutiqueId: string) {
    const boutique = await this.ensureSellerAccess(user, boutiqueId);
    const dossier =
      boutique.certificationDossier ??
      (await this.prisma.shopCertificationDossier.upsert({
        where: { boutiqueId: boutique.id },
        update: {},
        create: { boutiqueId: boutique.id, status: ShopCertificationStatus.NOT_REQUESTED },
      }));
    const [criteria, progressive, sellerKycApproved] = await Promise.all([
      this.evaluateCriteria(boutique.id),
      this.evaluateProgressiveRequirement(boutique.id),
      this.isOwnerKycApproved(boutique.ownerId, boutique.kycDossier?.status),
    ]);

    return {
      boutiqueId: boutique.id,
      boutiqueName: boutique.name,
      certificationStatus: boutique.certificationStatus,
      sellerKycApproved,
      progressive,
      dossier: {
        id: dossier.id,
        status: dossier.status,
        businessSummary: dossier.businessSummary,
        submittedAt: dossier.submittedAt?.toISOString() ?? null,
        lastReviewedAt: dossier.lastReviewedAt?.toISOString() ?? null,
        decisionReason: dossier.decisionReason,
        revocationReason: dossier.revocationReason,
        submissionCount: dossier.submissionCount,
      },
      criteria,
      documents: boutique.certificationDocs.map((d) => ({
        id: d.id,
        type: d.type,
        label: d.label,
        status: d.status,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        rejectionReason: d.rejectionReason,
        storedObjectId: d.storedObjectId,
        createdAt: d.createdAt.toISOString(),
      })),
    };
  }

  async updateSummary(
    user: AuthenticatedUser,
    boutiqueId: string,
    dto: UpdateCertificationRequestDto,
  ) {
    const boutique = await this.ensureSellerAccess(user, boutiqueId);
    return this.prisma.shopCertificationDossier.upsert({
      where: { boutiqueId: boutique.id },
      update: { businessSummary: dto.businessSummary?.trim() || null },
      create: {
        boutiqueId: boutique.id,
        status: ShopCertificationStatus.NOT_REQUESTED,
        businessSummary: dto.businessSummary?.trim() || null,
      },
    });
  }

  async attachDocument(
    user: AuthenticatedUser,
    boutiqueId: string,
    dto: AttachCertificationDocumentDto,
  ) {
    const boutique = await this.ensureSellerAccess(user, boutiqueId);
    const stored = await this.prisma.storedObject.findUnique({
      where: { id: dto.storedObjectId },
    });
    if (!stored || stored.status !== StoredObjectStatus.ACTIVE) {
      throw new BadRequestException('Fichier introuvable ou non confirmé.');
    }
    if (
      stored.ownerId !== user.id ||
      stored.boutiqueId !== boutique.id ||
      stored.purpose !== StoragePurpose.SHOP_CERTIFICATION_DOC ||
      stored.visibility !== 'PRIVATE'
    ) {
      throw new ForbiddenException('Ce justificatif n’appartient pas au dossier de certification.');
    }

    return this.prisma.shopCertificationDocument.create({
      data: {
        boutiqueId: boutique.id,
        type: dto.type.trim(),
        label: dto.label.trim(),
        storedObjectId: stored.id,
        storageKey: stored.objectKey,
        mimeType: stored.detectedMimeType ?? stored.declaredMimeType,
        sizeBytes: stored.actualSizeBytes ?? stored.declaredSizeBytes,
        status: 'pending',
      },
    });
  }

  async deleteDocument(user: AuthenticatedUser, boutiqueId: string, docId: string) {
    const boutique = await this.ensureSellerAccess(user, boutiqueId);
    if (boutique.certificationDossier?.status === ShopCertificationStatus.UNDER_REVIEW) {
      throw new ForbiddenException('Impossible de supprimer un document en cours d’examen.');
    }
    const doc = await this.prisma.shopCertificationDocument.findFirst({
      where: { id: docId, boutiqueId: boutique.id },
    });
    if (!doc) throw new NotFoundException('Document introuvable.');
    if (doc.legalHold || doc.status === 'approved') {
      throw new ForbiddenException('Document protégé ou déjà approuvé.');
    }
    await this.prisma.shopCertificationDocument.delete({ where: { id: doc.id } });
    if (doc.storedObjectId) {
      await this.storage.deleteObject(user, doc.storedObjectId).catch(() => {});
    }
    return { deleted: true, id: doc.id };
  }

  async submitRequest(user: AuthenticatedUser, boutiqueId: string) {
    const boutique = await this.ensureSellerAccess(user, boutiqueId);
    const kycApproved = await this.isOwnerKycApproved(boutique.ownerId, boutique.kycDossier?.status);
    if (!kycApproved) {
      throw new ForbiddenException(
        'Votre identité (KYC) doit être approuvée avant de demander la certification de votre boutique.',
      );
    }

    const currentStatus =
      boutique.certificationDossier?.status ?? ShopCertificationStatus.NOT_REQUESTED;
    const allowedFrom: ShopCertificationStatus[] = [
      ShopCertificationStatus.NOT_REQUESTED,
      ShopCertificationStatus.REJECTED,
      ShopCertificationStatus.NEEDS_MORE_INFO,
      ShopCertificationStatus.REVOKED,
    ];
    if (!allowedFrom.includes(currentStatus)) {
      throw new BadRequestException('Une demande de certification est déjà en cours ou approuvée.');
    }

    const criteria = await this.evaluateCriteria(boutique.id);
    const hasBusinessProof = criteria.find((c) => c.key === 'business_proof')?.satisfied;
    if (!hasBusinessProof) {
      throw new BadRequestException('Veuillez joindre au moins un justificatif commercial avant de soumettre.');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.shopCertificationDossier.upsert({
        where: { boutiqueId: boutique.id },
        update: {
          status: ShopCertificationStatus.SUBMITTED,
          submittedAt: now,
          decisionReason: null,
          revocationReason: null,
          criteriaSnapshot: criteria as any,
          submissionCount: { increment: 1 },
        },
        create: {
          boutiqueId: boutique.id,
          status: ShopCertificationStatus.SUBMITTED,
          submittedAt: now,
          criteriaSnapshot: criteria as any,
          submissionCount: 1,
        },
      });
      await tx.boutique.update({
        where: { id: boutique.id },
        data: { certificationStatus: ShopCertificationStatus.SUBMITTED },
      });

      const sellerEmail = boutique.email || boutique.owner?.email;
      if (this.mailService && sellerEmail) {
        await this.mailService.enqueueStoreStatus(
          sellerEmail,
          {
            boutiqueId: boutique.id,
            eventKey: `cert-submitted:${saved.submissionCount}`,
            sellerName: boutique.owner?.name || boutique.name,
            boutiqueName: boutique.name,
            statusTitle: 'Demande de certification enregistrée',
            summary: `Votre demande de certification facultative pour la boutique ${boutique.name} a été soumise pour examen.`,
          },
          tx,
        );
      }

      return saved;
    });

    return updated;
  }

  async getDocumentReadUrl(user: AuthenticatedUser, boutiqueId: string, docId: string) {
    await this.ensureSellerAccess(user, boutiqueId);
    const doc = await this.prisma.shopCertificationDocument.findFirst({
      where: { id: docId, boutiqueId },
    });
    if (!doc || !doc.storedObjectId) {
      throw new NotFoundException('Document introuvable.');
    }
    return this.storage.getPrivateReadUrl(user, doc.storedObjectId);
  }

  async adminList(status?: string) {
    const dossiers = await this.prisma.shopCertificationDossier.findMany({
      where: status ? { status: status as ShopCertificationStatus } : {},
      include: {
        boutique: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            city: true,
            certificationStatus: true,
            owner: { select: { name: true, email: true } },
            kycDossier: { select: { status: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    return dossiers;
  }

  async adminDetail(boutiqueId: string) {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        owner: { select: { id: true, name: true, email: true, phone: true } },
        kycDossier: true,
        certificationDossier: true,
        certificationDocs: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable.');
    const criteria = await this.evaluateCriteria(boutique.id);
    return { boutique, criteria };
  }

  async adminDecide(
    admin: AuthenticatedUser,
    boutiqueId: string,
    dto: AdminCertificationDecisionDto,
  ) {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        owner: { select: { email: true, name: true } },
        kycDossier: true,
        certificationDossier: true,
        certificationDocs: true,
      },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable.');

    const reason = dto.reason?.trim() || '';
    if (dto.decision !== 'APPROVED' && reason.length < 5) {
      throw new BadRequestException('Un motif explicite (min. 5 caractères) est obligatoire.');
    }

    const kycApproved = await this.isOwnerKycApproved(boutique.ownerId, boutique.kycDossier?.status);
    if (dto.decision === 'APPROVED' && !kycApproved) {
      throw new BadRequestException(
        'Impossible de certifier la boutique : le KYC vendeur n’est pas approuvé.',
      );
    }

    const now = new Date();
    const nextStatus = dto.decision as ShopCertificationStatus;

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.shopCertificationDossier.upsert({
        where: { boutiqueId: boutique.id },
        update: {
          status: nextStatus,
          lastReviewedAt: now,
          lastReviewerId: admin.id,
          ...(dto.decision === 'REVOKED'
            ? { revokedAt: now, revocationReason: reason }
            : { decisionReason: reason || null }),
        },
        create: {
          boutiqueId: boutique.id,
          status: nextStatus,
          lastReviewedAt: now,
          lastReviewerId: admin.id,
          decisionReason: reason || null,
        },
      });

      await tx.boutique.update({
        where: { id: boutique.id },
        data: { certificationStatus: nextStatus },
      });

      if (dto.decision === 'APPROVED') {
        await tx.shopCertificationDocument.updateMany({
          where: { boutiqueId: boutique.id, status: 'pending' },
          data: { status: 'approved', legalHold: true },
        });
      } else if (dto.decision === 'REJECTED' || dto.decision === 'NEEDS_MORE_INFO') {
        await tx.shopCertificationDocument.updateMany({
          where: { boutiqueId: boutique.id, status: 'pending' },
          data: { status: 'rejected', rejectionReason: reason },
        });
      }

      await tx.adminLog.create({
        data: {
          adminId: admin.id,
          action: `certification.${dto.decision.toLowerCase()}`,
          targetType: 'boutique',
          targetId: boutique.id,
          targetLabel: boutique.name,
          details: { decision: dto.decision, reason: reason || null },
        },
      });

      const sellerEmail = boutique.email || boutique.owner?.email;
      if (this.mailService && sellerEmail) {
        const titles: Record<AdminCertificationDecisionDto['decision'], string> = {
          APPROVED: 'Boutique certifiée ZennShop',
          REJECTED: 'Demande de certification refusée',
          NEEDS_MORE_INFO: 'Compléments demandés pour votre certification',
          REVOKED: 'Certification de boutique révoquée',
        };
        const summaries: Record<AdminCertificationDecisionDto['decision'], string> = {
          APPROVED: `Votre boutique ${boutique.name} a obtenu le badge « Boutique vérifiée ✓ ».`,
          REJECTED: `Votre demande de certification pour ${boutique.name} n’a pas été retenue. Vous pouvez continuer à vendre avec votre KYC approuvé.`,
          NEEDS_MORE_INFO: `Des justificatifs complémentaires sont requis pour votre demande de certification (${boutique.name}).`,
          REVOKED: `La certification publique de ${boutique.name} a été révoquée et le badge retiré.`,
        };

        await this.mailService.enqueueStoreStatus(
          sellerEmail,
          {
            boutiqueId: boutique.id,
            eventKey: `cert-decision:${saved.submissionCount}:${dto.decision}:${now.getTime()}`,
            sellerName: boutique.owner?.name || boutique.name,
            boutiqueName: boutique.name,
            statusTitle: titles[dto.decision],
            summary: summaries[dto.decision],
            notes: reason || null,
          },
          tx,
        );
      }

      return saved;
    });

    return updated;
  }
}
