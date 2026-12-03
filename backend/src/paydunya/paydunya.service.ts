import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { IdempotencyService } from '../common/services/idempotency.service';
import { SellerEligibilityService } from '../common/services/seller-eligibility.service';
import { MailService } from '../mail/mail.service';
import { TrackingService } from '../tracking/tracking.service';
import { CreatePayDunyaTransactionDto } from './dto/create-paydunya-transaction.dto';
import { OrderStatus, PaymentMethod, Prisma, SubscriptionStatus } from '@prisma/client';
import { resolveCommission } from '../finance/commission';
import { paydunyaIntentKey, paydunyaSettlementKey, PAYMENT_RECORD_EXPIRY, paydunyaOrderSlotKey, PAYDUNYA_SLOT_READY, PAYDUNYA_SLOT_CREATING, paydunyaActiveSlotPath } from './payment-intent';

export interface PayDunyaCheckoutResponse {
  success: boolean;
  mode: 'live' | 'sandbox' | 'sandbox_mock';
  transactionId: string;
  reference: string;
  amount: number;
  currency: string;
  checkoutUrl: string;
  token: string;
}

@Injectable()
export class PayDunyaService {
  private readonly logger = new Logger(PayDunyaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly idempotencyService: IdempotencyService,
    private readonly tracking: TrackingService,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly eligibility?: SellerEligibilityService,
  ) {}

