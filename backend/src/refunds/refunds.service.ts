import { Injectable, NotFoundException, BadRequestException, ForbiddenException, ConflictException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { MailService } from '../mail/mail.service';

@Injectable()
export class RefundsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  async createRequest(clientId: string, orderId: string, reason: string, description?: string, evidenceUrl?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId, userId: clientId },
      select: { id: true, status: true, boutiqueId: true },
    });

    if (!order) throw new NotFoundException('Commande introuvable.');
    if (order.status !== 'PAID' && order.status !== 'DELIVERED') {
      throw new BadRequestException('Vous ne pouvez demander un remboursement que pour une commande payée.');
    }

    const existing = await this.prisma.refundRequest.findUnique({ where: { orderId } });
    if (existing) throw new BadRequestException('Une demande existe déjà pour cette commande.');

    try {
    return await this.prisma.$transaction(async (tx) => {
      // Sérialise le gel avec les demandes de retrait de cette boutique.
      await tx.$queryRaw`SELECT id FROM "Boutique" WHERE id = ${order.boutiqueId} FOR UPDATE`;
      const current = await tx.order.findFirst({ where: { id: orderId, userId: clientId, status: { in: ['PAID', 'DELIVERED'] } } });
      if (!current) throw new BadRequestException('Commande non remboursable.');
      const created = await tx.refundRequest.create({
        data: {
          orderId,
          clientId,
          boutiqueId: order.boutiqueId,
          reason,
          description,
          evidenceUrl,
        },
      });

      // Décision D4 & Règle 13/14 : Toute demande de remboursement bloque immédiatement le reversement vendeur non encore décaissé
      await tx.settlementAllocation.updateMany({
        where: {
          orderId,
          beneficiaryType: 'SELLER_BOUTIQUE',
          status: {
            in: [
              'PENDING_PAYMENT',
              'AWAITING_DELIVERY_VERIFICATION',
              'AWAITING_BUYER_CONFORMITY',
              'ELIGIBLE_FOR_RELEASE',
              'RELEASED_TO_WALLET',
            ],
          },
        },
        data: {
          status: 'ON_HOLD_DISPUTE',
          holdReason: `Demande de remboursement #${created.id} : ${reason}`,
        },
      });

      if (this.mailService) {
        const fullOrder = await tx.order.findUnique({
          where: { id: orderId },
          select: { reference: true, total: true, customerName: true, customerEmail: true, user: { select: { email: true, name: true } } },
        });
        const recipient = fullOrder?.customerEmail || fullOrder?.user?.email;
        if (recipient && fullOrder) {
          await this.mailService.enqueueRefundStatus(
            recipient,
            {
              refundId: created.id,
              recipientName: fullOrder.customerName || fullOrder.user?.name || 'Client',
              orderNumber: fullOrder.reference,
              amountFormatted: `${new Intl.NumberFormat('fr-FR').format(Math.round(Number(fullOrder.total)))} FCFA`,
              status: 'REQUESTED',
              notes: reason,
            },
            tx,
          );
        }
      }

      return created;
    });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Une demande existe déjà pour cette commande.');
      }
      throw error;
    }
  }

  private vendorScope(userId: string) {
    if (!userId || !userId.trim()) throw new ForbiddenException('Identité vendeur requise.');
    return { boutique: { ownerId: userId } };
  }

  async getVendorRequests(userId: string) {
    return this.prisma.refundRequest.findMany({
      where: this.vendorScope(userId),
      include: { order: true, client: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getVendorRequestById(userId: string, id: string) {
    const req = await this.prisma.refundRequest.findFirst({
      where: { id, ...this.vendorScope(userId) },
      include: { order: true, client: { select: { id: true, name: true, email: true } }, boutique: { select: { name: true } } },
    });
    if (!req) throw new NotFoundException('Demande introuvable.');
    return req;
  }

  async vendorReply(userId: string, id: string, comment: string) {
    const scope = this.vendorScope(userId);
    const req = await this.prisma.refundRequest.findFirst({ where: { id, ...scope } });
    if (!req) throw new NotFoundException('Demande introuvable.');
    if (req.status !== 'PENDING') throw new BadRequestException('Impossible de répondre à ce stade.');

    return this.prisma.refundRequest.update({
      where: { id, ...scope, status: 'PENDING' },
      data: {
        vendorComment: comment,
        vendorRepliedAt: new Date(),
        status: 'VENDOR_REPLIED',
      },
    });
  }

  async getAdminRequests() {
    return this.prisma.refundRequest.findMany({
      include: { 
        order: true, 
        client: { select: { id: true, name: true, email: true } },
        boutique: { select: { id: true, name: true } }
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAdminRequestById(id: string) {
    const req = await this.prisma.refundRequest.findUnique({
      where: { id },
      include: { order: true, client: { select: { id: true, name: true, email: true } }, boutique: { select: { name: true } } },
    });
    if (!req) throw new NotFoundException('Demande introuvable.');
    return req;
  }

  async adminDecide(id: string, action: 'APPROVE' | 'REJECT', resolutionText: string, adminId: string) {
    if (action !== 'APPROVE' && action !== 'REJECT') throw new BadRequestException('Décision invalide.');
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.refundRequest.updateMany({
        where: { id, status: { in: ['PENDING', 'VENDOR_REPLIED', 'REVIEWING'] } },
        data: {
          status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          resolutionText,
          adminNotes: action === 'APPROVE'
            ? 'Approuvé en interne ; exécution du remboursement externe en attente.'
            : 'Demande rejetée.',
        },
      });
      if (!result.count) throw new BadRequestException('Demande introuvable ou déjà traitée.');
      const request = await tx.refundRequest.findUniqueOrThrow({ where: { id } });
      await tx.adminLog.create({ data: { adminId, action: `REFUND_${action}`, targetType: 'REFUND', targetId: id,
        details: { orderId: request.orderId, decision: action, externalExecution: 'NOT_EXECUTED', resolutionText } } });

      if (action === 'REJECT') {
        // Ne débloque jamais une allocation retenue pour un autre litige.
        const openDispute = await tx.deliveryDispute.findFirst({
          where: { orderId: request.orderId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
        });
        if (!openDispute) {
          const held = await tx.settlementAllocation.findMany({
            where: { orderId: request.orderId, beneficiaryType: 'SELLER_BOUTIQUE',
              status: 'ON_HOLD_DISPUTE', holdReason: { startsWith: `Demande de remboursement #${id} :` } },
          });
          for (const allocation of held) {
            await tx.settlementAllocation.updateMany({
              where: { id: allocation.id, status: 'ON_HOLD_DISPUTE', holdReason: { startsWith: `Demande de remboursement #${id} :` } },
              data: { status: allocation.eligibleForReleaseAt ? 'AWAITING_BUYER_CONFORMITY' : 'AWAITING_DELIVERY_VERIFICATION', holdReason: null },
            });
          }
        }
      }
      // APPROVED = décision interne seulement. Pas de débit, ni de statut
      // REFUNDED sans preuve d'exécution externe. Les fonds gelés le restent.
      if (this.mailService) {
        const fullOrder = await tx.order.findUnique({
          where: { id: request.orderId },
          select: { reference: true, total: true, customerName: true, customerEmail: true, user: { select: { email: true, name: true } } },
        });
        const recipient = fullOrder?.customerEmail || fullOrder?.user?.email;
        if (recipient && fullOrder) {
          await this.mailService.enqueueRefundStatus(
            recipient,
            {
              refundId: request.id,
              recipientName: fullOrder.customerName || fullOrder.user?.name || 'Client',
              orderNumber: fullOrder.reference,
              amountFormatted: `${new Intl.NumberFormat('fr-FR').format(Math.round(Number(fullOrder.total)))} FCFA`,
              status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
              notes: resolutionText,
            },
            tx,
          );
        }
      }
      return request;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
