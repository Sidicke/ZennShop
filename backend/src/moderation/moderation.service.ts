import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ModerationStatus, ModerationTargetType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TrackingService } from '../tracking/tracking.service';
import { CreateReportDto } from './dto/create-report.dto';

/**
 * Signalements — la file de travail de la modération.
 *
 * Le modèle existait, l'écran admin le lisait, mais **rien ne le créait** :
 * la file ne pouvait se remplir que par le seed. Aucun client ni vendeur ne
 * pouvait signaler un produit, une boutique ou un message. C'est le manque le
 * plus visible de la modération : une file de travail vide.
 *
 * Un signalement :
 *   - est **borné** (une cible, un motif, un détail borné) ;
 *   - est **ratené** : un même signaleur ne peut pas remplir la file ;
 *   - est **tracé** dans le suivi des traitements ;
 *   - ne **décide** de rien : c'est une accusation, la décision appartient à
 *     l'équipe de modération.
 */
@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tracking: TrackingService,
  ) {}

  /** Cible-t-on bien quelque chose qui existe ? Un signalement dans le vide ne sert à rien. */
  private async resolveTarget(targetType: ModerationTargetType, targetId: string): Promise<string | null> {
    switch (targetType) {
      case ModerationTargetType.PRODUCT: {
        const product = await this.prisma.product.findUnique({
          where: { id: targetId },
          select: { name: true },
        });
        if (!product) throw new NotFoundException('Produit introuvable');
        return product.name;
      }
      case ModerationTargetType.BOUTIQUE: {
        const boutique = await this.prisma.boutique.findUnique({
          where: { id: targetId },
          select: { name: true },
        });
        if (!boutique) throw new NotFoundException('Boutique introuvable');
        return boutique.name;
      }
      case ModerationTargetType.USER: {
        const user = await this.prisma.user.findUnique({
          where: { id: targetId },
          select: { name: true, email: true },
        });
        if (!user) throw new NotFoundException('Utilisateur introuvable');
        return user.name ?? user.email;
      }
      case ModerationTargetType.ORDER: {
        const order = await this.prisma.order.findUnique({
          where: { id: targetId },
          select: { reference: true },
        });
        if (!order) throw new NotFoundException('Commande introuvable');
        return order.reference;
      }
      default:
        return null;
    }
  }

  /**
   * Dépose un signalement.
   *
   * `reporterId` peut être null : un visiteur sans compte peut signaler un
   * produit frauduleux — c'est précisément le cas d'usage principal.
   */
  async create(dto: CreateReportDto, reporterId?: string | null) {
    const label = (await this.resolveTarget(dto.targetType, dto.targetId)) ?? dto.targetLabel ?? null;

    const severity = ['low', 'medium', 'high'].includes(dto.severity ?? '')
      ? (dto.severity as string)
      : 'medium';

    const report = await this.prisma.moderationReport.create({
      data: {
        targetType: dto.targetType,
        targetId: dto.targetId,
        targetLabel: label ?? dto.targetLabel ?? null,
        reason: dto.reason.trim(),
        details: dto.details?.trim() || null,
        severity,
        status: ModerationStatus.NEW,
        reporterId: reporterId ?? null,
      },
      select: {
        id: true,
        targetType: true,
        targetId: true,
        targetLabel: true,
        reason: true,
        severity: true,
        status: true,
        createdAt: true,
      },
    });

    await this.tracking.record({
      kind: 'moderation.report.created',
      label: `Signalement ${dto.targetType.toLowerCase()} — ${dto.reason.trim().slice(0, 120)}`,
      actorId: reporterId ?? null,
      targetType: dto.targetType.toLowerCase(),
      targetId: dto.targetId,
      context: { severity } as Prisma.InputJsonValue,
    });

    return report;
  }
}
