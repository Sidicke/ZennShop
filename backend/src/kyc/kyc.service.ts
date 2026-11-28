import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  KycDossier,
  KycDossierStatus,
  KycSellerType,
  StoragePurpose,
  StoredObjectStatus,
  VerificationDocumentType,
  VerificationStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { StorageService } from '../storage/storage.service';
import { MailService } from '../mail/mail.service';
import { LegalService } from '../legal/legal.service';
import {
  ACCEPTED_ID_DOCUMENT_TYPES,
  AcceptedIdDocumentType,
  AdminKycDecisionDto,
  AttachKycDocumentDto,
  KycDocumentSide,
  SubmitKycDossierDto,
  UpdateKycProfileDto,
} from './dto/kyc.dto';

const REQUIRED_DOCS_BY_TYPE: Record<KycSellerType, VerificationDocumentType[]> = {
  INDIVIDUAL: [VerificationDocumentType.IDENTITY],
  COMPANY: [VerificationDocumentType.IDENTITY, VerificationDocumentType.REGISTRE],
};

const REQUIRED_SIDES_BY_ID_DOC: Record<AcceptedIdDocumentType, KycDocumentSide[]> = {
  CNI: ['FRONT', 'BACK'],
  CIP: ['FRONT', 'BACK'],
  PASSPORT: ['PASSPORT_ID'],
};

const ID_DOC_CATALOG: Record<
  AcceptedIdDocumentType,
  { code: AcceptedIdDocumentType; label: string; description: string; sides: Array<{ side: KycDocumentSide; label: string }> }
> = {
  CNI: {
    code: 'CNI',
    label: "Carte nationale d'identité (CNI)",
    description: 'Recto et verso lisibles, en cours de validité.',
    sides: [
      { side: 'FRONT', label: 'Recto de la CNI' },
      { side: 'BACK', label: 'Verso de la CNI' },
    ],
  },
  PASSPORT: {
    code: 'PASSPORT',
    label: 'Passeport',
    description: "Page d'identification avec photo et numéro de passeport.",
    sides: [{ side: 'PASSPORT_ID', label: "Page d'identification du passeport" }],
  },
  CIP: {
    code: 'CIP',
    label: "Certificat d'Identification Personnelle (CIP)",
    description: 'Recto et verso du CIP en cours de validité.',
    sides: [
      { side: 'FRONT', label: 'Recto du CIP' },
      { side: 'BACK', label: 'Verso du CIP' },
    ],
  },
};

