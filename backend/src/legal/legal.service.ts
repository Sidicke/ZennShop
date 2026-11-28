import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  LEGAL_DOCUMENTS_BY_SLUG,
  LEGAL_DOCUMENTS_CATALOG,
  type LegalAcceptanceContext,
} from './legal-catalog';

export interface AcceptedDocInput {
  slug: string;
  version?: string;
}

export interface RecordAcceptanceParams {
  userId?: string;
  orderId?: string;
  boutiqueId?: string;
  context: LegalAcceptanceContext;
  documents: AcceptedDocInput[];
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class LegalService {
  constructor(private readonly prisma: PrismaService) {}

  getCatalog() {
    return LEGAL_DOCUMENTS_CATALOG;
  }

  getDocumentMeta(slug: string) {
    const doc = LEGAL_DOCUMENTS_BY_SLUG[slug];
    if (!doc) {
      throw new BadRequestException(`Document juridique inconnu : ${slug}`);
    }
    return doc;
  }

  private hashIp(ip?: string): string | null {
    const trimmed = ip?.trim();
    if (!trimmed) return null;
    return createHash('sha256').update(trimmed).digest('hex').slice(0, 32);
  }

  async recordAcceptances(params: RecordAcceptanceParams) {
    if (!params.documents?.length) {
      throw new BadRequestException('Aucun document juridique à enregistrer.');
    }

    // Déduplique les slugs et valide contre le catalogue officiel (aucun document interne ne peut être accepté).
    const seen = new Set<string>();
    const validated = [] as Array<{ slug: string; title: string; version: string }>;
    for (const item of params.documents) {
      const slug = item.slug?.trim();
      if (!slug || seen.has(slug)) continue;
      const meta = LEGAL_DOCUMENTS_BY_SLUG[slug];
      if (!meta) {
        throw new BadRequestException(`Document juridique non reconnu : ${slug}`);
      }
      seen.add(slug);
      validated.push({
        slug: meta.slug,
        title: meta.title,
        version: item.version?.trim() || meta.version,
      });
    }

    if (!validated.length) {
      throw new BadRequestException('Aucun document juridique valide fourni.');
    }

    const acceptedAt = new Date();
    const ipHash = this.hashIp(params.ipAddress);
    const userAgent = params.userAgent?.trim().slice(0, 250) || null;

    const created = await this.prisma.$transaction(
      validated.map((doc) =>
        this.prisma.legalAcceptance.create({
          data: {
            userId: params.userId ?? null,
            orderId: params.orderId ?? null,
            boutiqueId: params.boutiqueId ?? null,
            documentSlug: doc.slug,
            documentTitle: doc.title,
            documentVersion: doc.version,
            context: params.context,
            acceptedAt,
            ipHash,
            userAgent,
          },
        }),
      ),
    );

    return created.map((row) => ({
      id: row.id,
      documentSlug: row.documentSlug,
      documentTitle: row.documentTitle,
      documentVersion: row.documentVersion,
      context: row.context,
      acceptedAt: row.acceptedAt.toISOString(),
      orderId: row.orderId,
      boutiqueId: row.boutiqueId,
      route: LEGAL_DOCUMENTS_BY_SLUG[row.documentSlug]?.route ?? `/legal/${row.documentSlug}`,
    }));
  }

  async getUserAcceptances(userId: string) {
    const [records, kycDossiers] = await Promise.all([
      this.prisma.legalAcceptance.findMany({
        where: {
          OR: [{ userId }, { order: { userId } }],
        },
        include: {
          order: { select: { reference: true } },
        },
        orderBy: { acceptedAt: 'desc' },
        take: 100,
      }),
      this.prisma.kycDossier.findMany({
        where: {
          OR: [{ ownerId: userId }, { boutique: { ownerId: userId } }],
          privacyAcceptedAt: { not: null },
        },
        select: { id: true, boutiqueId: true, privacyAcceptedAt: true },
        orderBy: { privacyAcceptedAt: 'desc' },
        take: 5,
      }),
    ]);

    const items = records.map((row) => {
      const currentMeta = LEGAL_DOCUMENTS_BY_SLUG[row.documentSlug];
      return {
        id: row.id,
        documentSlug: row.documentSlug,
        documentTitle: row.documentTitle,
        acceptedVersion: row.documentVersion,
        currentVersion: currentMeta?.version ?? row.documentVersion,
        isLatestVersion: currentMeta ? currentMeta.version === row.documentVersion : true,
        context: row.context,
        acceptedAt: row.acceptedAt.toISOString(),
        orderReference: row.order?.reference ?? null,
        boutiqueId: row.boutiqueId,
        route: currentMeta?.route ?? `/legal/${row.documentSlug}`,
      };
    });

    // Compatibilité avec les dossiers KYC soumis avant la mise en place de la table LegalAcceptance.
    const hasKycAcceptance = items.some((i) => i.context === 'KYC' && i.documentSlug === 'kyc');
    if (!hasKycAcceptance && kycDossiers[0]?.privacyAcceptedAt) {
      const kycMeta = LEGAL_DOCUMENTS_BY_SLUG['kyc'];
      items.push({
        id: `legacy-kyc-${kycDossiers[0].id}`,
        documentSlug: 'kyc',
        documentTitle: kycMeta.title,
        acceptedVersion: 'notice-kyc-v1',
        currentVersion: kycMeta.version,
        isLatestVersion: false,
        context: 'KYC',
        acceptedAt: kycDossiers[0].privacyAcceptedAt.toISOString(),
        orderReference: null,
        boutiqueId: kycDossiers[0].boutiqueId,
        route: kycMeta.route,
      });
    }

    return {
      acceptances: items,
      catalogCount: LEGAL_DOCUMENTS_CATALOG.length,
    };
  }
}
