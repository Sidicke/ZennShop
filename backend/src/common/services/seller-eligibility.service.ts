import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BoutiqueStatus,
  KycDossierStatus,
  Prisma,
  ShopCertificationStatus,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface BoutiqueEligibility {
  boutiqueId: string;
  isBoutiqueActive: boolean;
  isOwnerActive: boolean;
  isKycApproved: boolean;
  isCertificationExpiredBlock: boolean;
  canPublishProducts: boolean;
  canAcceptOrders: boolean;
  reason: string | null;
}

/**
 * Politique centralisée d'éligibilité commerciale d'une boutique / d'un vendeur.
 *
 * Règles métier fondamentales :
 * 1. « Sur ZennShop, tout vendeur (propriétaire légal) doit vérifier son identité (KYC APPROVED)
 *    avant de vendre. Une identité vérifiée couvre les boutiques du même propriétaire légal. »
 * 2. « La certification d'une boutique est facultative au démarrage, mais devient obligatoire
 *    après atteinte d'un seuil si la politique progressive est activée par l'administration. »
 */
@Injectable()
export class SellerEligibilityService {
  constructor(private readonly prisma: PrismaService) {}

  /** Filtre Prisma réutilisable pour les catalogues, recherches et vitrines publiques. */
  sellableBoutiqueWhere(): Prisma.BoutiqueWhereInput {
    return {
      status: BoutiqueStatus.ACTIVE,
      owner: {
        status: UserStatus.ACTIVE,
        kycDossiers: { some: { status: KycDossierStatus.APPROVED } },
      },
    };
  }

  private async isCertificationAutoBlockEnabled(): Promise<boolean> {
    const settings = await this.prisma.platformSettings.findUnique({ where: { id: 'global' } });
    const data = (settings?.data as Record<string, any> | null) ?? {};
    return data?.certificationPolicy?.autoBlockEnabled === true;
  }

  async getBoutiqueEligibility(boutiqueId: string): Promise<BoutiqueEligibility> {
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      select: {
        id: true,
        status: true,
        ownerId: true,
        certificationStatus: true,
        certificationGraceDeadlineAt: true,
        owner: {
          select: {
            status: true,
            kycDossiers: {
              where: { status: KycDossierStatus.APPROVED },
              select: { id: true },
              take: 1,
            },
          },
        },
        kycDossier: { select: { status: true } },
      },
    });
    if (!boutique) {
      throw new NotFoundException('Boutique introuvable.');
    }

    const isOwnerActive = boutique.owner.status === UserStatus.ACTIVE;
    const isBoutiqueActive = boutique.status === BoutiqueStatus.ACTIVE;
    const isKycApproved =
      boutique.owner.kycDossiers.length > 0 ||
      boutique.kycDossier?.status === KycDossierStatus.APPROVED;

    let isCertificationExpiredBlock = false;
    if (
      boutique.certificationGraceDeadlineAt &&
      boutique.certificationGraceDeadlineAt <= new Date() &&
      boutique.certificationStatus !== ShopCertificationStatus.APPROVED
    ) {
      isCertificationExpiredBlock = await this.isCertificationAutoBlockEnabled();
    }

    let reason: string | null = null;
    if (!isOwnerActive) {
      reason = 'Le compte propriétaire est bloqué ou suspendu.';
    } else if (!isKycApproved) {
      reason =
        "Votre identité (KYC) doit être vérifiée et approuvée avant de publier des produits ou de recevoir des commandes. Vous pouvez enregistrer vos produits en brouillon.";
    } else if (!isBoutiqueActive) {
      reason = `Cette boutique est actuellement au statut ${boutique.status} et ne peut pas vendre publiquement.`;
    } else if (isCertificationExpiredBlock) {
      reason =
        'Le délai de régularisation pour la certification de cette boutique est expiré. Les nouvelles ventes sont suspendues jusqu’à validation de votre certification.';
    }

    const canPublishProducts = isOwnerActive && isBoutiqueActive && isKycApproved;
    const canAcceptOrders = canPublishProducts && !isCertificationExpiredBlock;
    return {
      boutiqueId: boutique.id,
      isBoutiqueActive,
      isOwnerActive,
      isKycApproved,
      isCertificationExpiredBlock,
      canPublishProducts,
      canAcceptOrders,
      reason,
    };
  }

  /** Vérifie si un produit peut être publié / activé (les brouillons isActive=false restent autorisés). */
  async assertCanPublishProduct(boutiqueId: string): Promise<void> {
    const el = await this.getBoutiqueEligibility(boutiqueId);
    if (!el.canPublishProducts) {
      throw new ForbiddenException(
        el.reason ?? 'Publication refusée : identité vendeur non vérifiée.',
      );
    }
  }

  /** Vérifie côté serveur qu'une boutique est autorisée à recevoir une nouvelle commande. */
  async assertCanAcceptOrder(boutiqueId: string): Promise<void> {
    const el = await this.getBoutiqueEligibility(boutiqueId);
    if (!el.canAcceptOrders) {
      throw new BadRequestException(
        el.reason ?? 'Cette boutique n’est pas autorisée à recevoir de commandes actuellement.',
      );
    }
  }
}