const ALL_DOC_CATEGORIES: Array<{
  type: VerificationDocumentType;
  label: string;
  description: string;
}> = [
  {
    type: VerificationDocumentType.IDENTITY,
    label: "Pièce d'identité",
    description: "Carte d'identité nationale, passeport ou CIP en cours de validité.",
  },
  {
    type: VerificationDocumentType.REGISTRE,
    label: 'Registre de commerce / RCCM',
    description: 'Extrait RCCM ou attestation d’immatriculation pour les sociétés.',
  },
  {
    type: VerificationDocumentType.ADDRESS,
    label: 'Justificatif de domicile / local',
    description: "Facture récente ou attestation d'adresse professionnelle.",
  },
  {
    type: VerificationDocumentType.LICENCE,
    label: 'Justificatif d’activité / licence',
    description: "Autorisation d'exercer ou document fiscal si applicable.",
  },
  {
    type: VerificationDocumentType.PHOTO_BOUTIQUE,
    label: 'Photo du point de vente / stock',
    description: 'Preuve visuelle facultative de votre activité commerciale.',
  },
];

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly legalService?: LegalService,
  ) {}

  private async getAcceptedIdDocumentTypes(): Promise<AcceptedIdDocumentType[]> {
    const settings = await this.prisma.platformSettings.findUnique({ where: { id: 'global' } });
    const data = (settings?.data as Record<string, any> | null) ?? {};
    const configured = data?.kycConfig?.acceptedDocumentTypes;
    if (Array.isArray(configured) && configured.length > 0) {
      const valid = configured.filter((t): t is AcceptedIdDocumentType =>
        (ACCEPTED_ID_DOCUMENT_TYPES as readonly string[]).includes(String(t)),
      );
      if (valid.length > 0) return valid;
    }
    return [...ACCEPTED_ID_DOCUMENT_TYPES];
  }

  private async getRetentionPolicyDays(): Promise<{
    approvedDays: number;
    rejectedDays: number;
    replacedDays: number;
    abandonedDays: number;
  }> {
    const settings = await this.prisma.platformSettings.findUnique({ where: { id: 'global' } });
    const data = (settings?.data as Record<string, any> | null) ?? {};
    const rp = data?.retentionPolicy ?? {};
    return {
      approvedDays: Math.max(1, Number(rp.approvedRetentionDays ?? 7)),
      rejectedDays: Math.max(1, Number(rp.rejectedRetentionDays ?? 15)),
      replacedDays: Math.max(1, Number(rp.replacedRetentionDays ?? 1)),
      abandonedDays: Math.max(1, Number(rp.abandonedRetentionDays ?? 30)),
    };
  }

  private splitOwnerName(fullName?: string | null): { firstName: string | null; lastName: string | null } {
    const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { firstName: null, lastName: null };
    if (parts.length === 1) return { firstName: parts[0], lastName: null };
    return { firstName: parts.slice(0, -1).join(' '), lastName: parts[parts.length - 1] };
  }

  private validateStep1(dossier: Partial<KycDossier>): { valid: boolean; missingFields: string[] } {
    const missing: string[] = [];
    if (!dossier.lastName?.trim()) missing.push('Nom légal');
    if (!dossier.firstName?.trim()) missing.push('Prénoms');
    if (!dossier.birthDate) {
      missing.push('Date de naissance');
    } else {
      const dob = new Date(dossier.birthDate);
      if (Number.isNaN(dob.getTime())) {
        missing.push('Date de naissance valide');
      } else {
        const ageDiff = Date.now() - dob.getTime();
        const ageYears = ageDiff / (365.25 * 24 * 60 * 60 * 1000);
        if (ageYears < 18) missing.push('Âge minimum 18 ans');
      }
    }
    if (!dossier.country?.trim()) missing.push('Pays de résidence');
    if (!dossier.city?.trim()) missing.push('Ville');
    if (!dossier.businessAddress?.trim()) missing.push('Adresse de résidence');
    if (!dossier.phone?.trim()) missing.push('Numéro de téléphone');
    if (!dossier.email?.trim()) missing.push('Adresse email');
    if (dossier.sellerType === KycSellerType.COMPANY && !dossier.legalName?.trim()) {
      missing.push('Raison sociale');
    }
    return { valid: missing.length === 0, missingFields: missing };
  }

  private async ensureSellerBoutiqueAccess(user: AuthenticatedUser, boutiqueId: string) {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        owner: {
          select: {
            id: true,
            email: true,
            name: true,
            phone: true,
            defaultAddress: true,
            defaultCity: true,
          },
        },
        kycDossier: true,
        verificationDocuments: {
          where: { replacedAt: null },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!boutique) {
      throw new NotFoundException('Boutique introuvable.');
    }
    if (user.role !== 'ADMIN' && boutique.ownerId !== user.id) {
      throw new ForbiddenException('Accès refusé au dossier KYC de cette boutique.');
    }
    return boutique;
  }

  /**
   * Résout le dossier KYC canonique du propriétaire légal (Phase 3 : KYC associé au vendeur).
   * Si le vendeur possède déjà un KYC approuvé sur une autre boutique dont il est le même
   * propriétaire légal, ce dossier fait foi sans redemander de vérification.
   */
  private async resolveOwnerCanonicalDossier(boutique: {
    id: string;
    ownerId: string;
    email: string | null;
    phone: string | null;
    city: string | null;
    country: string | null;
    owner: {
      id: string;
      email: string;
      name: string | null;
      phone: string | null;
      defaultAddress: string | null;
      defaultCity: string | null;
    };
    kycDossier: KycDossier | null;
  }): Promise<KycDossier> {
    const ownerDossiers = await this.prisma.kycDossier.findMany({
      where: {
        OR: [{ ownerId: boutique.ownerId }, { boutique: { ownerId: boutique.ownerId } }],
      },
      orderBy: { updatedAt: 'desc' },
    });

    const approved = ownerDossiers.find((d) => d.status === KycDossierStatus.APPROVED);
    if (approved) {
      if (!approved.ownerId) {
        return this.prisma.kycDossier.update({
          where: { id: approved.id },
          data: { ownerId: boutique.ownerId },
        });
      }
      return approved;
    }

    const active = ownerDossiers.find(
      (d) =>
        d.status === KycDossierStatus.UNDER_REVIEW ||
        d.status === KycDossierStatus.SUBMITTED ||
        d.status === KycDossierStatus.RESUBMITTED,
    );
    if (active) {
      if (!active.ownerId) {
        return this.prisma.kycDossier.update({
          where: { id: active.id },
          data: { ownerId: boutique.ownerId },
        });
      }
      return active;
    }

    if (boutique.kycDossier) {
      if (!boutique.kycDossier.ownerId) {
        return this.prisma.kycDossier.update({
          where: { id: boutique.kycDossier.id },
          data: { ownerId: boutique.ownerId },
        });
      }
      return boutique.kycDossier;
    }

    if (ownerDossiers[0]) {
      return ownerDossiers[0];
    }

    const { firstName, lastName } = this.splitOwnerName(boutique.owner.name);
    return this.prisma.kycDossier.create({
      data: {
        boutiqueId: boutique.id,
        ownerId: boutique.ownerId,
        status: KycDossierStatus.DRAFT,
        firstName,
        lastName,
        email: boutique.owner.email || boutique.email,
        phone: boutique.owner.phone || boutique.phone,
        city: boutique.owner.defaultCity || boutique.city,
        country: boutique.country || 'Bénin',
        businessAddress: boutique.owner.defaultAddress,
      },
    });
  }

  private async getDossierDocuments(dossier: KycDossier, ownerId: string) {
    return this.prisma.verificationDocument.findMany({
      where: {
        replacedAt: null,
        OR: [{ boutiqueId: dossier.boutiqueId }, { ownerId }],
      },
      include: {
        storedObject: {
          select: { status: true, deletedAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getSellerDossier(user: AuthenticatedUser, boutiqueId: string) {
    const boutique = await this.ensureSellerBoutiqueAccess(user, boutiqueId);
    const dossier = await this.resolveOwnerCanonicalDossier(boutique);
    const requiredTypes = REQUIRED_DOCS_BY_TYPE[dossier.sellerType];
    const acceptedIdDocumentTypes = await this.getAcceptedIdDocumentTypes();
    const docs = await this.getDossierDocuments(dossier, boutique.ownerId);

    const { firstName: ownerFirst, lastName: ownerLast } = this.splitOwnerName(boutique.owner.name);
    const hydratedProfile = {
      firstName: dossier.firstName ?? ownerFirst,
      lastName: dossier.lastName ?? ownerLast,
      birthDate: dossier.birthDate?.toISOString().slice(0, 10) ?? null,
      country: dossier.country ?? boutique.country ?? 'Bénin',
      city: dossier.city ?? boutique.owner.defaultCity ?? boutique.city ?? null,
      phone: dossier.phone ?? boutique.owner.phone ?? boutique.phone ?? null,
      email: dossier.email ?? boutique.owner.email ?? boutique.email ?? null,
      businessAddress: dossier.businessAddress ?? boutique.owner.defaultAddress ?? null,
    };

    const step1Check = this.validateStep1({
      ...dossier,
      ...hydratedProfile,
      birthDate: dossier.birthDate,
    });

    const ownerBoutiquesCount = await this.prisma.boutique.count({
      where: { ownerId: boutique.ownerId },
    });

    return {
      boutiqueId: boutique.id,
      boutiqueName: boutique.name,
      ownerId: boutique.ownerId,
      ownerBoutiquesCount,
      inheritedFromOwnerKyc: dossier.boutiqueId !== boutique.id,
      verificationStatus:
        dossier.status === KycDossierStatus.APPROVED
          ? VerificationStatus.VERIFIED
          : boutique.verificationStatus,
      dossier: {
        id: dossier.id,
        sellerType: dossier.sellerType,
        status: dossier.status,
        firstName: hydratedProfile.firstName,
        lastName: hydratedProfile.lastName,
        birthDate: hydratedProfile.birthDate,
        country: hydratedProfile.country,
        city: hydratedProfile.city,
        phone: hydratedProfile.phone,
        email: hydratedProfile.email,
        legalName: dossier.legalName,
        registrationNo: dossier.registrationNo,
        businessAddress: hydratedProfile.businessAddress,
        taxId: dossier.taxId,
        idDocumentType: (dossier.idDocumentType as AcceptedIdDocumentType | null) ?? 'CNI',
        privacyAcceptedAt: dossier.privacyAcceptedAt?.toISOString() ?? null,
        submittedAt: dossier.submittedAt?.toISOString() ?? null,
        lastReviewedAt: dossier.lastReviewedAt?.toISOString() ?? null,
        decisionReason: dossier.decisionReason,
        submissionCount: dossier.submissionCount,
      },
      step1Complete: step1Check.valid,
      step1MissingFields: step1Check.missingFields,
      acceptedIdDocumentTypes: acceptedIdDocumentTypes.map((code) => ID_DOC_CATALOG[code]),
      requiredDocumentTypes: requiredTypes,
      categories: ALL_DOC_CATEGORIES.map((c) => ({
        ...c,
        required: requiredTypes.includes(c.type),
      })),
      documents: docs.map((d) => ({
        id: d.id,
        type: d.type,
        documentSide: d.documentSide,
        label: d.label,
        status: d.status,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        rejectionReason: d.rejectionReason,
        storedObjectId: d.storedObject?.status === StoredObjectStatus.DELETED ? null : d.storedObjectId,
        fileDeleted: d.storedObject?.status === StoredObjectStatus.DELETED || Boolean(d.storedObjectId === null && d.storageKey === null),
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
    };
  }

  async updateProfile(user: AuthenticatedUser, boutiqueId: string, dto: UpdateKycProfileDto) {
    const boutique = await this.ensureSellerBoutiqueAccess(user, boutiqueId);
    const dossier = await this.resolveOwnerCanonicalDossier(boutique);

    if (
      dossier.status === KycDossierStatus.SUBMITTED ||
      dossier.status === KycDossierStatus.UNDER_REVIEW ||
      dossier.status === KycDossierStatus.RESUBMITTED ||
      dossier.status === KycDossierStatus.APPROVED
    ) {
      throw new BadRequestException(
        'Le dossier ne peut pas être modifié pendant son examen ou après validation.',
      );
    }

    let parsedBirthDate: Date | undefined;
    if (dto.birthDate !== undefined) {
      parsedBirthDate = new Date(dto.birthDate);
      if (Number.isNaN(parsedBirthDate.getTime())) {
        throw new BadRequestException('Date de naissance invalide.');
      }
      const ageYears = (Date.now() - parsedBirthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
      if (ageYears < 18) {
        throw new BadRequestException('Le vendeur doit être majeur (18 ans minimum).');
      }
    }

    if (dto.idDocumentType !== undefined) {
      const accepted = await this.getAcceptedIdDocumentTypes();
      if (!accepted.includes(dto.idDocumentType)) {
        throw new BadRequestException('Type de pièce d’identité non accepté.');
      }
    }

    const updated = await this.prisma.kycDossier.update({
      where: { id: dossier.id },
      data: {
        ownerId: boutique.ownerId,
        ...(dto.sellerType !== undefined ? { sellerType: dto.sellerType } : {}),
        ...(dto.firstName !== undefined ? { firstName: dto.firstName.trim() } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName.trim() } : {}),
        ...(parsedBirthDate !== undefined ? { birthDate: parsedBirthDate } : {}),
        ...(dto.country !== undefined ? { country: dto.country.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
        ...(dto.legalName !== undefined ? { legalName: dto.legalName.trim() } : {}),
        ...(dto.registrationNo !== undefined ? { registrationNo: dto.registrationNo.trim() } : {}),
        ...(dto.businessAddress !== undefined ? { businessAddress: dto.businessAddress.trim() } : {}),
        ...(dto.taxId !== undefined ? { taxId: dto.taxId.trim() } : {}),
        ...(dto.idDocumentType !== undefined ? { idDocumentType: dto.idDocumentType } : {}),
        ...(dto.privacyAccepted === true ? { privacyAcceptedAt: new Date() } : {}),
      },
    });

    const step1 = this.validateStep1(updated);
    return {
      ...updated,
      step1Complete: step1.valid,
      step1MissingFields: step1.missingFields,
    };
  }

  async attachDocument(user: AuthenticatedUser, boutiqueId: string, dto: AttachKycDocumentDto) {
    const boutique = await this.ensureSellerBoutiqueAccess(user, boutiqueId);
    const dossier = await this.resolveOwnerCanonicalDossier(boutique);

    if (
      dossier.status === KycDossierStatus.UNDER_REVIEW ||
      dossier.status === KycDossierStatus.APPROVED
    ) {
      throw new BadRequestException(
        'Impossible d’ajouter un document pendant l’examen ou après approbation.',
      );
    }

    // Contrôle backend strict : Étape 1 obligatoire avant l'étape 2
    const step1 = this.validateStep1(dossier);
    if (!step1.valid) {
      throw new BadRequestException(
        `Veuillez d'abord compléter vos informations personnelles (Étape 1) : ${step1.missingFields.join(', ')}.`,
      );
    }

    const stored = await this.prisma.storedObject.findUnique({
      where: { id: dto.storedObjectId },
    });
    if (!stored || stored.status !== StoredObjectStatus.ACTIVE) {
      throw new BadRequestException('Objet de stockage introuvable ou non confirmé.');
    }
    if (
      stored.ownerId !== boutique.ownerId &&
      user.role !== 'ADMIN'
    ) {
      throw new ForbiddenException('Ce document n’appartient pas à votre dossier KYC privé.');
    }
    if (
      stored.purpose !== StoragePurpose.KYC_DOCUMENT ||
      stored.visibility !== 'PRIVATE'
    ) {
      throw new ForbiddenException('Ce document n’est pas un justificatif KYC privé valide.');
    }

    const side: KycDocumentSide = dto.documentSide ?? 'SUPPORTING';
    const retentionPolicy = await this.getRetentionPolicyDays();
    const now = new Date();
    const replacedDeleteAt = new Date(now.getTime() + retentionPolicy.replacedDays * 24 * 60 * 60 * 1000);

    const doc = await this.prisma.$transaction(async (tx) => {
      if (dto.idDocumentType && dossier.idDocumentType !== dto.idDocumentType) {
        await tx.kycDossier.update({
          where: { id: dossier.id },
          data: { idDocumentType: dto.idDocumentType },
        });
      }

      const created = await tx.verificationDocument.create({
        data: {
          boutiqueId: dossier.boutiqueId,
          ownerId: boutique.ownerId,
          type: dto.type,
          documentSide: side,
          label: dto.label.trim(),
          url: '',
          storedObjectId: stored.id,
          storageKey: stored.objectKey,
          mimeType: stored.detectedMimeType ?? stored.declaredMimeType,
          sizeBytes: stored.actualSizeBytes ?? stored.declaredSizeBytes,
          status: 'pending',
        },
      });

      // Marque l'ancien document du même emplacement comme remplacé (rétention 24h)
      const previousDocs = await tx.verificationDocument.findMany({
        where: {
          boutiqueId: dossier.boutiqueId,
          type: dto.type,
          documentSide: side,
          replacedAt: null,
          id: { not: created.id },
        },
      });

      for (const prev of previousDocs) {
        await tx.verificationDocument.update({
          where: { id: prev.id },
          data: { replacedAt: now, replacedByDocId: created.id },
        });
        if (prev.storedObjectId) {
          await tx.storedObject.updateMany({
            where: { id: prev.storedObjectId, legalHold: false },
            data: {
              replacedAt: now,
              retentionUntil: replacedDeleteAt,
              deletionScheduledAt: replacedDeleteAt,
              deletionStatus: 'SCHEDULED',
            },
          });
        }
      }

      return created;
    });

    return {
      id: doc.id,
      type: doc.type,
      documentSide: doc.documentSide,
      label: doc.label,
      status: doc.status,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      storedObjectId: doc.storedObjectId,
      createdAt: doc.createdAt.toISOString(),
    };
  }

  async deleteDocument(user: AuthenticatedUser, boutiqueId: string, docId: string) {
    const boutique = await this.ensureSellerBoutiqueAccess(user, boutiqueId);
    const dossier = await this.resolveOwnerCanonicalDossier(boutique);
    if (
      dossier.status === KycDossierStatus.UNDER_REVIEW ||
      dossier.status === KycDossierStatus.APPROVED
    ) {
      throw new ForbiddenException(
        'Impossible de supprimer un document lorsque le dossier est en examen ou approuvé.',
      );
    }
    const doc = await this.prisma.verificationDocument.findFirst({
      where: {
        id: docId,
        OR: [{ boutiqueId }, { boutiqueId: dossier.boutiqueId }, { ownerId: boutique.ownerId }],
      },
    });
    if (!doc) {
      throw new NotFoundException('Document KYC introuvable.');
    }
    if (doc.legalHold || doc.status === 'approved') {
      throw new ForbiddenException('Un document approuvé ou sous conservation légale ne peut pas être supprimé.');
    }

    await this.prisma.verificationDocument.delete({ where: { id: doc.id } });
    if (doc.storedObjectId) {
      await this.storage.deleteObject(user, doc.storedObjectId).catch(() => {});
    }
    return { deleted: true, id: doc.id };
  }

  async submitDossier(
    user: AuthenticatedUser,
    boutiqueId: string,
    dto?: SubmitKycDossierDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const boutique = await this.ensureSellerBoutiqueAccess(user, boutiqueId);
    const dossier = await this.resolveOwnerCanonicalDossier(boutique);

    const allowedFrom: KycDossierStatus[] = [
      KycDossierStatus.DRAFT,
      KycDossierStatus.NEEDS_MORE_INFO,
      KycDossierStatus.REJECTED,
    ];
    if (!allowedFrom.includes(dossier.status)) {
      throw new BadRequestException('Ce dossier est déjà soumis ou validé.');
    }

    // 1. Vérification stricte de l'étape 1 côté backend
    const step1 = this.validateStep1(dossier);
    if (!step1.valid) {
      throw new BadRequestException(
        `Informations personnelles incomplètes : ${step1.missingFields.join(', ')}.`,
      );
    }

    // 2. Vérification de l'étape 2 (pièce d'identité selon le type choisi)
    const idDocType = (dto?.idDocumentType ?? dossier.idDocumentType ?? 'CNI') as AcceptedIdDocumentType;
    const acceptedTypes = await this.getAcceptedIdDocumentTypes();
    if (!acceptedTypes.includes(idDocType)) {
      throw new BadRequestException('Type de pièce d’identité non autorisé.');
    }

    const docs = await this.getDossierDocuments(dossier, boutique.ownerId);
    const usableDocs = docs.filter((d) => d.status !== 'rejected' && !d.replacedAt);

    const requiredSides = REQUIRED_SIDES_BY_ID_DOC[idDocType];
    const identityDocs = usableDocs.filter((d) => d.type === VerificationDocumentType.IDENTITY);
    const missingSides = requiredSides.filter(
      (side) => !identityDocs.some((d) => (d.documentSide || 'FRONT') === side),
    );
    if (missingSides.length > 0) {
      throw new BadRequestException(
        `Pièce d'identité incomplète (${idDocType}) : fichiers manquants (${missingSides.join(', ')}).`,
      );
    }

    if (dossier.sellerType === KycSellerType.COMPANY) {
      const hasRegistre = usableDocs.some((d) => d.type === VerificationDocumentType.REGISTRE);
      if (!hasRegistre) {
        throw new BadRequestException(
          'Document obligatoire manquant pour une société : Registre de commerce / RCCM.',
        );
      }
    }

    // 3. Consentement notice de confidentialité (Étape 3)
    const privacyAcceptedAt =
      dto?.privacyAccepted === true ? new Date() : dossier.privacyAcceptedAt;
    if (!privacyAcceptedAt) {
      throw new BadRequestException(
        'Vous devez prendre connaissance et accepter la notice de confidentialité avant la soumission.',
      );
    }

    const nextStatus =
      dossier.submissionCount > 0 ? KycDossierStatus.RESUBMITTED : KycDossierStatus.SUBMITTED;
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.kycDossier.update({
        where: { id: dossier.id },
        data: {
          ownerId: boutique.ownerId,
          idDocumentType: idDocType,
          privacyAcceptedAt,
          status: nextStatus,
          submittedAt: now,
          submissionCount: { increment: 1 },
          decisionReason: null,
        },
      });
      await tx.boutique.updateMany({
        where: { ownerId: boutique.ownerId },
        data: { verificationStatus: VerificationStatus.PENDING },
      });

      const sellerEmail = dossier.email || boutique.email || boutique.owner?.email;
      const sellerNotifKey = `kyc:submitted:${saved.id}:${saved.submissionCount}`;
      const existingSellerNotif = await tx.notification.findUnique({
        where: { idempotencyKey: sellerNotifKey },
      });
      if (!existingSellerNotif) {
        await tx.notification.create({
          data: {
            boutiqueId: boutique.id,
            idempotencyKey: sellerNotifKey,
            type: 'kyc_submitted',
            title:
              nextStatus === KycDossierStatus.RESUBMITTED
                ? 'Dossier KYC re-soumis'
                : 'Dossier KYC soumis',
            message: `Votre dossier de vérification pour ${boutique.name} a bien été transmis et est en attente d'examen.`,
          },
        });
      }

      const adminNotifKey = `admin:kyc:submitted:${saved.id}:${saved.submissionCount}`;
      const existingAdminNotif = await tx.adminNotification.findUnique({
        where: { idempotencyKey: adminNotifKey },
      });
      if (!existingAdminNotif) {
        await tx.adminNotification.create({
          data: {
            idempotencyKey: adminNotifKey,
            type: 'kyc_submitted',
            title:
              nextStatus === KycDossierStatus.RESUBMITTED
                ? 'Dossier KYC re-soumis à examiner'
                : 'Nouveau dossier KYC soumis',
            message: `La boutique ${boutique.name} a transmis un dossier de vérification d'identité.`,
            targetType: 'boutique',
            targetId: boutique.id,
          },
        });
      }

      if (this.mailService && sellerEmail) {
        await this.mailService.enqueueStoreStatus(
          sellerEmail,
          {
            boutiqueId: boutique.id,
            eventKey: `kyc-submitted:${saved.submissionCount}`,
            sellerName: [dossier.firstName, dossier.lastName].filter(Boolean).join(' ') || boutique.owner?.name || boutique.name,
            boutiqueName: boutique.name,
            statusTitle:
              nextStatus === KycDossierStatus.RESUBMITTED
                ? 'Dossier KYC re-soumis'
                : 'Dossier KYC soumis',
            summary: `Votre dossier de vérification d'identité vendeur a bien été transmis pour examen manuel par notre équipe.`,
          },
          tx,
        );
      }

      if (this.mailService) {
        const admins = await tx.user.findMany({
          where: { role: 'ADMIN', status: 'ACTIVE' },
          select: { email: true, name: true },
          take: 20,
        });
        for (const adm of admins) {
          if (!adm.email) continue;
          await this.mailService.enqueueStoreStatus(
            adm.email,
            {
              boutiqueId: boutique.id,
              eventKey: `admin-kyc-submitted:${saved.id}:${saved.submissionCount}:${adm.email}`,
              sellerName: adm.name || 'Administrateur',
              boutiqueName: boutique.name,
              statusTitle: 'Nouveau dossier KYC à examiner',
              summary: `La boutique ${boutique.name} a soumis un dossier de vérification d'identité dans la console d'administration.`,
            },
            tx,
          );
        }
      }

      return saved;
    });

    if (this.legalService) {
      const docs = dto?.acceptedLegalDocs?.length
        ? dto.acceptedLegalDocs
        : [{ slug: 'kyc' }, { slug: 'confidentialite' }, { slug: 'contrat-vendeur' }];
      await this.legalService
        .recordAcceptances({
          userId: boutique.ownerId,
          boutiqueId: boutique.id,
          context: 'KYC',
          documents: docs,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        })
        .catch(() => {});
    }

    return updated;
  }

  async getDocumentReadUrl(user: AuthenticatedUser, boutiqueId: string, docId: string) {
    const boutique = await this.ensureSellerBoutiqueAccess(user, boutiqueId);
    const doc = await this.prisma.verificationDocument.findFirst({
      where: {
        id: docId,
        OR: [{ boutiqueId }, { ownerId: boutique.ownerId }],
      },
    });
    if (!doc) {
      throw new NotFoundException('Document KYC introuvable.');
    }
    if (!doc.storedObjectId) {
      throw new NotFoundException('Ce document a été supprimé ou ne dispose plus de fichier privé.');
    }
    return this.storage.getPrivateReadUrl(user, doc.storedObjectId);
  }

  async startAdminReview(admin: AuthenticatedUser, boutiqueId: string) {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        owner: { select: { id: true, email: true, name: true, phone: true, defaultAddress: true, defaultCity: true } },
        kycDossier: true,
      },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable.');
    const dossier = await this.resolveOwnerCanonicalDossier(boutique);

    if (
      dossier.status !== KycDossierStatus.SUBMITTED &&
      dossier.status !== KycDossierStatus.RESUBMITTED
    ) {
      return dossier;
    }

    return this.prisma.$transaction(async (tx) => {
      const saved = await tx.kycDossier.update({
        where: { id: dossier.id },
        data: {
          status: KycDossierStatus.UNDER_REVIEW,
          lastReviewerId: admin.id,
        },
      });

      const reviewNotifKey = `kyc:under_review:${saved.id}:${saved.submissionCount}`;
      const existingNotif = await tx.notification.findUnique({
        where: { idempotencyKey: reviewNotifKey },
      });
      if (!existingNotif) {
        await tx.notification.create({
          data: {
            boutiqueId: boutique.id,
            idempotencyKey: reviewNotifKey,
            type: 'kyc_under_review',
            title: 'Examen KYC en cours',
            message: `Votre dossier de vérification pour ${boutique.name} est actuellement en cours d'examen par notre équipe.`,
          },
        });
      }

      const sellerEmail = dossier.email || boutique.email || boutique.owner?.email;
      if (this.mailService && sellerEmail) {
        await this.mailService.enqueueStoreStatus(
          sellerEmail,
          {
            boutiqueId: boutique.id,
            eventKey: `kyc-under-review:${saved.submissionCount}`,
            sellerName: [dossier.firstName, dossier.lastName].filter(Boolean).join(' ') || boutique.owner?.name || boutique.name,
            boutiqueName: boutique.name,
            statusTitle: 'Examen KYC en cours',
            summary: `Notre équipe a commencé l'examen de votre dossier de vérification d'identité pour ${boutique.name}.`,
          },
          tx,
        );
      }

      return saved;
    });
  }

  async adminDecide(admin: AuthenticatedUser, boutiqueId: string, dto: AdminKycDecisionDto) {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      include: {
        owner: { select: { id: true, email: true, name: true, phone: true, defaultAddress: true, defaultCity: true } },
        kycDossier: true,
        verificationDocuments: { where: { replacedAt: null } },
      },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable.');
    const dossier = await this.resolveOwnerCanonicalDossier(boutique);

    const canInvalidateApproved =
      dossier.status === KycDossierStatus.APPROVED &&
      (dto.decision === 'REJECTED' || dto.decision === 'NEEDS_MORE_INFO');

    if (
      !canInvalidateApproved &&
      dossier.status !== KycDossierStatus.SUBMITTED &&
      dossier.status !== KycDossierStatus.UNDER_REVIEW &&
      dossier.status !== KycDossierStatus.RESUBMITTED
    ) {
      throw new BadRequestException('Ce dossier n’est pas en attente de décision.');
    }

    const reason = dto.reason?.trim() || '';
    if ((dto.decision === 'REJECTED' || dto.decision === 'NEEDS_MORE_INFO') && reason.length < 5) {
      throw new BadRequestException('Un motif explicite (min. 5 caractères) est obligatoire.');
    }

    const docs = await this.getDossierDocuments(dossier, boutique.ownerId);
    const requiredTypes = REQUIRED_DOCS_BY_TYPE[dossier.sellerType];
    if (dto.decision === 'APPROVED') {
      const pendingOrValidDocs = docs.filter((d) => d.status !== 'rejected' && !d.replacedAt);
      const missing = requiredTypes.filter((t) => !pendingOrValidDocs.some((d) => d.type === t));
      if (missing.length > 0) {
        throw new BadRequestException(
          `Impossible d’approuver : documents obligatoires manquants (${missing.join(', ')}).`,
        );
      }
    }

    const nextDossierStatus: KycDossierStatus =
      dto.decision === 'APPROVED'
        ? KycDossierStatus.APPROVED
        : dto.decision === 'NEEDS_MORE_INFO'
          ? KycDossierStatus.NEEDS_MORE_INFO
          : KycDossierStatus.REJECTED;

    const nextBoutiqueVerificationStatus: VerificationStatus =
      dto.decision === 'APPROVED'
        ? VerificationStatus.VERIFIED
        : VerificationStatus.REJECTED;

    const now = new Date();
    const retention = await this.getRetentionPolicyDays();
    const retentionDays = dto.decision === 'APPROVED' ? retention.approvedDays : retention.rejectedDays;
    const scheduledDeleteAt = new Date(now.getTime() + retentionDays * 24 * 60 * 60 * 1000);

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.kycDossier.update({
        where: { id: dossier.id },
        data: {
          ownerId: boutique.ownerId,
          status: nextDossierStatus,
          lastReviewedAt: now,
          lastReviewerId: admin.id,
          decisionReason: reason || null,
        },
      });

      // Phase 3 : met à jour toutes les boutiques appartenant au même propriétaire légal
      await tx.boutique.updateMany({
        where: { ownerId: boutique.ownerId },
        data: { verificationStatus: nextBoutiqueVerificationStatus },
      });

      const docIds = docs.map((d) => d.id);
      const objIds = docs.map((d) => d.storedObjectId).filter((x): x is string => Boolean(x));

      if (dto.decision === 'APPROVED') {
        await tx.verificationDocument.updateMany({
          where: { id: { in: docIds }, status: 'pending' },
          data: { status: 'approved' },
        });
        if (objIds.length > 0) {
          await tx.storedObject.updateMany({
            where: { id: { in: objIds }, legalHold: false, status: StoredObjectStatus.ACTIVE },
            data: {
              retentionUntil: scheduledDeleteAt,
              deletionScheduledAt: scheduledDeleteAt,
              deletionStatus: 'SCHEDULED',
            },
          });
        }
      } else {
        await tx.verificationDocument.updateMany({
          where: { id: { in: docIds }, status: 'pending' },
          data: { status: 'rejected', rejectionReason: reason },
        });
        if (dto.decision === 'REJECTED' && objIds.length > 0) {
          await tx.storedObject.updateMany({
            where: { id: { in: objIds }, legalHold: false, status: StoredObjectStatus.ACTIVE },
            data: {
              retentionUntil: scheduledDeleteAt,
              deletionScheduledAt: scheduledDeleteAt,
              deletionStatus: 'SCHEDULED',
            },
          });
        }
        await tx.shopCertificationDossier.updateMany({
          where: { boutique: { ownerId: boutique.ownerId }, status: 'APPROVED' },
          data: {
            status: 'REVOKED',
            revokedAt: now,
            revocationReason: 'KYC vendeur invalidé ou soumis à correction.',
          },
        });
        await tx.boutique.updateMany({
          where: { ownerId: boutique.ownerId, certificationStatus: 'APPROVED' },
          data: { certificationStatus: 'REVOKED' },
        });
      }

      // Notification interne vendeur (idempotente, sans données sensibles)
      const decisionNotifType =
        dto.decision === 'APPROVED'
          ? 'kyc_approved'
          : dto.decision === 'NEEDS_MORE_INFO'
            ? 'kyc_needs_more_info'
            : 'kyc_rejected';
      const decisionNotifKey = `kyc:decision:${saved.id}:${saved.submissionCount}:${dto.decision}`;
      const existingDecisionNotif = await tx.notification.findUnique({
        where: { idempotencyKey: decisionNotifKey },
      });
      if (!existingDecisionNotif) {
        await tx.notification.create({
          data: {
            boutiqueId: boutique.id,
            idempotencyKey: decisionNotifKey,
            type: decisionNotifType,
            title:
              dto.decision === 'APPROVED'
                ? 'Identité vendeur approuvée'
                : dto.decision === 'NEEDS_MORE_INFO'
                  ? 'Compléments demandés pour votre KYC'
                  : 'Dossier KYC refusé',
            message:
              dto.decision === 'APPROVED'
                ? 'Votre identité a été vérifiée avec succès. Vous pouvez désormais publier vos produits et vendre sur ZennShop.'
                : reason,
          },
        });
      }

      await tx.adminLog.create({
        data: {
          adminId: admin.id,
          action:
            dto.decision === 'APPROVED'
              ? 'kyc.approved'
              : dto.decision === 'NEEDS_MORE_INFO'
                ? 'kyc.needs_more_info'
                : 'kyc.rejected',
          targetType: 'boutique',
          targetId: boutique.id,
          targetLabel: boutique.name,
          details: {
            dossierId: dossier.id,
            ownerId: boutique.ownerId,
            decision: dto.decision,
            reason: reason || null,
          },
        },
      });

      const sellerEmail = dossier.email || boutique.email || boutique.owner?.email;
      if (this.mailService && sellerEmail) {
        const titleMap = {
          APPROVED: 'Vérification KYC approuvée',
          REJECTED: 'Vérification KYC refusée',
          NEEDS_MORE_INFO: 'Complément requis pour votre dossier KYC',
        } as const;
        const summaryMap = {
          APPROVED: `Votre identité vendeur a été approuvée. Toutes vos boutiques sont désormais autorisées à vendre sur ZennShop.`,
          REJECTED: `Votre dossier de vérification d'identité a été refusé.`,
          NEEDS_MORE_INFO: `Des informations ou documents complémentaires sont nécessaires pour finaliser votre vérification d'identité.`,
        } as const;

        await this.mailService.enqueueStoreStatus(
          sellerEmail,
          {
            boutiqueId: boutique.id,
            eventKey: `kyc-decision:${saved.submissionCount}:${dto.decision}`,
            sellerName: [dossier.firstName, dossier.lastName].filter(Boolean).join(' ') || boutique.owner?.name || boutique.name,
            boutiqueName: boutique.name,
            statusTitle: titleMap[dto.decision],
            summary: summaryMap[dto.decision],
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
