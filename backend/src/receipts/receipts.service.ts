import { BadRequestException, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FinancialVoucherType, Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { MailService } from '../mail/mail.service';
import { paydunyaSettlementKey } from '../paydunya/payment-intent';
import {
  renderReceiptPdf,
  renderRefundVoucherPdf,
  renderWithdrawalVoucherPdf,
  type BoutiqueIdentity,
  type ReceiptSnapshot,
  type RefundVoucherSnapshot,
  type WithdrawalVoucherSnapshot,
} from './receipt-pdf';

const GUEST_RECEIPT_TTL_HOURS = 72;
const guestReceiptKey = (tokenHash: string) => `receipt-guest:${tokenHash}`;
const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex');

/** Projection Prisma minimale pourComposer l'identité de la boutique vendeuse. */
const BOUTIQUE_IDENTITY_SELECT = {
  name: true,
  tagline: true,
  email: true,
  phone: true,
  city: true,
  country: true,
  logoImage: true,
  deliveryShortLabel: true,
};

type BoutiqueIdentityRow = {
  name: string;
  tagline: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  country: string | null;
  logoImage: string | null;
  deliveryShortLabel: string | null;
};

/** « Livraison 48h » → « 48h » (le libellé de la ligne est déjà « Délai de livraison »). */
function deliveryDelayLabel(value?: string | null): string | null {
  const raw = (value ?? '').trim();
  if (!raw) return null;
  return raw.replace(/^livraison\s+/i, '') || null;
}

function formatDocumentNumber(prefix: 'PAY' | 'WDR' | 'RFD', date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const suffix = randomBytes(4).toString('hex').toUpperCase();
  return `ZS-${prefix}-${y}${m}${d}-${suffix}`;
}

function maskPaymentDestination(raw?: string | null): string {
  const value = (raw ?? '').trim();
  if (!value) return 'Coordonnées enregistrées';
  // Masque les chiffres centraux des numéros de téléphone/compte (y compris avec espaces ou tirets)
  return value.replace(/\+?\d[\d\s\-]{5,}\d/g, (match) => {
    const hasPlus = match.startsWith('+');
    const digits = match.replace(/\D/g, '');
    if (digits.length <= 6) return match;
    const prefix = `${hasPlus ? '+' : ''}${digits.slice(0, 3)}`;
    const tail = digits.slice(-4);
    return `${prefix} •••• ${tail}`;
  });
}

@Injectable()
export class ReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  private scope(user: AuthenticatedUser): Prisma.OrderWhereInput {
    if (!user?.id) throw new NotFoundException('Reçu indisponible.');
    if (user.role === 'ADMIN') return {};
    if (user.role === 'VENDEUR') return { boutique: { ownerId: user.id } };
    if (user.role === 'CLIENT') return { userId: user.id };
    throw new NotFoundException('Reçu indisponible.');
  }

  private withdrawalScope(user: AuthenticatedUser): Prisma.WithdrawalRequestWhereInput {
    if (!user?.id) throw new NotFoundException('Justificatif indisponible.');
    if (user.role === 'ADMIN') return {};
    if (user.role === 'VENDEUR') return { boutique: { ownerId: user.id } };
    throw new NotFoundException('Justificatif indisponible.');
  }

  private refundScope(user: AuthenticatedUser): Prisma.RefundRequestWhereInput {
    if (!user?.id) throw new NotFoundException('Justificatif indisponible.');
    if (user.role === 'ADMIN') return {};
    if (user.role === 'VENDEUR') return { boutique: { ownerId: user.id } };
    if (user.role === 'CLIENT') return { clientId: user.id };
    throw new NotFoundException('Justificatif indisponible.');
  }

  async search(query: string) {
    const q = query.trim();
    if (q.length < 2 || q.length > 100) throw new BadRequestException('Saisissez au moins deux caractères.');
    return this.prisma.receipt.findMany({
      where: { OR: [{ receiptNumber: { contains: q, mode: 'insensitive' } }, { order: { reference: { contains: q, mode: 'insensitive' } } }] },
      select: { orderId: true, receiptNumber: true, issuedAt: true, order: { select: { reference: true } } },
      orderBy: { issuedAt: 'desc' },
      take: 30,
    });
  }

  async searchVouchers(query: string) {
    const q = query.trim();
    if (q.length < 2 || q.length > 100) throw new BadRequestException('Saisissez au moins deux caractères.');
    return this.prisma.financialVoucher.findMany({
      where: {
        OR: [
          { voucherNumber: { contains: q, mode: 'insensitive' } },
          { withdrawalId: { contains: q, mode: 'insensitive' } },
          { refundId: { contains: q, mode: 'insensitive' } },
          { boutique: { name: { contains: q, mode: 'insensitive' } } },
        ],
      },
      select: {
        id: true,
        voucherType: true,
        voucherNumber: true,
        withdrawalId: true,
        refundId: true,
        statusLabel: true,
        externalConfirmed: true,
        issuedAt: true,
        boutique: { select: { name: true } },
      },
      orderBy: { issuedAt: 'desc' },
      take: 30,
    });
  }

  private async authorizedOrder(orderId: string, user: AuthenticatedUser) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, ...this.scope(user) },
      include: { boutique: { select: BOUTIQUE_IDENTITY_SELECT }, items: true },
    });
    if (!order) throw new NotFoundException('Reçu indisponible.');
    return order;
  }

  private resolveFrontendOrigin(): URL {
    const origin = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';
    let base: URL;
    try { base = new URL(origin); } catch { throw new ServiceUnavailableException('Adresse de vérification non configurée.'); }
    if (!['http:', 'https:'].includes(base.protocol) || (this.config.get<string>('NODE_ENV') === 'production' && base.protocol !== 'https:')) {
      throw new ServiceUnavailableException('Adresse de vérification non sécurisée.');
    }
    return base;
  }

  /** Résout le logo de boutique en URL exploitable par le renderer PDF. */
  private resolveLogoUrl(logoImage?: string | null): string | null {
    const value = (logoImage ?? '').trim();
    if (!value) return null;
    if (value.startsWith('data:') || /^https?:\/\//i.test(value)) return value;
    if (value.startsWith('/')) {
      try {
        return new URL(value, this.resolveFrontendOrigin().origin).toString();
      } catch {
        return null;
      }
    }
    return null;
  }

  /** Compose l'identité boutique affichée en tête des justificatifs. */
  private buildBoutiqueIdentity(boutique: BoutiqueIdentityRow): BoutiqueIdentity {
    return {
      name: boutique.name,
      tagline: boutique.tagline,
      email: boutique.email,
      phone: boutique.phone,
      city: boutique.city,
      country: boutique.country,
      logoImage: this.resolveLogoUrl(boutique.logoImage),
    };
  }

  private async issueForPaidOrder(order: {
    id: string; reference: string; customerName: string; customerEmail: string | null;
    address: string | null; city: string | null; country: string | null; boutiqueId: string;
    paidAt: Date | null; paymentMethod: string; paymentRef: string | null; status: string;
    deliveryPrice: Prisma.Decimal; total: Prisma.Decimal; pointsUsed: number;
    boutique: BoutiqueIdentityRow;
    items: { productName: string; variantLabel: string | null; quantity: number; unitPrice: Prisma.Decimal }[];
  }) {
    const existing = await this.prisma.receipt.findUnique({ where: { orderId: order.id } });
    if (existing) return existing;
    if (!order.paidAt || order.paymentMethod !== 'PAYDUNYA' || !order.paymentRef?.startsWith('PAYDUNYA-') || !['PAID', 'SHIPPING', 'DELIVERED'].includes(order.status)) {
      throw new BadRequestException('Le reçu est disponible après confirmation du paiement.');
    }
    const token = order.paymentRef.slice('PAYDUNYA-'.length);
    const [proof, credit] = await Promise.all([
      this.prisma.idempotencyKey.findUnique({ where: { key: paydunyaSettlementKey(token) } }),
      this.prisma.financialEntry.findUnique({ where: { reference: `order:${order.id}:seller-credit` } }),
    ]);
    const proofBody = proof?.responseBody as { orderId?: string; amount?: number; currency?: string } | undefined;
    if (proof?.path !== 'paydunya/order-settlement' || proofBody?.orderId !== order.id || proofBody.currency !== 'XOF' || !new Prisma.Decimal(proofBody.amount ?? -1).equals(order.total) || !credit || credit.boutiqueId !== order.boutiqueId) {
      throw new BadRequestException('Preuve de paiement insuffisante : vérification manuelle requise.');
    }
    const subtotal = order.items.reduce((sum, item) => sum.plus(item.unitPrice.times(item.quantity)), new Prisma.Decimal(0));
    const discount = new Prisma.Decimal(order.pointsUsed || 0);
    if (!subtotal.plus(order.deliveryPrice).minus(discount).equals(order.total) || !order.items.length) {
      throw new BadRequestException('Montants de commande incohérents : reçu indisponible.');
    }
    const base = this.resolveFrontendOrigin();
    const verificationToken = randomBytes(32).toString('hex');
    const issuedAt = new Date();
    const receiptNumber = formatDocumentNumber('PAY', issuedAt);
    const snapshot: ReceiptSnapshot = {
      receiptNumber,
      issuedAt: issuedAt.toISOString(),
      orderReference: order.reference,
      storeName: order.boutique.name,
      boutique: this.buildBoutiqueIdentity(order.boutique),
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerAddress: order.address,
      customerCity: order.city,
      customerCountry: order.country,
      deliveryLabel: deliveryDelayLabel(order.boutique.deliveryShortLabel),
      paymentMethod: 'PayDunya (confirmé)',
      paymentReference: order.paymentRef,
      items: order.items.map(i => ({ name: i.productName, variant: i.variantLabel, quantity: i.quantity, unitPrice: i.unitPrice.toFixed(2) })),
      subtotal: subtotal.toFixed(2),
      delivery: order.deliveryPrice.toFixed(2),
      discount: discount.toFixed(2),
      total: order.total.toFixed(2),
    };
    const verificationUrl = new URL(`/verification-recu/${verificationToken}`, base.origin).toString();
    const pdf = await renderReceiptPdf(snapshot, verificationUrl);
    try {
      return await this.prisma.receipt.create({ data: { orderId: order.id, paymentReference: order.paymentRef, receiptNumber, verificationToken, issuedAt, snapshot: snapshot as unknown as Prisma.InputJsonValue, pdf: new Uint8Array(pdf) } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.prisma.receipt.findUnique({ where: { orderId: order.id } });
        if (winner && winner.paymentReference === order.paymentRef) return winner;
      }
      throw error;
    }
  }

  async issue(orderId: string, user: AuthenticatedUser) {
    const order = await this.authorizedOrder(orderId, user);
    const receipt = await this.issueForPaidOrder(order);
    return this.metadata(receipt, await this.status(orderId));
  }

  async requestGuestReceiptLink(orderReference: string, email: string) {
    const normalizedRef = orderReference.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase();
    const normalizedEmail = email.trim().toLowerCase();
    const genericResponse = {
      sent: true,
      message: 'Si une commande payée correspond à ces informations, un lien de téléchargement valable 72 heures a été envoyé à votre adresse e-mail.',
    };
    if (!normalizedRef || !normalizedEmail || !this.mailService) return genericResponse;

    const order = await this.prisma.order.findFirst({
      where: {
        reference: { equals: normalizedRef, mode: 'insensitive' },
        customerEmail: { equals: normalizedEmail, mode: 'insensitive' },
      },
      include: { boutique: { select: BOUTIQUE_IDENTITY_SELECT }, items: true },
    });
    if (!order || !order.customerEmail) return genericResponse;

    try {
      const receipt = await this.issueForPaidOrder(order);
      const rawToken = randomBytes(32).toString('hex');
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + GUEST_RECEIPT_TTL_HOURS * 3600 * 1000);
      await this.prisma.idempotencyKey.create({
        data: {
          key: guestReceiptKey(tokenHash),
          path: 'receipts/guest-access',
          statusCode: 200,
          responseBody: { orderId: order.id },
          expiresAt,
        },
      });
      const base = this.resolveFrontendOrigin();
      const downloadUrl = new URL(`/recu/${rawToken}`, base.origin).toString();
      await this.mailService.sendGuestReceiptLink({
        customerEmail: order.customerEmail,
        customerName: order.customerName,
        orderReference: order.reference,
        receiptNumber: receipt.receiptNumber,
        downloadUrl,
        expiresInHours: GUEST_RECEIPT_TTL_HOURS,
      });
    } catch {
      // Ne jamais révéler si la commande existe, est impayée ou si l'email diffère.
    }
    return genericResponse;
  }

  async downloadByGuestToken(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) throw new NotFoundException('Lien de reçu invalide ou expiré.');
    const record = await this.prisma.idempotencyKey.findUnique({ where: { key: guestReceiptKey(sha256Hex(token)) } });
    if (!record || record.path !== 'receipts/guest-access' || record.expiresAt <= new Date()) {
      throw new NotFoundException('Lien de reçu invalide ou expiré.');
    }
    const body = record.responseBody as { orderId?: string } | null;
    if (!body?.orderId) throw new NotFoundException('Reçu indisponible.');
    const receipt = await this.prisma.receipt.findUnique({ where: { orderId: body.orderId } });
    if (!receipt) throw new NotFoundException('Reçu indisponible.');
    return { pdf: receipt.pdf, receiptNumber: receipt.receiptNumber };
  }

  /* ============================================================================
   * JUSTIFICATIFS DE RETRAIT VENDEUR
   * ============================================================================ */

  private async authorizedWithdrawal(withdrawalId: string, user: AuthenticatedUser) {
    const withdrawal = await this.prisma.withdrawalRequest.findFirst({
      where: { id: withdrawalId, ...this.withdrawalScope(user) },
      include: {
        boutique: {
          select: {
            ...BOUTIQUE_IDENTITY_SELECT,
            id: true,
            owner: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });
    if (!withdrawal) throw new NotFoundException('Justificatif de retrait indisponible.');
    return withdrawal;
  }

  async issueWithdrawalVoucher(withdrawalId: string, user: AuthenticatedUser) {
    const withdrawal = await this.authorizedWithdrawal(withdrawalId, user);
    if (withdrawal.status !== 'APPROVED') {
      throw new BadRequestException(
        withdrawal.status === 'PENDING'
          ? 'Le justificatif de retrait est disponible uniquement après approbation administrative.'
          : 'Aucun justificatif de retrait ne peut être émis pour une demande rejetée.',
      );
    }

    const [reservedEntry, releasedEntry, executedEntry] = await Promise.all([
      this.prisma.financialEntry.findUnique({
        where: { reference: `withdrawal:${withdrawal.id}:reserved` },
      }),
      this.prisma.financialEntry.findUnique({
        where: { reference: `withdrawal:${withdrawal.id}:released` },
      }),
      this.prisma.financialEntry.findUnique({
        where: { reference: `withdrawal:${withdrawal.id}:executed` },
      }),
    ]);

    if (
      !reservedEntry ||
      reservedEntry.boutiqueId !== withdrawal.boutiqueId ||
      !new Prisma.Decimal(reservedEntry.amount).equals(withdrawal.amount) ||
      releasedEntry
    ) {
      throw new BadRequestException(
        'Écriture comptable de retrait absente ou incohérente : vérification manuelle requise.',
      );
    }

    const externalConfirmed = Boolean(executedEntry);
    const existing = await this.prisma.financialVoucher.findUnique({
      where: { withdrawalId: withdrawal.id },
    });
    if (existing && (existing.externalConfirmed || !externalConfirmed)) {
      return {
        voucherNumber: existing.voucherNumber,
        voucherType: existing.voucherType,
        issuedAt: existing.issuedAt,
        withdrawalId: existing.withdrawalId,
        statusLabel: existing.statusLabel,
        externalConfirmed: existing.externalConfirmed,
      };
    }

    const base = this.resolveFrontendOrigin();
    const verificationToken = existing?.verificationToken ?? randomBytes(32).toString('hex');
    const issuedAt = new Date();
    const voucherNumber = existing?.voucherNumber ?? formatDocumentNumber('WDR', issuedAt);
    const statusLabel = externalConfirmed
      ? 'Retrait exécuté et confirmé par le prestataire'
      : 'Approuvé en interne — exécution externe en attente de confirmation';

    const snapshot: WithdrawalVoucherSnapshot = {
      voucherNumber,
      issuedAt: issuedAt.toISOString(),
      withdrawalId: withdrawal.id,
      boutiqueName: withdrawal.boutique.name,
      boutique: this.buildBoutiqueIdentity(withdrawal.boutique),
      sellerName: withdrawal.boutique.owner?.name || withdrawal.boutique.owner?.email || 'Vendeur',
      sellerEmail: withdrawal.boutique.owner?.email || '',
      paymentDestination: maskPaymentDestination(withdrawal.paymentInfo),
      amount: new Prisma.Decimal(withdrawal.amount).toFixed(2),
      currency: 'XOF',
      statusCode: externalConfirmed ? 'EXECUTED' : 'APPROVED_PENDING_EXTERNAL',
      statusLabel,
      journalReference: reservedEntry.reference,
      executionReference: executedEntry?.reference ?? null,
      requestedAt: withdrawal.createdAt.toISOString(),
      processedAt: (withdrawal.processedAt ?? issuedAt).toISOString(),
    };

    const verificationUrl = new URL(`/verification-recu/${verificationToken}`, base.origin).toString();
    const pdf = await renderWithdrawalVoucherPdf(snapshot, verificationUrl);

    if (existing) {
      // Transition unique vers l'état exécuté confirmé lorsque la preuve prestataire est enregistrée
      const updated = await this.prisma.financialVoucher.update({
        where: { id: existing.id },
        data: {
          statusLabel,
          externalConfirmed: true,
          issuedAt,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          pdf: new Uint8Array(pdf),
        },
      });
      return {
        voucherNumber: updated.voucherNumber,
        voucherType: updated.voucherType,
        issuedAt: updated.issuedAt,
        withdrawalId: updated.withdrawalId,
        statusLabel: updated.statusLabel,
        externalConfirmed: updated.externalConfirmed,
      };
    }

    try {
      const created = await this.prisma.financialVoucher.create({
        data: {
          voucherType: FinancialVoucherType.WITHDRAWAL,
          voucherNumber,
          verificationToken,
          withdrawalId: withdrawal.id,
          boutiqueId: withdrawal.boutiqueId,
          userId: withdrawal.boutique.owner?.id ?? null,
          statusLabel,
          externalConfirmed,
          issuedAt,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          pdf: new Uint8Array(pdf),
        },
      });
      return {
        voucherNumber: created.voucherNumber,
        voucherType: created.voucherType,
        issuedAt: created.issuedAt,
        withdrawalId: created.withdrawalId,
        statusLabel: created.statusLabel,
        externalConfirmed: created.externalConfirmed,
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.prisma.financialVoucher.findUnique({ where: { withdrawalId: withdrawal.id } });
        if (winner) {
          return {
            voucherNumber: winner.voucherNumber,
            voucherType: winner.voucherType,
            issuedAt: winner.issuedAt,
            withdrawalId: winner.withdrawalId,
            statusLabel: winner.statusLabel,
            externalConfirmed: winner.externalConfirmed,
          };
        }
      }
      throw error;
    }
  }

  async downloadWithdrawalVoucher(withdrawalId: string, user: AuthenticatedUser) {
    await this.authorizedWithdrawal(withdrawalId, user);
    const voucher = await this.prisma.financialVoucher.findUnique({ where: { withdrawalId } });
    if (!voucher) throw new NotFoundException('Justificatif de retrait indisponible.');
    return { pdf: voucher.pdf, receiptNumber: voucher.voucherNumber };
  }

  /* ============================================================================
   * JUSTIFICATIFS DE REMBOURSEMENT EFFECTUÉ
   * ============================================================================ */

  private async authorizedRefund(refundId: string, user: AuthenticatedUser) {
    const refund = await this.prisma.refundRequest.findFirst({
      where: { id: refundId, ...this.refundScope(user) },
      include: {
        boutique: { select: { ...BOUTIQUE_IDENTITY_SELECT, id: true } },
        client: { select: { id: true, name: true, email: true } },
        order: {
          select: {
            id: true,
            reference: true,
            total: true,
            paidAt: true,
            paymentRef: true,
            customerName: true,
            customerEmail: true,
            address: true,
            city: true,
            country: true,
          },
        },
      },
    });
    if (!refund) throw new NotFoundException('Justificatif de remboursement indisponible.');
    return refund;
  }

  async issueRefundVoucher(refundId: string, user: AuthenticatedUser) {
    const refund = await this.authorizedRefund(refundId, user);

    if (refund.status === 'APPROVED') {
      throw new BadRequestException(
        "Ce remboursement est approuvé en interne mais son exécution externe n'est pas encore confirmée : le justificatif de remboursement effectif ne peut pas être émis avant confirmation du prestataire.",
      );
    }
    if (refund.status !== 'COMPLETED') {
      throw new BadRequestException(
        'Le justificatif de remboursement est disponible uniquement pour un remboursement effectivement exécuté.',
      );
    }
    if (!refund.order?.paidAt || !refund.order?.paymentRef) {
      throw new BadRequestException(
        'La commande associée ne dispose pas de paiement confirmé : justificatif indisponible.',
      );
    }

    const [refundEntry, executionProof] = await Promise.all([
      this.prisma.financialEntry.findFirst({
        where: { operationType: 'REFUND', operationId: refund.id },
      }),
      this.prisma.idempotencyKey.findUnique({
        where: { key: `refund/executed:${refund.id}` },
      }),
    ]);

    if (!refundEntry && !executionProof) {
      throw new BadRequestException(
        "Preuve financière d'exécution du remboursement introuvable : vérification manuelle requise.",
      );
    }

    const existing = await this.prisma.financialVoucher.findUnique({
      where: { refundId: refund.id },
    });
    if (existing) {
      return {
        voucherNumber: existing.voucherNumber,
        voucherType: existing.voucherType,
        issuedAt: existing.issuedAt,
        refundId: existing.refundId,
        statusLabel: existing.statusLabel,
        externalConfirmed: existing.externalConfirmed,
      };
    }

    const base = this.resolveFrontendOrigin();
    const verificationToken = randomBytes(32).toString('hex');
    const issuedAt = new Date();
    const voucherNumber = formatDocumentNumber('RFD', issuedAt);
    const executionRef =
      (executionProof?.responseBody as { providerReference?: string } | undefined)?.providerReference ||
      refundEntry?.reference ||
      `REFUND-${refund.id}`;
    const refundedAmount = refundEntry
      ? new Prisma.Decimal(refundEntry.amount).toFixed(2)
      : new Prisma.Decimal(refund.order.total).toFixed(2);
    const statusLabel = 'Remboursement exécuté et confirmé';

    const snapshot: RefundVoucherSnapshot = {
      voucherNumber,
      issuedAt: issuedAt.toISOString(),
      refundId: refund.id,
      orderReference: refund.order.reference,
      originalPaymentReference: refund.order.paymentRef,
      boutiqueName: refund.boutique.name,
      boutique: this.buildBoutiqueIdentity(refund.boutique),
      customerName: refund.order.customerName || refund.client?.name || 'Client',
      customerEmail: refund.order.customerEmail ?? refund.client?.email ?? null,
      customerAddress: refund.order.address,
      customerCity: refund.order.city,
      customerCountry: refund.order.country,
      reason: refund.reason,
      resolutionText: refund.resolutionText ?? null,
      amount: refundedAmount,
      currency: 'XOF',
      executionReference: executionRef,
      statusCode: 'COMPLETED',
      statusLabel,
    };

    const verificationUrl = new URL(`/verification-recu/${verificationToken}`, base.origin).toString();
    const pdf = await renderRefundVoucherPdf(snapshot, verificationUrl);

    try {
      const created = await this.prisma.financialVoucher.create({
        data: {
          voucherType: FinancialVoucherType.REFUND,
          voucherNumber,
          verificationToken,
          refundId: refund.id,
          boutiqueId: refund.boutiqueId,
          userId: refund.clientId,
          statusLabel,
          externalConfirmed: true,
          issuedAt,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          pdf: new Uint8Array(pdf),
        },
      });
      return {
        voucherNumber: created.voucherNumber,
        voucherType: created.voucherType,
        issuedAt: created.issuedAt,
        refundId: created.refundId,
        statusLabel: created.statusLabel,
        externalConfirmed: created.externalConfirmed,
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.prisma.financialVoucher.findUnique({ where: { refundId: refund.id } });
        if (winner) {
          return {
            voucherNumber: winner.voucherNumber,
            voucherType: winner.voucherType,
            issuedAt: winner.issuedAt,
            refundId: winner.refundId,
            statusLabel: winner.statusLabel,
            externalConfirmed: winner.externalConfirmed,
          };
        }
      }
      throw error;
    }
  }

  async downloadRefundVoucher(refundId: string, user: AuthenticatedUser) {
    await this.authorizedRefund(refundId, user);
    const voucher = await this.prisma.financialVoucher.findUnique({ where: { refundId } });
    if (!voucher) throw new NotFoundException('Justificatif de remboursement indisponible.');
    return { pdf: voucher.pdf, receiptNumber: voucher.voucherNumber };
  }

  /* ============================================================================
   * VÉRIFICATION PUBLIQUE & UTILITAIRES
   * ============================================================================ */

  private async status(orderId: string) {
    const refund = await this.prisma.refundRequest.findUnique({ where: { orderId }, select: { status: true } });
    if (!refund || refund.status === 'REJECTED') return 'VALID';
    if (refund.status === 'COMPLETED') return 'REFUND_REQUIRES_REVIEW';
    return 'REFUND_PENDING';
  }

  private metadata(receipt: { receiptNumber: string; issuedAt: Date; orderId: string }, status: string) {
    return { receiptNumber: receipt.receiptNumber, issuedAt: receipt.issuedAt, orderId: receipt.orderId, status };
  }

  async download(orderId: string, user: AuthenticatedUser) {
    await this.authorizedOrder(orderId, user);
    const receipt = await this.prisma.receipt.findUnique({ where: { orderId } });
    if (!receipt) throw new NotFoundException('Reçu indisponible.');
    return { pdf: receipt.pdf, receiptNumber: receipt.receiptNumber };
  }

  async verify(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) throw new NotFoundException('Reçu introuvable.');
    const receipt = await this.prisma.receipt.findUnique({
      where: { verificationToken: token },
      select: { orderId: true, receiptNumber: true, issuedAt: true },
    });
    if (receipt) {
      return {
        exists: true,
        documentType: 'PAYMENT',
        receiptNumber: receipt.receiptNumber,
        issuedAt: receipt.issuedAt,
        status: await this.status(receipt.orderId),
      };
    }

    if (this.prisma.financialVoucher?.findUnique) {
      const voucher = await this.prisma.financialVoucher.findUnique({
        where: { verificationToken: token },
        select: { voucherType: true, voucherNumber: true, issuedAt: true, externalConfirmed: true },
      });
      if (voucher) {
        return {
          exists: true,
          documentType: voucher.voucherType,
          receiptNumber: voucher.voucherNumber,
          issuedAt: voucher.issuedAt,
          status: voucher.externalConfirmed ? 'VALID' : 'AWAITING_EXTERNAL_EXECUTION',
        };
      }
    }

    throw new NotFoundException('Reçu introuvable.');
  }
}
