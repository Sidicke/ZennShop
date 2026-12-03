import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { BoutiqueStatus, OrderStatus, PaymentMethod, Prisma } from '@prisma/client';
import { phoneMatchClause } from '../common/utils/normalize-phone.util';
import { MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SellerEligibilityService } from '../common/services/seller-eligibility.service';
import { LegalService } from '../legal/legal.service';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { MessagingService } from '../messaging/messaging.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { paydunyaOrderSlotKey, PAYDUNYA_SLOT_READY, PAYMENT_RECORD_EXPIRY, assertNoPayableInvoice } from '../paydunya/payment-intent';
import { TrackingService } from '../tracking/tracking.service';

const NEARBY_BENIN_CITIES = [
  'abomey-calavi', 'calavi', 'sèmè-kpodji', 'seme-kpodji', 'porto-novo',
  'ouidah', 'allada', 'torri-bossito', 'akpro-missérété', 'adjarra', 'aguégués',
];

type BoutiqueDeliveryPack = {
  id?: string;
  name?: string;
  price?: number;
  pricingMode?: string;
  minOrderAmount?: number;
  description?: string;
};

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly notificationsService: NotificationsService,
    private readonly messagingService: MessagingService,
    private readonly idempotencyService: IdempotencyService,
    private readonly tracking: TrackingService,
    @Optional() private readonly eligibility?: SellerEligibilityService,
    @Optional() private readonly legalService?: LegalService,
  ) {}

  /**
   * Création d'une commande depuis la vitrine (publique).
   * Le total est TOUJOURS recalculé côté serveur à partir du prix en base ;
   * le client ne fournit que les quantités + la livraison choisie.
   * Le stock est décrémenté dans la même transaction.
   */
  async create(
    boutiqueId: string,
    dto: CreateOrderDto,
    userId?: string,
    idempotencyKey?: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const IDEMPOTENCY_PATH = '/orders/create';

    // Vérification de l'idempotence : si la clé existe et n'est pas expirée,
    // on renvoie directement la réponse déjà calculée (anti-doublon réseau).
    if (idempotencyKey) {
      const cached = await this.idempotencyService.getRecord(idempotencyKey, IDEMPOTENCY_PATH);
      if (cached) return cached.responseBody;
    }

    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      select: { id: true, name: true, city: true, deliveryPacks: true, status: true },
    });
    if (!boutique) {
      throw new NotFoundException('Boutique introuvable');
    }
    if (boutique.status !== BoutiqueStatus.ACTIVE) {
      throw new BadRequestException("Cette boutique n'est pas encore ouverte aux commandes.");
    }
    await this.eligibility?.assertCanAcceptOrder(boutiqueId);

    let conversation = null;
    if (dto.conversationId) {
      conversation = await this.prisma.conversation.findFirst({
        where: {
          id: dto.conversationId,
          boutiqueId,
          ...(userId
            ? { userId }
            : dto.customerPhone
              ? phoneMatchClause(dto.customerPhone)
              : { id: 'impossible' }),
        },
      });
    }
    // Charge les produits demandés (scopés à la boutique)
    const productIds = dto.items.map((i) => i.productId);
    const uniqueProductIds = [...new Set(productIds)];
    const products = await this.prisma.product.findMany({
      where: { id: { in: uniqueProductIds }, boutiqueId, isActive: true },
      select: { id: true, name: true, price: true, stock: true },
    });
    if (products.length !== uniqueProductIds.length) {
      throw new BadRequestException('Certains produits sont indisponibles');
    }
    const productMap = new Map(products.map((p) => [p.id, p]));

    // Variantes des produits commandés
    const allProductVariants = await this.prisma.variant.findMany({
      where: { productId: { in: uniqueProductIds } },
      select: { id: true, name: true, value: true, priceDelta: true, productId: true, stock: true },
    });
    const variantById = new Map(allProductVariants.map((v) => [v.id, v]));

    // Calcule les lignes + vérifie le stock
    const lines = dto.items.map((item) => {
      const product = productMap.get(item.productId);
      if (!product) throw new BadRequestException('Produit introuvable');

      const rawVariantId =
        item.variantId && item.variantId !== 'defaut' ? item.variantId.trim() : undefined;

      let variant = rawVariantId ? variantById.get(rawVariantId) : undefined;

      // Si l'ID de variante provient d'un cache local (ex: "noir" ou ancien UUID après re-seed),
      // on tente une correspondance par valeur sur ce produit, sinon on replie sur le produit de base.
      if (rawVariantId && !variant) {
        const candidates = allProductVariants.filter((v) => v.productId === product.id);
        variant =
          candidates.find(
            (v) =>
              v.value.toLowerCase() === rawVariantId.toLowerCase() ||
              v.name.toLowerCase() === rawVariantId.toLowerCase(),
          ) ?? candidates[0];
      }

      if (variant && variant.productId !== product.id) {
        throw new BadRequestException('Variante invalide pour ce produit');
      }
      let unitPrice = product.price.plus(variant?.priceDelta ?? 0);
      if (
        conversation &&
        conversation.agreedPrice &&
        conversation.agreedPrice.toNumber() > 0 &&
        conversation.productId === product.id
      ) {
        unitPrice = new Prisma.Decimal(conversation.agreedPrice.toNumber()).plus(variant?.priceDelta ?? 0);
      }
      const quantity = item.quantity;
      if (product.stock < quantity) {
        throw new BadRequestException(
          `Stock insuffisant pour "${product.name}" (disponible : ${product.stock})`,
        );
      }
      return {
        productId: product.id,
        variantId: variant?.id ?? null,
        productName: product.name,
        variantLabel: variant ? `${variant.name}: ${variant.value}` : null,
        quantity,
        unitPrice,
      };
    });

    const itemsTotal = lines.reduce(
      (sum, l) => sum.plus(l.unitPrice.times(l.quantity)),
      new Prisma.Decimal(0),
    );
    const deliveryPrice = this.resolveVerifiedDeliveryPrice(
      boutique,
      dto.deliveryName,
      dto.deliveryPrice,
      dto.city,
      itemsTotal,
    );

    // Validation stricte des points fidélité (éligibilité, solde réel, plafond)
    let pointsDiscount = 0;
    if (dto.pointsToUse !== undefined && dto.pointsToUse > 0) {
      if (!userId) {
        throw new BadRequestException('Connectez-vous pour utiliser vos points de fidélité.');
      }
      if (!Number.isInteger(dto.pointsToUse)) {
        throw new BadRequestException('Les points utilisés doivent être un entier.');
      }
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { pointsBalance: true },
      });
      if (!user || user.pointsBalance < dto.pointsToUse) {
        throw new BadRequestException('Solde de points fidélité insuffisant.');
      }
      const maxApplicable = Math.floor(Number(itemsTotal));
      pointsDiscount = Math.min(dto.pointsToUse, maxApplicable);
    }

    const grossTotal = itemsTotal.plus(deliveryPrice);
    const finalTotal = Prisma.Decimal.max(
      grossTotal.minus(pointsDiscount),
      new Prisma.Decimal(0),
    );
    if (finalTotal.lte(0)) {
      throw new BadRequestException('Le montant total après remise doit être supérieur à 0 FCFA.');
    }

    // Transaction atomique : création de commande + décrément conditionnel des points et stocks
    const result = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          boutiqueId,
          userId: userId ?? null,
          reference: this.nextReference(),
          customerName: dto.customerName,
          customerPhone: dto.customerPhone,
          address: dto.address,
          city: dto.city,
          country: dto.country,
          customerEmail: dto.customerEmail,
          status: OrderStatus.PENDING,
          paymentMethod: dto.paymentMethod,
          pointsUsed: pointsDiscount,
          deliveryName: dto.deliveryName,
          deliveryPrice,
          total: finalTotal,
          notes: dto.notes,
          // Session de navigation qui a produit la commande : c'est le lien
          // entre le trafic mesuré et la vente (une session qui convertit).
          sessionId: dto.sessionId ?? null,
          items: { create: lines.map((l) => ({ ...l, unitPrice: l.unitPrice })) },
        },
        include: { items: true },
      });

      await tx.idempotencyKey.create({ data: {
        key: paydunyaOrderSlotKey(created.id), path: PAYDUNYA_SLOT_READY,
        statusCode: 200, responseBody: { orderId: created.id }, expiresAt: PAYMENT_RECORD_EXPIRY,
      } });

      // Décrément atomique conditionnel du solde de points (anti-race condition)
      if (userId && pointsDiscount > 0) {
        const userUpdate = await tx.user.updateMany({
          where: { id: userId, pointsBalance: { gte: pointsDiscount } },
          data: { pointsBalance: { decrement: pointsDiscount } },
        });
        if (userUpdate.count === 0) {
          throw new BadRequestException('Solde de points fidélité insuffisant.');
        }
        await tx.pointTransaction.create({
          data: {
            userId,
            amount: -pointsDiscount,
            reason: 'SPENT_ON_ORDER',
            orderId: created.id,
          },
        });
      }

      // Décrément atomique conditionnel des stocks (anti-overselling)
      const outOfStock: string[] = [];
      for (const line of lines) {
        const productUpdate = await tx.product.updateMany({
          where: { id: line.productId, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        if (productUpdate.count === 0) {
          throw new BadRequestException(
            `Stock insuffisant pour le produit "${line.productName}".`,
          );
        }

        const currentProduct = await tx.product.findUniqueOrThrow({
          where: { id: line.productId },
          select: { id: true, name: true, stock: true },
        });
        if (currentProduct.stock === 0) {
          outOfStock.push(currentProduct.name);
        }

        if (line.variantId) {
          const variantUpdate = await tx.variant.updateMany({
            where: { id: line.variantId, stock: { gte: line.quantity } },
            data: { stock: { decrement: line.quantity } },
          });
          if (variantUpdate.count === 0) {
            throw new BadRequestException(
              `Stock insuffisant pour la variante "${line.variantLabel ?? line.productName}".`,
            );
          }

          const currentVariant = await tx.variant.findUniqueOrThrow({
            where: { id: line.variantId },
            select: { id: true, name: true, value: true, stock: true },
          });
          if (currentVariant.stock === 0) {
            outOfStock.push(
              `${currentProduct.name} — ${currentVariant.name}: ${currentVariant.value}`,
            );
          }
        }
      }

      const guestCheckoutToken = !userId ? randomBytes(24).toString('hex') : undefined;
      if (guestCheckoutToken) {
        const tokenHash = createHash('sha256').update(guestCheckoutToken).digest('hex');
        await tx.idempotencyKey.create({
          data: {
            key: `guest-order-checkout:${created.id}`,
            path: 'orders/guest-checkout',
            statusCode: 201,
            responseBody: { tokenHash },
            expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
          },
        });
      }

      if (created.customerEmail) {
        const formatPrice = (v: number) => `${new Intl.NumberFormat('fr-FR').format(Math.round(v))} FCFA`;
        await this.mailService.enqueueOrderCreated(
          created.customerEmail,
          {
            orderId: created.id,
            orderNumber: created.reference,
            customerName: created.customerName,
            boutiqueName: boutique.name,
            totalFormatted: formatPrice(Number(created.total)),
            statusLabel: 'En attente de paiement',
          },
          tx,
        );
      }

      return { order: created, outOfStock, guestCheckoutToken };
    });

    if (this.legalService && dto.acceptedLegalDocs?.length) {
      await this.legalService
        .recordAcceptances({
          userId,
          orderId: result.order.id,
          boutiqueId,
          context: 'CHECKOUT',
          documents: dto.acceptedLegalDocs,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        })
        .catch((err) => {
          this.logger.warn(`Enregistrement acceptation juridique commande échoué: ${err?.message ?? err}`);
        });
    }

    // Notifications au vendeur (fire-and-forget, jamais bloquant pour la
    // commande) : nouvelle commande + ruptures de stock éventuelles.
    void this.notifySellerNewOrder(result.order, boutiqueId);
    if (result.outOfStock.length > 0) {
      void this.notifySellerLowStock(boutiqueId, result.outOfStock);
    }

    // Trace du traitement : la commande est le premier maillon du parcours
    // (commande → paiement → expédition). Si un vendeur signale un problème,
    // on part de cette trace pour remonter le fil.
    await this.tracking.record({
      kind: 'order.created',
      label: `Commande #${result.order.reference}`,
      actorId: userId ?? null,
      actorRole: userId ? 'CUSTOMER' : 'GUEST',
      boutiqueId,
      targetType: 'order',
      targetId: result.order.id,
      context: {
        reference: result.order.reference,
        amount: Number(result.order.total),
        currency: 'XOF',
        items: result.order.items?.length ?? 0,
        paymentMethod: result.order.paymentMethod,
      },
    });

    const view = {
      ...this.toOrderView(result.order),
      ...(result.guestCheckoutToken ? { guestCheckoutToken: result.guestCheckoutToken } : {}),
    };

    // Sauvegarde idempotence (TTL 1h) : un retry réseau renvoie la même commande.
    if (idempotencyKey) {
      void this.idempotencyService.saveRecord(idempotencyKey, IDEMPOTENCY_PATH, 201, view, 3600);
    }

    return view;
  }

  /**
   * Commandes du CLIENT connecté (Mes commandes) : userId du token.
   * Isolation stricte — aucun paramètre d'URL, le compte ne peut voir que
   * ses propres commandes.
   */
  async findForUser(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      include: {
        items: true,
        boutique: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((o) => ({
      ...this.toOrderView(o),
      boutique: o.boutique,
    }));
  }

  /** Liste des commandes d'une boutique (vendeur) */
  async findAllForAdmin(boutiqueId: string) {
    const orders = await this.prisma.order.findMany({
      where: { boutiqueId },
      include: {
        items: true,
        boutique: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((o) => this.toOrderView(o));
  }

  /** Liste de TOUTES les commandes de toutes les boutiques du vendeur (multi-boutiques) */
  async findAllForOwner(ownerId: string) {
    const ownerBoutiques = await this.prisma.boutique.findMany({
      where: { ownerId },
      select: { id: true },
    });
    const boutiqueIds = ownerBoutiques.map((b) => b.id);

    const orders = await this.prisma.order.findMany({
      where: { boutiqueId: { in: boutiqueIds } },
      include: {
        items: true,
        boutique: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((o) => this.toOrderView(o));
  }

  /** Changement de statut par le vendeur */
  async updateStatus(boutiqueId: string, id: string, dto: UpdateOrderStatusDto) {
    const order = await this.prisma.order.findFirst({
      where: { id, boutiqueId },
      include: { 
        boutique: { select: { name: true, email: true, ownerId: true } },
        items: true
      },
    });
    if (!order) throw new NotFoundException('Commande introuvable');

    if (order.status === dto.status) return this.toOrderView(order);

    if (dto.status === OrderStatus.CANCELLED && (order.paidAt || order.status === OrderStatus.PAID)) {
      throw new BadRequestException('Une commande payée doit être traitée par le parcours de remboursement.');
    }

    // 1. Machine à états irréversible et stricte (ZS-FIN-002)
    // PENDING ne peut jamais passer directement à SHIPPING, DELIVERED ou PAID via updateStatus.
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      PENDING: [OrderStatus.CANCELLED],
      PAID: [OrderStatus.SHIPPING, OrderStatus.DELIVERED],
      WHATSAPP_CONFIRMED: [OrderStatus.SHIPPING, OrderStatus.DELIVERED, OrderStatus.CANCELLED],
      SHIPPING: [OrderStatus.DELIVERED],
      DELIVERED: [], // Aucun retour en arrière possible
      CANCELLED: [], // Aucun retour en arrière possible
    };

    if (!validTransitions[order.status].includes(dto.status)) {
      throw new BadRequestException(
        `Impossible de passer de l'état ${order.status} à ${dto.status}. Transition non autorisée.`
      );
    }

    if (dto.status === OrderStatus.SHIPPING && !dto.deliveryContact) {
      throw new BadRequestException("Le contact du livreur (nom et numéro) est requis pour valider l'expédition.");
    }

    // Le règlement est exclusivement confirmé par le prestataire de paiement.
    if (dto.status === OrderStatus.PAID) {
      throw new BadRequestException('Le paiement doit être confirmé par le prestataire.');
    }

    const updated =
      dto.status === OrderStatus.CANCELLED
        ? await this.cancelPendingOrderTransaction(order, boutiqueId, 'Annulée par le vendeur')
        : await this.prisma.$transaction(async (tx) => {
            const transition = await tx.order.updateMany({
              where: { id, boutiqueId, status: order.status },
              data: {
                status: dto.status,
                ...(dto.deliveryContact ? { deliveryContact: dto.deliveryContact } : {}),
              },
            });
            if (!transition.count) throw new BadRequestException('La commande a changé entre-temps.');
            return tx.order.findUniqueOrThrow({ where: { id }, include: { items: true } });
          });

    // 3. Messages automatiques dans la discussion client
    const sellerActor = { role: 'VENDEUR' as const, id: order.boutique.ownerId };
    
    if (dto.status === OrderStatus.SHIPPING) {
      void this.messagingService.startConversation(sellerActor, boutiqueId, {
        orderId: order.id,
        clientName: order.customerName,
        clientPhone: order.customerPhone,
        firstMessage: `Cher(e) client(e), bonne nouvelle ! Votre commande #${order.reference} est actuellement en route pour la livraison. Voici le contact de votre livreur : ${dto.deliveryContact}. Merci de rester joignable pour la réception.`,
      }).catch(err => this.logger.error(`Erreur msg auto SHIPPING : ${err.message}`));
    }
    else if (dto.status === OrderStatus.DELIVERED) {
      void this.messagingService.startConversation(sellerActor, boutiqueId, {
        orderId: order.id,
        clientName: order.customerName,
        clientPhone: order.customerPhone,
        firstMessage: `Votre colis #${order.reference} a été livré avec succès ! Confirmez-vous l'avoir bien reçu ? N'hésitez pas à laisser une note sur l'article. À très vite !`,
      }).catch(err => this.logger.error(`Erreur msg auto DELIVERED : ${err.message}`));
    }

    // 4. Audit Log (changement de statut / confirmation de paiement)
    try {
      const actionName = 'UPDATE_ORDER_STATUS';
      await this.prisma.adminLog.create({
        data: {
          adminId: order.boutique.ownerId,
          action: actionName,
          targetType: 'ORDER',
          targetId: order.id,
          targetLabel: order.reference,
          details: {
            oldStatus: order.status,
            newStatus: dto.status,
            deliveryContact: dto.deliveryContact || null,
          },
        },
      });
      this.logger.log(`[Audit] Action: ${actionName}, OrderId: ${order.id}, Status: ${order.status} -> ${dto.status}`);
    } catch (err) {
      this.logger.error(`[Audit] Failed to create AdminLog for order ${order.id}: ${(err as Error).message}`);
    }

    return this.toOrderView(updated);
  }

  async remindPayment(boutiqueId: string, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, boutiqueId },
      include: { boutique: { select: { ownerId: true } } },
    });
    if (!order) throw new NotFoundException('Commande introuvable');
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Le rappel de paiement n’est possible que pour les commandes "En attente".');
    }

    const sellerActor = { role: 'VENDEUR' as const, id: order.boutique.ownerId };
    await this.messagingService.startConversation(sellerActor, boutiqueId, {
      orderId: order.id,
      clientName: order.customerName,
      clientPhone: order.customerPhone,
      firstMessage: `Bonjour ! Nous remarquons que votre commande #${order.reference} est toujours en attente de paiement. N'hésitez pas à finaliser votre règlement pour que nous puissions l'expédier rapidement. Nous restons à votre disposition si vous avez besoin d'aide.`,
    });

    return { success: true, message: "Rappel envoyé au client avec succès." };
  }

  /** Les déclarations client ne constituent pas une preuve de paiement. */
  async confirmPayment(
    _boutiqueId: string,
    _id: string,
    _dto: ConfirmPaymentDto,
    _userId?: string,
  ): Promise<never> {
    throw new BadRequestException('Le paiement doit être confirmé par le prestataire.');
  }

  /**
   * Historique des commandes d'un client (par téléphone, tolérant au format).
   * ⚠️ Endpoint public de vitrine : expose des données personnelles (nom,
   * téléphone, adresses) — volontairement borné pour limiter l'énumération :
   * - 20 dernières commandes uniquement
   * - champs financiers sensibles retirés de la réponse publique
   */
  async findForCustomer(phone: string, boutiqueId: string) {
    const orders = await this.prisma.order.findMany({
      where: { ...phoneMatchClause(phone), boutiqueId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return orders.map((o) => {
      const view = this.toOrderView(o) as Record<string, unknown>;
      // Retire les champs sensibles de la réponse publique (vitrine)
      delete view.paymentRef;
      delete view.notes;
      return view;
    });
  }

  /**
   * Annulation d'une commande par le CLIENT (vitrine). Le téléphone est
   * obligatoire et doit correspondre à celui saisi à la commande (sinon 404 :
   * on ne révèle pas l'existence de la commande). L'annulation n'est possible
   * qu'avant expédition (PENDING / PAID) ; le stock des produits
   * et variantes est REMIS dans la même transaction que le changement de
   * statut (miroir exact de la décrémentation à la création).
   */
  async cancelByCustomer(
    boutiqueId: string,
    id: string,
    dto: CancelOrderDto,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id, boutiqueId, ...phoneMatchClause(dto.phone) },
      include: {
        items: true,
        boutique: { select: { name: true, email: true, notifications: true } },
      },
    });
    if (!order) {
      throw new NotFoundException('Commande introuvable');
    }
    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Cette commande est déjà annulée');
    }
    if (order.status === OrderStatus.PAID) {
      throw new BadRequestException('Une commande payée doit être traitée par le parcours de remboursement.');
    }
    if (
      order.status !== OrderStatus.PENDING
    ) {
      throw new BadRequestException(
        'Cette commande ne peut plus être annulée : elle est déjà en cours d’expédition ou livrée',
      );
    }

    const cancelled = await this.cancelPendingOrderTransaction(
      order,
      boutiqueId,
      dto.reason?.trim(),
    );

    await this.tracking.record({
      kind: 'order.cancelled',
      label: `Commande #${cancelled.reference} annulée`,
      actorRole: 'CUSTOMER',
      boutiqueId,
      targetType: 'order',
      targetId: cancelled.id,
      context: {
        reference: cancelled.reference,
        amount: Number(cancelled.total),
        reason: dto.reason?.trim() ?? null,
      },
    });

    // Confirmation par e-mail au client (si adresse fournie à la commande).
    // Fire-and-forget : un échec d'envoi ne remet jamais en cause l'annulation.
    if (cancelled.customerEmail) {
      void this.sendCancellationMail(cancelled, order.boutique);
    }

    // Alerte par e-mail au VENDEUR (si la boutique a renseigné un e-mail).
    // Fire-and-forget : un échec d'envoi ne remet jamais en cause l'annulation.
    if (order.boutique.email) {
      void this.sendSellerCancellationMail(cancelled, order.boutique);
    }

    // Notification au VENDEUR (cloche du dashboard) — même principe : jamais
    // bloquant pour l'annulation. Les préférences (activé/désactivé par type)
    // sont déjà chargées avec la boutique : pas de requête supplémentaire.
    void this.notifySellerCancellation(cancelled, boutiqueId, order.boutique.notifications);

    this.logger.log(`[Audit] Action: CANCEL_ORDER_BY_CUSTOMER, OrderId: ${cancelled.id}, Status: ${order.status} -> ${OrderStatus.CANCELLED}`);

    return this.toOrderView(cancelled);
  }

  /**
   * Annulation atomique partagée d'une commande PENDING (client ou vendeur) :
   * verrouille la commande, vérifie l'absence de facture payable, bascule le statut,
   * invalide le slot de paiement, restitue points fidélité et stocks.
   */
  private async cancelPendingOrderTransaction(
    order: { id: string; userId: string | null; pointsUsed: number; status: OrderStatus },
    boutiqueId: string,
    reason?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      if (order.status === OrderStatus.PENDING) {
        await assertNoPayableInvoice(tx, order.id);
      }
      const transition = await tx.order.updateMany({
        where: {
          id: order.id,
          boutiqueId,
          status: order.status,
        },
        data: {
          status: OrderStatus.CANCELLED,
          ...(reason ? { cancellationReason: reason } : {}),
        },
      });
      if (transition.count === 0) {
        throw new BadRequestException('Cette commande ne peut plus être annulée');
      }
      await tx.idempotencyKey.updateMany({
        where: { key: paydunyaOrderSlotKey(order.id) },
        data: { path: 'paydunya/order/cancelled' },
      });
      const updated = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: { items: true },
      });

      if (order.userId && order.pointsUsed > 0) {
        await tx.user.update({
          where: { id: order.userId },
          data: { pointsBalance: { increment: order.pointsUsed } },
        });
        await tx.pointTransaction.create({
          data: {
            userId: order.userId,
            amount: order.pointsUsed,
            reason: 'REFUND_ON_ORDER_CANCEL',
            orderId: order.id,
          },
        });
      }
      for (const line of updated.items) {
        if (!line.productId) continue;
        await tx.product.update({
          where: { id: line.productId },
          data: { stock: { increment: line.quantity } },
        });
        if (line.variantId) {
          await tx.variant.update({
            where: { id: line.variantId },
            data: { stock: { increment: line.quantity } },
          });
        }
      }
      return updated;
    });
  }

  /** Notification vendeur : nouvelle commande reçue (cloche du dashboard) */
  private async notifySellerNewOrder(
    order: { reference: string; customerName: string; total: Prisma.Decimal },
    boutiqueId: string,
  ) {
    try {
      await this.notificationsService.create(boutiqueId, {
        type: 'new_order',
        title: `Nouvelle commande #${order.reference}`,
        message: `Client : ${order.customerName} — ${new Intl.NumberFormat('fr-FR').format(Number(order.total))} FCFA`,
        orderReference: `#${order.reference}`,
      });
    } catch (err) {
      this.logger.error(
        `[notifications] échec création nouvelle commande ${order.reference} : ${(err as Error).message}`,
      );
    }
  }

  /** Notification vendeur : produit(s) en rupture de stock */
  private async notifySellerLowStock(boutiqueId: string, productNames: string[]) {
    const unique = [...new Set(productNames)];
    try {
      await this.notificationsService.create(boutiqueId, {
        type: 'low_stock',
        title:
          unique.length === 1
            ? 'Rupture de stock'
            : `${unique.length} produits en rupture de stock`,
        message:
          unique.length === 1
            ? `« ${unique[0]} » n'est plus en stock`
            : unique.join(', '),
      });
    } catch (err) {
      this.logger.error(
        `[notifications] échec création rupture de stock : ${(err as Error).message}`,
      );
    }
  }

  /** Crée la notification vendeur « commande annulée » (avec le motif) */
  private async notifySellerCancellation(
    cancelled: {
      reference: string;
      customerName: string;
      cancellationReason: string | null;
    },
    boutiqueId: string,
    prefs: unknown,
  ) {
    try {
      await this.notificationsService.create(boutiqueId, {
        type: 'order_cancelled',
        title: `Commande #${cancelled.reference} annulée par le client`,
        message: cancelled.cancellationReason
          ? `Motif : ${cancelled.cancellationReason}`
          : `Client : ${cancelled.customerName}`,
        orderReference: `#${cancelled.reference}`,
      }, prefs);
    } catch (err) {
      this.logger.error(
        `[notifications] échec création annulation ${cancelled.reference} : ${(err as Error).message}`,
      );
    }
  }

  /** Prépare et déclenche l'e-mail de confirmation d'annulation (Resend) */
  private async sendCancellationMail(
    cancelled: {
      reference: string;
      customerName: string;
      customerEmail: string | null;
      customerPhone: string;
      cancellationReason: string | null;
      total: Prisma.Decimal;
      deliveryPrice: Prisma.Decimal;
      items: {
        productName: string;
        variantLabel: string | null;
        quantity: number;
        unitPrice: Prisma.Decimal;
      }[];
    },
    boutique: { name: string; email: string | null },
  ) {
    // Guard interne : jamais d'e-mail sans adresse.
    // MailService.sendOrderCancellation ne jette JAMAIS (il capture et loggue
    // ses propres échecs) — l'envoi ne peut donc pas remonter dans le flux
    // d'annulation.
    if (!cancelled.customerEmail) return;
    await this.mailService.sendOrderCancellation({
      orderNumber: `#${cancelled.reference}`,
      customerName: cancelled.customerName,
      customerEmail: cancelled.customerEmail,
      boutiqueName: boutique.name,
      boutiqueEmail: boutique.email,
      cancellationReason: cancelled.cancellationReason ?? undefined,
      items: cancelled.items.map((i) => ({
        name: i.productName,
        variantLabel: i.variantLabel ?? undefined,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      })),
      deliveryPrice: Number(cancelled.deliveryPrice),
      total: Number(cancelled.total),
      formatPrice: (value) =>
        `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`,
    });
  }

  /** Prépare et déclenche l'alerte d'annulation au VENDEUR (Resend) */
  private async sendSellerCancellationMail(
    cancelled: {
      reference: string;
      customerName: string;
      customerPhone: string;
      cancellationReason: string | null;
      total: Prisma.Decimal;
      deliveryPrice: Prisma.Decimal;
      items: {
        productName: string;
        variantLabel: string | null;
        quantity: number;
        unitPrice: Prisma.Decimal;
      }[];
    },
    boutique: { name: string; email: string | null },
  ) {
    // Guard interne : jamais d'alerte sans adresse vendeur.
    // MailService.sendSellerCancellationNotice ne jette JAMAIS (il capture et
    // loggue ses propres échecs) — l'envoi ne peut pas remonter dans le flux
    // d'annulation.
    if (!boutique.email) return;
    await this.mailService.sendSellerCancellationNotice({
      orderNumber: `#${cancelled.reference}`,
      boutiqueName: boutique.name,
      sellerEmail: boutique.email,
      customerName: cancelled.customerName,
      customerPhone: cancelled.customerPhone,
      cancellationReason: cancelled.cancellationReason ?? undefined,
      items: cancelled.items.map((i) => ({
        name: i.productName,
        variantLabel: i.variantLabel ?? undefined,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      })),
      deliveryPrice: Number(cancelled.deliveryPrice),
      total: Number(cancelled.total),
      formatPrice: (value) =>
        `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`,
    });
  }

  /** Prépare et déclenche l'e-mail de confirmation au client (Resend) */
  private async sendOrderConfirmationMail(
    confirmed: {
      reference: string;
      customerName: string;
      customerEmail: string | null;
      total: Prisma.Decimal;
      deliveryPrice: Prisma.Decimal;
      items: {
        productName: string;
        variantLabel: string | null;
        quantity: number;
        unitPrice: Prisma.Decimal;
      }[];
    },
    boutique: { name: string; email: string | null },
  ) {
    // Guard interne : jamais d'e-mail sans adresse.
    // MailService.sendOrderConfirmation ne jette JAMAIS (il capture et loggue
    // ses propres échecs) — l'envoi ne peut pas remonter dans le flux de
    // changement de statut.
    if (!confirmed.customerEmail) return;
    await this.mailService.sendOrderConfirmation({
      orderNumber: `#${confirmed.reference}`,
      customerName: confirmed.customerName,
      customerEmail: confirmed.customerEmail,
      boutiqueName: boutique.name,
      boutiqueEmail: boutique.email,
      items: confirmed.items.map((i) => ({
        name: i.productName,
        variantLabel: i.variantLabel ?? undefined,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      })),
      deliveryPrice: Number(confirmed.deliveryPrice),
      total: Number(confirmed.total),
      formatPrice: (value) =>
        `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`,
    });
  }

  /**
   * Prépare et déclenche l'e-mail de vente validée au VENDEUR + l'e-mail de
   * célébration si un palier symbolique (1, 10, 50, 100 ventes) vient d'être franchi.
   */
  private async sendSellerSaleAndMilestoneMail(
    confirmed: {
      reference: string;
      customerName: string;
      customerPhone: string;
      total: Prisma.Decimal;
      netAmount: Prisma.Decimal | null;
      commissionRate: Prisma.Decimal | null;
      deliveryPrice: Prisma.Decimal;
      items: {
        productName: string;
        variantLabel: string | null;
        quantity: number;
        unitPrice: Prisma.Decimal;
      }[];
    },
    boutique: { id: string; name: string; email: string | null },
  ) {
    if (!boutique.email) return;
    const formatPrice = (value: number) =>
      `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`;

    await this.mailService.sendSellerSaleValidated({
      orderNumber: `#${confirmed.reference}`,
      boutiqueName: boutique.name,
      sellerEmail: boutique.email,
      customerName: confirmed.customerName,
      customerPhone: confirmed.customerPhone,
      netAmount: confirmed.netAmount != null ? Number(confirmed.netAmount) : undefined,
      commissionRate:
        confirmed.commissionRate != null ? Number(confirmed.commissionRate) : undefined,
      items: confirmed.items.map((i) => ({
        name: i.productName,
        variantLabel: i.variantLabel ?? undefined,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      })),
      deliveryPrice: Number(confirmed.deliveryPrice),
      total: Number(confirmed.total),
      formatPrice,
    });

    try {
      // 1. Vérification de l'objectif mensuel de chiffre d'affaires (monthlyGoalFcfa)
      const boutiqueData = await this.prisma.boutique.findUnique({
        where: { id: boutique.id },
        select: { monthlyGoalFcfa: true },
      });
      const monthlyGoal = Number(boutiqueData?.monthlyGoalFcfa ?? 0);
      if (monthlyGoal > 0) {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const agg = await this.prisma.order.aggregate({
          where: {
            boutiqueId: boutique.id,
            status: { in: [OrderStatus.PAID, OrderStatus.SHIPPING, OrderStatus.DELIVERED] },
            createdAt: { gte: startOfMonth },
          },
          _sum: { total: true },
        });
        const currentMonthRevenue = Number(agg._sum.total ?? 0);
        const previousMonthRevenue = currentMonthRevenue - Number(confirmed.total);
        if (previousMonthRevenue < monthlyGoal && currentMonthRevenue >= monthlyGoal) {
          await this.mailService.sendMilestoneReached(boutique.email, {
            sellerName: boutique.name,
            boutiqueName: boutique.name,
            milestoneBadge: `${formatPrice(monthlyGoal)} ATTEINTS`,
            milestoneTitle: `Vous avez atteint 100 % de votre objectif mensuel (${formatPrice(monthlyGoal)}) !`,
            customMessage: `Grâce à cette nouvelle vente, votre chiffre d'affaires du mois s'élève désormais à ${formatPrice(currentMonthRevenue)}. Toute l'équipe ZennShop vous félicite pour cette performance remarquable !`,
          });
        }
      }

      // 2. Vérification des paliers symboliques de commandes (1, 10, 50, 100 ventes)
      const validatedCount = await this.prisma.order.count({
        where: {
          boutiqueId: boutique.id,
          status: { in: [OrderStatus.PAID, OrderStatus.SHIPPING, OrderStatus.DELIVERED] },
        },
      });
      const MILESTONES: Record<number, { badge: string; title: string }> = {
        1: {
          badge: '1ÈRE VENTE VALIDÉE',
          title: 'Votre toute première vente sur ZennShop !',
        },
        10: {
          badge: '10 VENTES VALIDÉES',
          title: 'Cap des 10 commandes franchi avec succès',
        },
        50: {
          badge: '50 VENTES VALIDÉES',
          title: 'Cap des 50 commandes : votre boutique accélère !',
        },
        100: {
          badge: '100 VENTES VALIDÉES',
          title: '100 commandes validées sur ZennShop !',
        },
      };
      const milestone = MILESTONES[validatedCount];
      if (milestone) {
        await this.mailService.sendMilestoneReached(boutique.email, {
          sellerName: boutique.name,
          boutiqueName: boutique.name,
          milestoneBadge: milestone.badge,
          milestoneTitle: milestone.title,
        });
      }
    } catch (err) {
      this.logger.error(
        `[mail] erreur vérification palier boutique ${boutique.id} : ${(err as Error).message}`,
      );
    }
  }

  /**
   * Suivi d'une commande par numéro (référence, ex. "#AC-8901") — vitrine.
   * Le téléphone client est OBLIGATOIRE pour protéger les données personnelles (PII)
   * et garantir que seul l'acheteur accède aux détails de sa commande.
   */
  async findByReference(reference: string, boutiqueId: string, phone?: string) {
    if (!phone || !phone.trim()) {
      throw new BadRequestException(
        'Le numéro de téléphone associé à la commande est obligatoire pour consulter son suivi.',
      );
    }
    const normalized = reference
      .trim()
      .replace(/^#/, '')
      .replace(/\s+/g, '')
      .toUpperCase();
    const order = await this.prisma.order.findFirst({
      where: {
        reference: normalized,
        boutiqueId,
        ...phoneMatchClause(phone),
      },
      include: { items: true },
    });
    if (!order) {
      throw new NotFoundException('Commande introuvable');
    }
    return this.toOrderView(order);
  }

  // ===== Helpers =====

  /**
   * Calcule et vérifie les frais de livraison côté serveur à partir de la
   * configuration réelle de la boutique (packs vendeur, seuils de gratuité, zone).
   * Bloque les cas non vérifiables ou les tentatives de minoration client.
   */
  private resolveVerifiedDeliveryPrice(
    boutique: { city: string | null; deliveryPacks: Prisma.JsonValue | null },
    deliveryName: string | undefined,
    clientDeliveryPrice: number | undefined,
    destinationCity: string | undefined,
    itemsTotal: Prisma.Decimal,
  ): Prisma.Decimal {
    const packs = Array.isArray(boutique.deliveryPacks)
      ? (boutique.deliveryPacks as BoutiqueDeliveryPack[]).filter(
          (p) => p && typeof p === 'object' && typeof p.price === 'number' && p.price >= 0,
        )
      : [];

    if (packs.length === 0) {
      throw new BadRequestException(
        'Tarifs de livraison non configurés pour cette boutique : vérification impossible.',
      );
    }

    const requested = deliveryName?.trim().toLowerCase();
    const matchedPack = requested
      ? packs.find(
          (p) =>
            p.name?.trim().toLowerCase() === requested ||
            p.id?.trim().toLowerCase() === requested,
        )
      : packs.find((p) => (p.price ?? 0) > 0) ?? packs[0];

    if (!matchedPack) {
      throw new BadRequestException('Mode de livraison invalide pour cette boutique.');
    }

    const packPrice = matchedPack.price ?? 0;
    const text = `${matchedPack.name ?? ''} ${matchedPack.description ?? ''}`;
    const thresholdMatch = text.match(
      /(?:d[eè]s|a\s+partir\s+de|à\s+partir\s+de|min(?:imum)?)\s*([\d\s.,]+)/i,
    );
    const parsedThreshold = thresholdMatch?.[1] ? Number(thresholdMatch[1].replace(/[^\d]/g, '')) : 0;
    const threshold =
      typeof matchedPack.minOrderAmount === 'number' && matchedPack.minOrderAmount > 0
        ? matchedPack.minOrderAmount
        : parsedThreshold;

    if (packPrice === 0 || matchedPack.pricingMode === 'free_threshold') {
      if (threshold > 0 && itemsTotal.lt(threshold)) {
        throw new BadRequestException('Montant insuffisant pour bénéficier de la livraison gratuite.');
      }
      if (clientDeliveryPrice !== undefined && clientDeliveryPrice !== 0) {
        throw new BadRequestException('Frais de livraison incohérents avec le mode gratuit.');
      }
      return new Prisma.Decimal(0);
    }

    const isDynamic =
      matchedPack.pricingMode === 'dynamic' ||
      (matchedPack.pricingMode !== 'fixed' &&
        ((matchedPack.id ?? '').toLowerCase().includes('standard') ||
          (matchedPack.name ?? '').toLowerCase().includes('standard')));

    if (!isDynamic) {
      if (clientDeliveryPrice !== undefined && clientDeliveryPrice !== packPrice) {
        throw new BadRequestException('Frais de livraison incohérents avec le mode sélectionné.');
      }
      return new Prisma.Decimal(packPrice);
    }

    const orig = (boutique.city || 'Cotonou').trim().toLowerCase();
    const normalizedOrig = orig.includes('côte') || orig.includes('abidjan') ? 'cotonou' : orig;
    const dest = (destinationCity || '').trim().toLowerCase();

    let minZoneFee = 1000;
    let homeZoneFee = 1000;
    if (dest) {
      if (normalizedOrig === dest || dest.includes(normalizedOrig) || normalizedOrig.includes(dest)) {
        minZoneFee = 700;
        homeZoneFee = 1000;
      } else if (NEARBY_BENIN_CITIES.some((c) => dest.includes(c) || c.includes(dest))) {
        minZoneFee = 1000;
        homeZoneFee = 1500;
      } else {
        const interurbanBase = packPrice > 0 ? packPrice : 2500;
        minZoneFee = Math.max(1000, interurbanBase - 500);
        homeZoneFee = interurbanBase;
      }
    }

    if (clientDeliveryPrice !== undefined) {
      if (clientDeliveryPrice < minZoneFee) {
        throw new BadRequestException('Frais de livraison insuffisants pour cette zone.');
      }
      return new Prisma.Decimal(clientDeliveryPrice);
    }
    return new Prisma.Decimal(homeZoneFee);
  }

  /** Vue alignée sur le contrat du dashboard frontend */
  private toOrderView(order: {
    id: string;
    reference: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    city: string | null;
    country: string | null;
    status: OrderStatus;
    paymentMethod: PaymentMethod;
    paymentRef: string | null;
    cancellationReason: string | null;
    deliveryName: string | null;
    deliveryPrice: Prisma.Decimal;
    total: Prisma.Decimal;
    notes: string | null;
    createdAt: Date;
    items: {
      productName: string;
      variantLabel: string | null;
      quantity: number;
      unitPrice: Prisma.Decimal;
    }[];
    boutique?: { id?: string; name: string; slug?: string } | null;
  }) {
    const firstItem = order.items[0];
    return {
      id: order.id,
      orderNumber: `#${order.reference}`,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      city: order.city ?? '',
      country: order.country ?? '',
    status: this.toFrontStatus(order.status),
    paymentMethod: this.toFrontPayment(order.paymentMethod),
    paymentRef: order.paymentRef ?? undefined,
    cancellationReason: order.cancellationReason ?? undefined,
      productName: firstItem?.productName ?? '',
      variantLabel: firstItem?.variantLabel ?? undefined,
      quantity: order.items.reduce((sum, i) => sum + i.quantity, 0),
      totalPriceFcfa: Number(order.total),
      items: order.items.map((i) => ({
        productName: i.productName,
        variantLabel: i.variantLabel ?? undefined,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      })),
      deliveryName: order.deliveryName ?? undefined,
      deliveryPrice: Number(order.deliveryPrice),
      createdAt: order.createdAt.toISOString(),
      boutique: order.boutique ?? undefined,
    };
  }

  private toFrontStatus(status: OrderStatus) {
    const map: Record<OrderStatus, string> = {
      PENDING: 'pending',
      PAID: 'paid',
      WHATSAPP_CONFIRMED: 'paid',
      SHIPPING: 'shipping',
      DELIVERED: 'delivered',
      CANCELLED: 'cancelled',
    };
    return map[status];
  }

  private toFrontPayment(method: PaymentMethod) {
    const map: Record<PaymentMethod, string> = {
      MOBILE_MONEY: 'mobile_money',
      CASH_ON_DELIVERY: 'cash_on_delivery',
      CARD: 'card',
      WHATSAPP_DIRECT: 'whatsapp_direct',
      PAYDUNYA: 'paydunya',
    };
    return map[method];
  }

  /**
   * Référence unique sans état (atomique sous concurrence) :
   * AC-<timestamp base36>-<aléa 4 hex>. Lisible et sans collision.
   */
  private nextReference(): string {
    const time = Date.now().toString(36).toUpperCase();
    const rand = Math.random().toString(16).slice(2, 6).toUpperCase();
    return `AC-${time}-${rand}`;
  }

  /**
   * Modèle économique d'une commande PAYÉE : commission selon le plan vendeur,
   * crédit du solde NET, cashback acheteur (0,5%) et bonus parrain.
   * ⚠️ Exécuté DANS la transaction de la transition vers PAID — jamais en
   * fire-and-forget (anti double-crédit sous concurrence webhook/vendeur).
   */
}