  /**
   * ÉTAPE 1, 2, 3 & 4 DU FLUX DE PAIEMENT PAYDUNYA :
   * - Vérification de l'idempotence (1er pilier)
   * - Recalcul Zero-Trust du montant serveur depuis la DB (4e pilier)
   * - Création de la facture Checkout PayDunya (API REST PayDunya ou Sandbox Mock)
   * - Retour du token et de l'URL de paiement au client
   */
  async createCheckoutTransaction(
    dto: CreatePayDunyaTransactionDto,
    idempotencyKey?: string,
    path = '/api/v1/payments/paydunya/create-transaction',
  ): Promise<PayDunyaCheckoutResponse> {
    // La sérialisation repose sur la ligne durable de la commande, et non
    // sur une clé HTTP fournie par le client.
    // 2. Récupération de la commande en DB — PILIER ZERO TRUST CLIENT
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { boutique: true, items: true },
    });

    if (!order) {
      throw new NotFoundException(`Commande introuvable avec l'ID : ${dto.orderId}`);
    }

    if (order.status === OrderStatus.PAID) {
      throw new BadRequestException(`La commande #${order.reference} a déjà été réglée.`);
    }

    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException(`La commande #${order.reference} ne peut pas être payée dans son état actuel.`);
    }

    // Contrôle d'éligibilité vendeur/boutique avant toute création ou reprise de facture PayDunya
    await this.eligibility?.assertCanAcceptOrder(order.boutiqueId);

    const ownerPlans = await this.prisma.boutique.findMany({ where: { ownerId: order.boutique.ownerId }, select: { plan: true, subscription: { select: { status: true, currentPeriodEnd: true, plan: { select: { slug: true } } } } } });
    resolveCommission(ownerPlans);

    // PILIER ZERO TRUST : Le montant est extrait exclusivement du total recalculé serveur en DB
    const serverCalculatedAmount = Number(order.total);
    const currency = 'XOF'; // FCFA par défaut pour PayDunya dans l'espace UEMOA

    const cleanKey = (v?: string) => (v ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
    const masterKey = cleanKey(this.configService.get<string>('PAYDUNYA_MASTER_KEY'));
    const publicKey = cleanKey(this.configService.get<string>('PAYDUNYA_PUBLIC_KEY'));
    const privateKey = cleanKey(this.configService.get<string>('PAYDUNYA_PRIVATE_KEY'));
    const tokenKey = cleanKey(this.configService.get<string>('PAYDUNYA_TOKEN'));
    const environment = cleanKey(this.configService.get<string>('PAYDUNYA_ENVIRONMENT') ?? 'sandbox');

    if (this.configService.get<string>('NODE_ENV') === 'production' && !['live', 'production'].includes(environment.toLowerCase())) {
      throw new BadRequestException('Le paiement de production exige PayDunya en mode réel.');
    }

    const defaultCallbackUrl =
      this.configService.get<string>('PAYDUNYA_CALLBACK_URL') ??
      'http://localhost:3001/checkout/success';
    const cancelUrl =
      this.configService.get<string>('PAYDUNYA_CANCEL_URL') ??
      'http://localhost:3001/checkout/cancel';
    const ipnUrl = this.configService.get<string>('PAYDUNYA_IPN_URL');

    let returnUrl = defaultCallbackUrl;
    if (dto.callbackUrl) {
      try {
        const parsed = new URL(dto.callbackUrl);
        const rawOrigins = this.configService.get<string>('CORS_ORIGINS') ?? 'http://localhost:3001';
        const allowedOrigins = rawOrigins
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean);

        const isAllowed =
          allowedOrigins.some((origin) => {
            try {
              return new URL(origin).origin === parsed.origin;
            } catch {
              return false;
            }
          }) || parsed.origin === new URL(defaultCallbackUrl).origin;

        if (isAllowed) {
          returnUrl = dto.callbackUrl;
        } else {
          this.logger.warn(
            `[PayDunya] Callback URL non autorisée (${dto.callbackUrl}). Utilisation de l'URL par défaut.`,
          );
        }
      } catch {
        this.logger.warn(
          `[PayDunya] Callback URL invalide (${dto.callbackUrl}). Utilisation de l'URL par défaut.`,
        );
      }
    }

    let result: PayDunyaCheckoutResponse;

    const isConfigured =
      masterKey &&
      !masterKey.includes('YOUR_') &&
      masterKey.trim() !== '' &&
      privateKey &&
      !privateKey.includes('YOUR_') &&
      privateKey.trim() !== '' &&
      publicKey &&
      !publicKey.includes('YOUR_') &&
      publicKey.trim() !== '' &&
      tokenKey &&
      !tokenKey.includes('YOUR_') &&
      tokenKey.trim() !== '';

    if (!isConfigured) {
      throw new BadRequestException('PayDunya doit être configuré pour créer une facture.');
    }

    const slotKey = paydunyaOrderSlotKey(order.id);
    const slot = await this.prisma.idempotencyKey.findUnique({ where: { key: slotKey } });
    if (!slot) {
      throw new BadRequestException('Ancienne commande : rapprochement manuel de ses factures requis.');
    }
    let expectedPath = PAYDUNYA_SLOT_READY;
    if (slot.path.startsWith('paydunya/order/active/')) {
      const previous = slot.responseBody as unknown as PayDunyaCheckoutResponse;
      if (!previous?.token || slot.path !== paydunyaActiveSlotPath(previous.token) || previous.reference !== order.reference || previous.amount !== serverCalculatedAmount || previous.currency !== 'XOF') {
        throw new BadRequestException('Facture locale ambiguë : rapprochement manuel requis.');
      }
      const check = await this.confirmTransactionByToken(previous.token);
      if (check.paydunyaStatus === 'pending') return previous;
      if (check.paydunyaStatus !== 'cancelled' && check.paydunyaStatus !== 'canceled') {
        throw new BadRequestException('Facture non remplaçable : vérification manuelle requise.');
      }
      expectedPath = slot.path;
    } else if (slot.path !== PAYDUNYA_SLOT_READY) {
      throw new BadRequestException('Création précédente incertaine : rapprochement manuel requis.');
    }
    const claimed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${order.id} FOR UPDATE`;
      const current = await tx.order.findUnique({ where: { id: order.id }, select: { status: true } });
      if (current?.status !== OrderStatus.PENDING) throw new BadRequestException('Commande non payable.');
      return tx.idempotencyKey.updateMany({ where: { key: slotKey, path: expectedPath }, data: { path: PAYDUNYA_SLOT_CREATING } });
    });
    if (!claimed.count) throw new BadRequestException('Création de facture déjà en cours. Réessayez.');

    {
      // Mode Réel (Appel direct à l'API HTTP PayDunya Checkout Invoice)
      try {
        const isLive = environment === 'live' || environment === 'production';
        const baseUrl = isLive
          ? 'https://app.paydunya.com/api/v1'
          : 'https://app.paydunya.com/sandbox-api/v1';

        const invoiceItems: Record<string, any> = {};
        order.items.forEach((item, index) => {
          const unitPrice = Number(item.unitPrice);
          const totalPrice = unitPrice * item.quantity;
          invoiceItems[`item_${index}`] = {
            name: item.productName,
            quantity: item.quantity,
            unit_price: String(unitPrice),
            total_price: String(totalPrice),
            description: item.variantLabel ?? '',
          };
        });

        const deliveryFee = Number(order.deliveryPrice || 0);
        if (deliveryFee > 0) {
          invoiceItems['item_delivery'] = {
            name: `Livraison (${order.deliveryName})`,
            quantity: 1,
            unit_price: String(deliveryFee),
            total_price: String(deliveryFee),
            description: 'Frais de livraison',
          };
        }

        const payload = {
          invoice: {
            items: invoiceItems,
            total_amount: serverCalculatedAmount,
            description: `Paiement Commande ${order.reference} - ${order.boutique.name}`,
            customer: {
              name: dto.customerName ?? order.customerName,
              phone: dto.customerPhone ?? order.customerPhone,
              email:
                dto.customerEmail ??
                order.customerEmail ??
                `${(dto.customerPhone ?? order.customerPhone ?? 'client').replace(/[^\d]/g, '') || 'client'}@client.zennshop.com`,
            },
          },
          store: {
            name: order.boutique.name,
            tagline: 'Propulsé par ZennShop',
          },
          custom_data: {
            orderId: order.id,
            orderReference: order.reference,
            boutiqueId: order.boutiqueId,
            customerName: dto.customerName ?? order.customerName,
            customerPhone: dto.customerPhone ?? order.customerPhone,
          },
          actions: {
            cancel_url: cancelUrl,
            return_url: returnUrl,
            ...(ipnUrl && ipnUrl.startsWith('http') && !ipnUrl.includes('YOUR_')
              ? { callback_url: ipnUrl }
              : {}),
          },
        };

        const response = await fetch(`${baseUrl}/checkout-invoice/create`, {
          method: 'POST',
          headers: {
            'PAYDUNYA-MASTER-KEY': masterKey,
            'PAYDUNYA-PRIVATE-KEY': privateKey,
            'PAYDUNYA-PUBLIC-KEY': publicKey,
            'PAYDUNYA-TOKEN': tokenKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const errText = await response.text();
          this.logger.error(`Erreur HTTP API PayDunya (${response.status}): ${errText}`);
          throw new BadRequestException(
            `Erreur lors de la création de la facture PayDunya : ${errText}`,
          );
        }

        const data = await response.json();

        if (data.response_code !== '00') {
          this.logger.error(
            `Rejet API PayDunya (${data.response_code}): ${data.response_text ?? data.description}`,
          );
          throw new BadRequestException(
            `PayDunya a refusé la création de la facture (${data.response_code}): ${data.response_text ?? data.description}`,
          );
        }

        if (typeof data.token !== 'string' || !data.token.trim()) {
          throw new BadRequestException('Token de facture PayDunya absent.');
        }
        const token = data.token;
        const checkoutUrl =
          data.response_text ??
          `https://paydunya.com/${isLive ? 'checkout' : 'sandbox-checkout'}/invoice/${token}`;

        result = {
          success: true,
          mode: isLive ? 'live' : 'sandbox',
          transactionId: token,
          reference: order.reference,
          amount: serverCalculatedAmount,
          currency,
          checkoutUrl,
          token,
        };
      } catch (error: any) {
        if (error instanceof BadRequestException) {
          throw error;
        }
        this.logger.error(`Échec de la communication avec PayDunya API: ${error.message}`);
        throw new InternalServerErrorException(
          `Impossible d'initialiser le paiement PayDunya : ${error.message}`,
        );
      }
    }

    // La réservation reste bloquée si l'appel fournisseur ou cette écriture
    // échoue : une facture distante a pu être créée malgré une réponse perdue.
    await this.prisma.$transaction(async (tx) => {
      await tx.idempotencyKey.create({ data: {
        key: paydunyaIntentKey(result.token), path: 'paydunya/invoice', statusCode: 201,
        responseBody: { type: 'ORDER', orderId: order.id, orderReference: order.reference,
          boutiqueId: order.boutiqueId, amount: serverCalculatedAmount, currency: 'XOF' },
        expiresAt: PAYMENT_RECORD_EXPIRY,
      } });
      const saved = await tx.idempotencyKey.updateMany({ where: { key: slotKey, path: PAYDUNYA_SLOT_CREATING },
        data: { path: paydunyaActiveSlotPath(result.token), responseBody: result as unknown as Prisma.InputJsonValue } });
      if (!saved.count) throw new BadRequestException('Réservation de facture perdue : contrôle manuel requis.');
    });

    return result;
  }

  /**
   * ÉTAPE 6 DU FLUX DE PAIEMENT : WEBHOOK IPN PAYDUNYA
   * - Vérification cryptographique de la signature (SHA-512 de la Master Key ou HMAC) — FAIL-CLOSED
   * - Vérification de l'idempotence pour prévenir le double traitement
   * - Mise à jour du statut de la commande en PAID + Crédit boutique + Séquestre + Notifications
   */
  async handleWebhook(rawBody: string | Buffer, signatureHeader?: string, bodyPayload?: any) {
    const masterKey =
      this.configService.get<string>('PAYDUNYA_MASTER_KEY') ||
      this.configService.get<string>('PAYDUNYA_WEBHOOK_SECRET');

    // 1. Vérification stricte du secret PayDunya — FAIL-CLOSED :
    //    sans Master Key configurée (valeur absente, vide ou placeholder), le
    //    webhook est REJETÉ.
    if (!masterKey || masterKey.trim() === '' || masterKey.includes('YOUR_')) {
      this.logger.error(
        '[PayDunya Webhook] PAYDUNYA_MASTER_KEY non configurée — webhook IPN rejeté (fail-closed). ' +
          'Configurez la Clé Principale depuis le dashboard PayDunya pour activer les notifications IPN.',
      );
      throw new BadRequestException(
        'Configuration de sécurité Webhook PayDunya manquante — événement rejeté.',
      );
    }

    const parsedBody =
      typeof bodyPayload === 'object' && bodyPayload !== null
        ? bodyPayload
        : (() => {
            try {
              return JSON.parse(rawBody.toString());
            } catch {
              return {};
            }
          })();

    // PayDunya IPN envoie `data` (avec `data.hash` = SHA-512 de la Master Key) ou un en-tête `x-paydunya-signature`
    const ipnData = parsedBody.data ?? parsedBody;
    const providedHashOrSignature =
      signatureHeader ?? ipnData?.hash ?? parsedBody?.hash;

    if (!providedHashOrSignature) {
      this.logger.error(
        '[PayDunya Webhook] Signature/Hash manquant (data.hash ou x-paydunya-signature).',
      );
      throw new BadRequestException(
        'Signature ou hash PayDunya manquant (data.hash ou x-paydunya-signature).',
      );
    }

    const isVerified = this.verifyWebhookSignature(
      rawBody,
      String(providedHashOrSignature),
      masterKey,
    );
    if (!isVerified) {
      this.logger.error('[PayDunya Webhook] Signature / Hash SHA-512 invalide rejeté !');
      throw new BadRequestException('Signature du Webhook PayDunya invalide.');
    }

    const status =
      ipnData?.status ??
      parsedBody?.status ??
      parsedBody?.event ??
      parsedBody?.name;
    const invoice = ipnData?.invoice ?? parsedBody?.entity ?? parsedBody?.transaction ?? {};
    const customData =
      ipnData?.custom_data ??
      invoice?.custom_data ??
      invoice?.custom_metadata ??
      parsedBody?.custom_data ??
      {};

    this.logger.log(`[PayDunya Webhook] Notification IPN reçue — statut : ${status}`);

    // Identifiant d'événement unique strict pour l'idempotence du webhook (anti-rejeu)
    const eventId =
      invoice?.token ??
      ipnData?.token ??
      parsedBody?.id ??
      invoice?.id ??
      ipnData?.receipt_identifier;
    if (!eventId) {
      this.logger.warn('[PayDunya Webhook] Événement rejeté : aucun token/identifiant unique fourni.');
      throw new BadRequestException("Identifiant d'événement / token PayDunya requis");
    }
    const idempotencyKey = `paydunya_webhook_${eventId}`;

    const cached = await this.idempotencyService.getRecord(
      idempotencyKey,
      '/api/v1/payments/paydunya/webhook',
    );
    if (cached) {
      this.logger.log(
        `[PayDunya Webhook] Événement ${eventId} déjà traité. Re-renvoi de la réponse 200.`,
      );
      return cached.responseBody;
    }

    let responseResult = { received: true, status: 'ignored' };

    // Traitement de l'événement de validation de paiement PayDunya (`completed`)
    const isCompleted =
      status === 'completed' ||
      status === 'invoice.completed' ||
      status === 'transaction.approved' ||
      status === 'transaction.paid' ||
      status === 'approved';

    if (isCompleted) {
      // Le hash IPN peut être statique : ne jamais régler à partir du corps
      // reçu. Vérifier la facture auprès de PayDunya avant toute écriture.
      const invoiceToken = invoice?.token ?? ipnData?.token;
      if (!invoiceToken || typeof invoiceToken !== 'string') {
        throw new BadRequestException('Token de facture PayDunya requis.');
      }
      const confirmed = await this.confirmTransactionByToken(invoiceToken);
      if (!confirmed.success || confirmed.settlementStatus === 'not_settled') {
        throw new BadRequestException('Facture PayDunya non réglée ou non associée.');
      }
      responseResult = { received: true, status: confirmed.settlementStatus };
    }

    // Un événement non final ne doit jamais masquer un événement final ultérieur.
    if (isCompleted) await this.idempotencyService.saveRecord(
      idempotencyKey,
      '/api/v1/payments/paydunya/webhook',
      200,
      responseResult,
    );
    return responseResult;
  }

  /**
   * Confirmation directe d'une facture PayDunya via son token (`GET /checkout-invoice/confirm/:token`).
   * Idéal au retour du client sur `return_url` (notamment en `localhost` sans tunnel IPN)
   * ou en double vérification serveur-à-serveur.
   */
  async confirmTransactionByToken(token: string, _fallbackOrderId?: string) {
    const cleanToken = token?.trim();
    if (!cleanToken) {
      throw new BadRequestException('Token de facture PayDunya requis.');
    }

    const cleanKey = (v?: string) => (v ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
    const masterKey = cleanKey(this.configService.get<string>('PAYDUNYA_MASTER_KEY'));
    const publicKey = cleanKey(this.configService.get<string>('PAYDUNYA_PUBLIC_KEY'));
    const privateKey = cleanKey(this.configService.get<string>('PAYDUNYA_PRIVATE_KEY'));
    const tokenKey = cleanKey(this.configService.get<string>('PAYDUNYA_TOKEN'));
    const environment = cleanKey(this.configService.get<string>('PAYDUNYA_ENVIRONMENT') ?? 'sandbox');

    if (this.configService.get<string>('NODE_ENV') === 'production' && !['live', 'production'].includes(environment.toLowerCase())) {
      throw new BadRequestException('Le paiement de production exige PayDunya en mode réel.');
    }

    const isConfigured =
      masterKey &&
      !masterKey.includes('YOUR_') &&
      masterKey.trim() !== '' &&
      privateKey &&
      !privateKey.includes('YOUR_') &&
      privateKey.trim() !== '' &&
      publicKey &&
      !publicKey.includes('YOUR_') &&
      publicKey.trim() !== '' &&
      tokenKey &&
      !tokenKey.includes('YOUR_') &&
      tokenKey.trim() !== '';

    if (!isConfigured) {
      throw new BadRequestException(
        'Les 4 clés API PayDunya (Master, Public, Private, Token) doivent être configurées pour vérifier une facture auprès de PayDunya.',
      );
    }

    const isLive = environment === 'live' || environment === 'production';
    const baseUrl = isLive
      ? 'https://app.paydunya.com/api/v1'
      : 'https://app.paydunya.com/sandbox-api/v1';

    let data: any;
    try {
      const response = await fetch(
        `${baseUrl}/checkout-invoice/confirm/${encodeURIComponent(cleanToken)}`,
        {
          method: 'GET',
          headers: {
            'PAYDUNYA-MASTER-KEY': masterKey,
            'PAYDUNYA-PRIVATE-KEY': privateKey,
            'PAYDUNYA-PUBLIC-KEY': publicKey,
            'PAYDUNYA-TOKEN': tokenKey,
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        const errText = await response.text();
        this.logger.error(`Erreur HTTP PayDunya Confirm (${response.status}): ${errText}`);
        throw new BadRequestException(
          `Impossible de vérifier la facture PayDunya : ${errText}`,
        );
      }

      data = await response.json();
    } catch (error: any) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error(`Échec de vérification PayDunya Confirm: ${error.message}`);
      throw new InternalServerErrorException(
        `Erreur de communication avec PayDunya lors de la confirmation : ${error.message}`,
      );
    }

    if (data.response_code !== '00') {
      throw new BadRequestException(
        `Facture PayDunya introuvable ou invalide (${data.response_code}): ${data.response_text ?? ''}`,
      );
    }

    const invoiceStatus = String(data.status ?? 'pending').toLowerCase();
    const customData = data.custom_data ?? data.invoice?.custom_data ?? {};
    const orderId = customData.orderId;
    const orderRef = customData.orderReference;

    let settlementResult: string | null = null;
    if (invoiceStatus === 'completed') {
      const record = await this.prisma.idempotencyKey.findUnique({ where: { key: paydunyaIntentKey(cleanToken) } });
      const intent = record?.responseBody as any;
      if (record?.path !== 'paydunya/invoice' || !intent) {
        throw new BadRequestException('Facture non associée à une opération ZennShop.');
      }
      const currency = data.invoice?.currency ?? data.currency;
      const amount = data.invoice?.total_amount;
      let amountMatches = false;
      try {
        amountMatches = amount !== undefined && amount !== null && new Prisma.Decimal(amount).isFinite()
          && new Prisma.Decimal(amount).equals(new Prisma.Decimal(intent.amount));
      } catch { /* format de montant invalide */ }
      if (currency !== 'XOF' || !amountMatches || intent.currency !== 'XOF') {
        throw new BadRequestException('Montant ou devise de facture absents ou incohérents.');
      }
      if (intent.type === 'SUBSCRIPTION') {
        if (customData.type !== 'SUBSCRIPTION' || customData.userId !== intent.userId || customData.planSlug !== intent.planSlug || customData.boutiqueId !== intent.boutiqueId) {
          throw new BadRequestException('Métadonnées de la facture incohérentes.');
        }
        await this.settleSubscriptionViaPayDunya(intent.userId, intent.planSlug, cleanToken, intent.amount, intent.boutiqueId);
        settlementResult = 'subscription_activated';
      } else if (intent.type === 'ORDER') {
        if (orderId !== intent.orderId || orderRef !== intent.orderReference || customData.boutiqueId !== intent.boutiqueId) {
          throw new BadRequestException('Métadonnées de la facture incohérentes.');
        }
        const slot = await this.prisma.idempotencyKey.findUnique({ where: { key: paydunyaOrderSlotKey(intent.orderId) } });
        if (slot?.path !== paydunyaActiveSlotPath(cleanToken)) {
          throw new BadRequestException('Facture ancienne ou ambiguë : rapprochement manuel requis.');
        }
        const order = await this.prisma.order.findUnique({ where: { id: intent.orderId }, select: { total: true, reference: true, boutiqueId: true } });
        if (!order || order.reference !== intent.orderReference || order.boutiqueId !== intent.boutiqueId || !order.total.equals(new Prisma.Decimal(intent.amount))) {
          throw new BadRequestException('Commande et facture incohérentes.');
        }
        settlementResult = await this.settlePaidOrderViaPayDunya(orderId, orderRef, cleanToken);
        if (!settlementResult) throw new BadRequestException('Commande non payable dans son état actuel.');
      } else {
        throw new BadRequestException('Type de facture invalide.');
      }
    }

    return {
      success: invoiceStatus === 'completed',
      token: cleanToken,
      paydunyaStatus: invoiceStatus,
      orderId: orderId ?? null,
      orderReference: orderRef ?? null,
      settlementStatus: settlementResult ?? 'not_settled',
      receiptUrl: data.receipt_url ?? null,
    };
  }

  /**
   * Simulation et validation instantanée d'un paiement en environnement Sandbox (Mode Test).
   * Strictement restreint aux environnements hors production (sandbox / dev).
   */
  async simulateSandboxPayment(_dto: { orderId?: string; token?: string }): Promise<never> {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('La simulation de paiement est strictement interdite en production.');
    }
    throw new BadRequestException(
      'La confirmation simulée est désactivée. Utilisez une facture vérifiée par PayDunya.',
    );
  }

  /**
   * Active atomiquement l'abonnement commerçant après validation d'une facture PayDunya Checkout.
   */
  private async settleSubscriptionViaPayDunya(userId: string, planSlug: string, token: string, amount: number, boutiqueId: string) {
    const normalizedSlug = planSlug.toLowerCase();
    const PLAN_PRICES: Record<string, { name: string; price: number; sortOrder: number }> = {
      starter: { name: 'Starter', price: 0, sortOrder: 1 },
      pro: { name: 'Pro', price: 15000, sortOrder: 2 },
      business: { name: 'Business', price: 12500, sortOrder: 3 },
      enterprise: { name: 'Enterprise', price: 45000, sortOrder: 4 },
    };
    const meta = PLAN_PRICES[normalizedSlug];
    if (!meta || meta.price <= 0 || meta.price !== amount) throw new BadRequestException('Prix de formule incohérent.');

    const planRecord = await this.prisma.plan.upsert({
      where: { slug: normalizedSlug },
      update: { isActive: true },
      create: {
        slug: normalizedSlug,
        name: meta.name,
        price: meta.price,
        isActive: true,
        sortOrder: meta.sortOrder,
      },
    });

    const boutiques = await this.prisma.boutique.findMany({
      where: { ownerId: userId },
      select: { id: true },
    });
    if (!boutiques.some(b => b.id === boutiqueId)) throw new BadRequestException('Boutique et facture d’abonnement incohérentes.');

    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    try {
    await this.prisma.$transaction(async (tx) => {
      await tx.idempotencyKey.create({ data: { key: paydunyaSettlementKey(token), path: 'paydunya/subscription-settlement', statusCode: 200,
        responseBody: { userId, planSlug: normalizedSlug, amount, currency: 'XOF' }, expiresAt: PAYMENT_RECORD_EXPIRY } });
      await tx.financialEntry.create({ data: { reference: `subscription:${paydunyaSettlementKey(token)}`,
        boutiqueId, operationType: 'SUBSCRIPTION', operationId: paydunyaSettlementKey(token),
        movementType: 'SUBSCRIPTION_PAYMENT', status: 'POSTED', currency: 'XOF', amount, balanceDelta: 0 } });
      await tx.boutique.updateMany({
        where: { ownerId: userId },
        data: { plan: normalizedSlug },
      });

      for (const b of boutiques) {
        await tx.subscription.upsert({
          where: { boutiqueId: b.id },
          update: {
            planId: planRecord.id,
            status: SubscriptionStatus.ACTIVE,
            price: meta.price,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            cancelledAt: null,
          },
          create: {
            boutiqueId: b.id,
            planId: planRecord.id,
            status: SubscriptionStatus.ACTIVE,
            price: meta.price,
            startsAt: now,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        });
      }

      if (this.mailService) {
        const owner = await tx.user.findUnique({
          where: { id: userId },
          select: { email: true, name: true },
        });
        if (owner?.email) {
          await this.mailService.enqueueSubscriptionStatus(
            owner.email,
            {
              subscriptionId: `${userId}:${paydunyaSettlementKey(token)}`,
              sellerName: owner.name || 'Vendeur',
              planName: meta.name,
              status: 'ACTIVATED',
              expiresAtFormatted: periodEnd.toLocaleDateString('fr-FR'),
            },
            tx,
          );
        }
      }
    });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const done = await this.prisma.idempotencyKey.findUnique({ where: { key: paydunyaSettlementKey(token) } });
        if (done?.path === 'paydunya/subscription-settlement') return;
      }
      throw error;
    }
  }

  /**
   * Transaction atomique partagée entre le Webhook IPN et la confirmation directe par Token :
   * passe la commande en PAID, calcule la commission selon le plan vendeur, crédite le solde net,
   * verrouille l'allocation de séquestre (SettlementAllocation) et attribue le cashback/parrainage.
   */
  private async settlePaidOrderViaPayDunya(
    orderId?: string,
    orderRef?: string,
    transactionId = 'PAYDUNYA_TX',
  ): Promise<'order_paid_success' | 'order_already_paid' | null> {
    const order = await this.prisma.order.findFirst({
      where: orderId ? { id: orderId } : { reference: orderRef },
      include: { boutique: true },
    });

    if (!order) {
      return null;
    }

    if (order.status === OrderStatus.PAID) {
      if (order.paymentRef !== `PAYDUNYA-${transactionId}`) throw new BadRequestException('Commande réglée par une autre facture.');
      this.logger.log(
        `[PayDunya] La commande #${order.reference} était déjà marquée comme PAYÉE.`,
      );
      return 'order_already_paid';
    }

    if (order.status !== OrderStatus.PENDING) {
      return null;
    }

    const settled = await this.prisma.$transaction(async (tx) => {
      // Verrouillage optimiste sur le statut !== PAID pour éviter tout double crédit en concurrence IPN + Return URL
      const updatedCount = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.PENDING },
        data: {
          status: OrderStatus.PAID,
          paymentMethod: PaymentMethod.PAYDUNYA,
          paymentRef: `PAYDUNYA-${transactionId}`,
          paidAt: new Date(),
        },
      });

      if (updatedCount.count === 0) {
        const current = await tx.order.findUnique({ where: { id: order.id }, select: { status: true, paymentRef: true } });
        if (current?.status === OrderStatus.PAID && current.paymentRef === `PAYDUNYA-${transactionId}`) return 'order_already_paid' as const;
        throw new BadRequestException('Commande non payable ou réglée par une autre facture.');
      }
      // La réservation peut avoir changé depuis la vérification fournisseur.
      // La commande est maintenant verrouillée jusqu'à la fin de la transaction.
      const activeSlot = await tx.idempotencyKey.findUnique({ where: { key: paydunyaOrderSlotKey(order.id) } });
      if (activeSlot?.path !== paydunyaActiveSlotPath(transactionId)) {
        throw new BadRequestException('Confirmation tardive : rapprochement manuel requis.');
      }
      await tx.idempotencyKey.create({ data: { key: paydunyaSettlementKey(transactionId), path: 'paydunya/order-settlement', statusCode: 200,
        responseBody: { orderId: order.id, amount: Number(order.total), currency: 'XOF' }, expiresAt: PAYMENT_RECORD_EXPIRY } });

      // === CALCUL DU MODELE ECONOMIQUE & COMMISSIONS ===
      // Les frais de livraison financent les missions, pas le vendeur.
      const grossTotal = Prisma.Decimal.max(new Prisma.Decimal(0), order.total.plus(order.pointsUsed || 0).minus(order.deliveryPrice || 0));
      const userBoutiques = await tx.boutique.findMany({
        where: { ownerId: order.boutique.ownerId },
        select: { plan: true, subscription: { select: { status: true, currentPeriodEnd: true, plan: { select: { slug: true } } } } },
      });
      const { plan: userPlan, rate: commissionRate } = resolveCommission(userBoutiques);

      const commissionAmount = grossTotal.times(commissionRate).div(100).toDecimalPlaces(2);
      const netAmount = grossTotal.minus(commissionAmount);

      const postPayEligibility = this.eligibility
        ? await this.eligibility.getBoutiqueEligibility(order.boutiqueId)
        : null;
      const sellerIneligibleAfterInit = Boolean(
        postPayEligibility && !postPayEligibility.canAcceptOrders,
      );
      const reviewNote = sellerIneligibleAfterInit
        ? `[POST_PAYMENT_ELIGIBILITY_REVIEW] Paiement confirmé après perte d'éligibilité vendeur : ${postPayEligibility?.reason ?? 'KYC/Boutique inéligible'}. Fonds maintenus sous séquestre pour contrôle ou remboursement.`
        : null;
      if (sellerIneligibleAfterInit) {
        this.logger.warn(
          `[PayDunya] ${reviewNote} (commande #${order.reference}, boutique ${order.boutiqueId})`,
        );
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          commissionRate,
          commissionAmount,
          netAmount,
          planAtPurchase: userPlan,
          ...(reviewNote
            ? {
                notes: order.notes ? `${order.notes}\n${reviewNote}` : reviewNote,
              }
            : {}),
        },
      });

      // Crédit du solde NET de la boutique
      await tx.boutique.update({
        where: { id: order.boutiqueId },
        data: {
          balance: { increment: netAmount },
        },
      });

      // Le journal et le solde sont écrits dans la même transaction.
      await tx.financialEntry.createMany({ data: [
        { reference: `order:${order.id}:seller-credit`, boutiqueId: order.boutiqueId,
          operationType: 'ORDER', operationId: order.id, movementType: 'SELLER_CREDIT', status: 'POSTED',
          currency: 'XOF', amount: netAmount, balanceDelta: netAmount },
        { reference: `order:${order.id}:commission`, boutiqueId: order.boutiqueId,
          operationType: 'ORDER', operationId: order.id, movementType: 'PLATFORM_COMMISSION', status: 'POSTED',
          currency: 'XOF', amount: commissionAmount, balanceDelta: 0 },
      ] });

      // Synchronisation atomique de l'allocation de séquestre (SettlementAllocation)
      const existingSellerAlloc = await tx.settlementAllocation.findFirst({
        where: {
          orderId: order.id,
          beneficiaryType: 'SELLER_BOUTIQUE',
        },
      });
      if (existingSellerAlloc) {
        await tx.settlementAllocation.update({
          where: { id: existingSellerAlloc.id },
          data: {
            grossAmountFcfa: grossTotal,
            commissionRate,
            commissionAmountFcfa: commissionAmount,
            netAmountFcfa: netAmount,
            status:
              existingSellerAlloc.status === 'PENDING_PAYMENT'
                ? 'AWAITING_DELIVERY_VERIFICATION'
                : existingSellerAlloc.status,
          },
        });
      } else {
        const existingShipment = await tx.shipment.findFirst({
          where: { orderId: order.id },
          select: { id: true },
        });
        await tx.settlementAllocation.create({
          data: {
            orderId: order.id,
            shipmentId: existingShipment?.id ?? null,
            beneficiaryType: 'SELLER_BOUTIQUE',
            beneficiaryId: order.boutiqueId,
            grossAmountFcfa: grossTotal,
            commissionRate,
            commissionAmountFcfa: commissionAmount,
            netAmountFcfa: netAmount,
            status: 'AWAITING_DELIVERY_VERIFICATION',
          },
        });
      }

      await tx.shipment.updateMany({
        where: { orderId: order.id, status: 'AWAITING_PREPARATION' },
        data: { status: 'READY_FOR_DISPATCH' },
      });

      // === CASHBACK ET PARRAINAGE (0.5%) ===
      const pointsEarned = grossTotal.times('0.005').floor().toNumber();
      if (order.userId && pointsEarned > 0) {
        const buyer = await tx.user.findUnique({ where: { id: order.userId } });
        if (buyer) {
          await tx.user.update({
            where: { id: buyer.id },
            data: { pointsBalance: { increment: pointsEarned } },
          });
          await tx.pointTransaction.create({
            data: {
              userId: buyer.id,
              amount: pointsEarned,
              reason: 'CASHBACK_PURCHASE',
              orderId: order.id,
            },
          });

          if (buyer.referredById) {
            await tx.user.update({
              where: { id: buyer.referredById },
              data: { pointsBalance: { increment: pointsEarned } },
            });
            await tx.pointTransaction.create({
              data: {
                userId: buyer.referredById,
                amount: pointsEarned,
                reason: 'CASHBACK_REFERRAL',
                orderId: order.id,
              },
            });
          }
        }
      }

      // Création d'une notification pour le vendeur
      await tx.notification.create({
        data: {
          boutiqueId: order.boutiqueId,
          type: 'order_paid',
          title: `Paiement PayDunya reçu (${order.reference})`,
          message: `La commande #${order.reference} d'un montant de ${order.total} FCFA a été payée avec succès via PayDunya.`,
          orderReference: order.reference,
        },
      });

      if (this.mailService) {
        const fullOrder = await tx.order.findUnique({
          where: { id: order.id },
          include: {
            items: true,
            boutique: { select: { name: true, email: true, owner: { select: { email: true } } } },
          },
        });
        const formatPrice = (v: number) => `${new Intl.NumberFormat('fr-FR').format(Math.round(v))} FCFA`;
        if (fullOrder) {
          const mailItems = fullOrder.items.map((it) => ({
            name: it.productName,
            variantLabel: it.variantLabel ?? undefined,
            quantity: it.quantity,
            unitPrice: Number(it.unitPrice),
          }));
          if (fullOrder.customerEmail) {
            await this.mailService.sendOrderConfirmation(
              {
                orderNumber: fullOrder.reference,
                customerName: fullOrder.customerName,
                customerEmail: fullOrder.customerEmail,
                boutiqueName: fullOrder.boutique.name,
                boutiqueEmail: fullOrder.boutique.email,
                items: mailItems,
                deliveryPrice: Number(fullOrder.deliveryPrice),
                total: Number(fullOrder.total),
                formatPrice,
              },
              tx,
              `order:${fullOrder.id}:paid:buyer`,
            );
          }
          const sellerEmail = fullOrder.boutique.email || fullOrder.boutique.owner?.email;
          if (sellerEmail) {
            await this.mailService.sendSellerSaleValidated(
              {
                orderNumber: fullOrder.reference,
                boutiqueName: fullOrder.boutique.name,
                sellerEmail,
                customerName: fullOrder.customerName,
                customerPhone: fullOrder.customerPhone,
                netAmount: netAmount.toNumber(),
                commissionRate: Number(commissionRate),
                items: mailItems,
                deliveryPrice: Number(fullOrder.deliveryPrice),
                total: Number(fullOrder.total),
                formatPrice,
              },
              tx,
              `order:${fullOrder.id}:paid:seller`,
            );
          }
        }
      }
      return 'order_paid_success' as const;
    });

    this.logger.log(
      `[PayDunya] Commande #${order.reference} marquée comme PAYÉE via PayDunya.`,
    );

    // Trace du traitement : l'encaissement est un flux qu'on doit pouvoir
    // retrouver en cas de litige (« mon paiement n'est pas passé »).
    await this.tracking.record({
      kind: 'payment.settled',
      label: `Commande #${order.reference} encaissée`,
      actorRole: 'CUSTOMER',
      boutiqueId: order.boutiqueId,
      targetType: 'order',
      targetId: order.id,
      context: {
        reference: order.reference,
        amount: Number(order.total),
        currency: 'XOF',
        provider: 'PAYDUNYA',
        transactionId,
      },
    });

    return settled;
  }

  /**
   * Vérifie l'authenticité du Webhook IPN PayDunya :
   * 1. Standard officiel PayDunya IPN : `data.hash === SHA-512(PAYDUNYA_MASTER_KEY)`
   * 2. Signature HMAC SHA-256 / SHA-512 sur le payload brut (si envoyée en en-tête)
   * Toutes les comparaisons utilisent `crypto.timingSafeEqual` (temps constant).
   */
  private verifyWebhookSignature(
    rawBody: string | Buffer,
    receivedHashOrSignature: string,
    masterKey: string,
  ): boolean {
    try {
      const cleaned = receivedHashOrSignature.trim();
      if (!cleaned) {
        return false;
      }

      // 1. Standard officiel PayDunya IPN : SHA-512 de la Master Key
      const expectedMasterKeySha512 = crypto
        .createHash('sha512')
        .update(masterKey)
        .digest('hex');

      if (/^[0-9a-fA-F]+$/.test(cleaned) && cleaned.length % 2 === 0) {
        const receivedBuffer = Buffer.from(cleaned, 'hex');
        const sha512Buffer = Buffer.from(expectedMasterKeySha512, 'hex');
        if (
          receivedBuffer.length === sha512Buffer.length &&
          crypto.timingSafeEqual(sha512Buffer, receivedBuffer)
        ) {
          return true;
        }
      }

      // 2. Support HMAC-SHA256 / HMAC-SHA512 (avec ou sans timestamp)
      const parts = cleaned.split(',');
      let timestamp = '';
      let signatureHex = '';

      for (const part of parts) {
        const trimmed = part.trim();
        if (trimmed.startsWith('t=')) {
          timestamp = trimmed.substring(2);
        } else if (trimmed.startsWith('s=')) {
          signatureHex = trimmed.substring(2);
        } else if (trimmed.startsWith('v1=')) {
          signatureHex = trimmed.substring(3);
        } else if (!trimmed.includes('=')) {
          signatureHex = trimmed;
        }
      }

      if (!signatureHex || !/^[0-9a-fA-F]+$/.test(signatureHex) || signatureHex.length % 2 !== 0) {
        return false;
      }

      const bodyStr = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf-8');
      const targetBuffer = Buffer.from(signatureHex, 'hex');

      if (timestamp) {
        const computedWithTimestamp = crypto
          .createHmac('sha256', masterKey)
          .update(`${timestamp}.${bodyStr}`)
          .digest('hex');
        const withTimestampBuffer = Buffer.from(computedWithTimestamp, 'hex');
        if (
          targetBuffer.length === withTimestampBuffer.length &&
          crypto.timingSafeEqual(withTimestampBuffer, targetBuffer)
        ) {
          return true;
        }
      }

      const computedDirectSha256 = crypto
        .createHmac('sha256', masterKey)
        .update(bodyStr)
        .digest('hex');
      const directSha256Buffer = Buffer.from(computedDirectSha256, 'hex');
      if (
        targetBuffer.length === directSha256Buffer.length &&
        crypto.timingSafeEqual(directSha256Buffer, targetBuffer)
      ) {
        return true;
      }

      const computedDirectSha512 = crypto
        .createHmac('sha512', masterKey)
        .update(bodyStr)
        .digest('hex');
      const directSha512Buffer = Buffer.from(computedDirectSha512, 'hex');
      if (
        targetBuffer.length === directSha512Buffer.length &&
        crypto.timingSafeEqual(directSha512Buffer, targetBuffer)
      ) {
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }
}
