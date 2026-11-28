import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailChannelType, Prisma } from '@prisma/client';
import { Resend } from 'resend';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import {
  buildCancellationEmail,
  buildDeliveryVerifiedEmail,
  buildDisputeStatusEmail,
  buildEscrowReleasedEmail,
  buildGuestReceiptLinkEmail,
  buildMilestoneReachedEmail,
  buildNewMessageEmail,
  buildOrderConfirmationEmail,
  buildOrderCreatedEmail,
  buildOrderShippedEmail,
  buildOtpEmail,
  buildPasswordChangedEmail,
  buildPasswordResetOtpEmail,
  buildRefundStatusEmail,
  buildSellerCancellationEmail,
  buildSellerSaleValidatedEmail,
  buildStoreStatusEmail,
  buildSubscriptionExpiringEmail,
  buildSubscriptionStatusEmail,
  buildWelcomeAccountEmail,
  buildWithdrawalStatusEmail,
  htmlToPlainText,
} from './email-templates';
import type {
  MailChannel,
  MilestoneMailData,
  NewMessageMailData,
  OrderMailData,
  PasswordChangedMailData,
  SubscriptionExpiringMailData,
  WelcomeAccountMailData,
} from './email-templates';
import {
  DryRunMailProvider,
  MailMode,
  MailProvider,
  MailSendResult,
  ResendMailProvider,
  SmtpMailProvider,
  sanitizeErrorMessage,
} from './mail-provider';
import { EmailOutboxService } from './email-outbox.service';

/** Données nécessaires à l'e-mail de confirmation d'annulation (Client) */
export interface CancellationMailData {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  boutiqueName: string;
  boutiqueEmail?: string | null;
  cancellationReason?: string;
  items: { name: string; variantLabel?: string; quantity: number; unitPrice: number }[];
  deliveryPrice: number;
  total: number;
  formatPrice: (value: number) => string;
}

/** Données de l'alerte d'annulation envoyée au VENDEUR */
export interface SellerCancellationMailData {
  orderNumber: string;
  boutiqueName: string;
  sellerEmail: string;
  customerName: string;
  customerPhone: string;
  cancellationReason?: string;
  items: { name: string; variantLabel?: string; quantity: number; unitPrice: number }[];
  deliveryPrice: number;
  total: number;
  formatPrice: (value: number) => string;
}

/** Données de la confirmation de commande envoyée au CLIENT */
export interface OrderConfirmationMailData {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  boutiqueName: string;
  boutiqueEmail?: string | null;
  items: { name: string; variantLabel?: string; quantity: number; unitPrice: number }[];
  deliveryPrice: number;
  total: number;
  formatPrice: (value: number) => string;
}

/** Données de la notification de vente validée envoyée au VENDEUR */
export interface SellerSaleValidatedMailData {
  orderNumber: string;
  boutiqueName: string;
  sellerEmail: string;
  customerName: string;
  customerPhone?: string | null;
  netAmount?: number;
  commissionRate?: number;
  items: { name: string; variantLabel?: string; quantity: number; unitPrice: number }[];
  deliveryPrice: number;
  total: number;
  formatPrice: (value: number) => string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly smtpDefault: Transporter | null;
  private readonly smtpSystem: Transporter | null;
  private readonly smtpActivity: Transporter | null;
  private readonly resend: Resend | null;
  private readonly provider: MailProvider;
  private readonly fromDefault: string;
  private readonly fromSystem: string;
  private readonly fromActivity: string;

  constructor(
    config: ConfigService,
    @Optional() private readonly outbox?: EmailOutboxService,
  ) {
    const mode = (config.get<string>('MAIL_MODE')?.trim().toLowerCase() || 'auto') as MailMode;
    const host = config.get<string>('EMAIL_HOST')?.trim();
    const port = Number(config.get<string>('EMAIL_PORT')?.trim() || 587);
    const user = config.get<string>('EMAIL_HOST_USER')?.trim();
    const pass = config.get<string>('EMAIL_HOST_PASSWORD')?.trim();

    const transportOpts = {
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    };

    if (mode !== 'dry-run' && mode !== 'resend' && host && user && pass && !pass.includes('YOUR_')) {
      this.smtpDefault = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        ...transportOpts,
      });
      this.logger.log(`[mail] transport SMTP principal actif → ${host}:${port}`);
    } else {
      this.smtpDefault = null;
    }

    const sysHost = config.get<string>('EMAIL_SYSTEM_HOST')?.trim() || host;
    const sysPort = Number(config.get<string>('EMAIL_SYSTEM_PORT')?.trim() || port);
    const sysUser = config.get<string>('EMAIL_SYSTEM_USER')?.trim();
    const sysPass = config.get<string>('EMAIL_SYSTEM_PASSWORD')?.trim();
    if (mode !== 'dry-run' && mode !== 'resend' && sysHost && sysUser && sysPass && !sysPass.includes('YOUR_')) {
      this.smtpSystem = nodemailer.createTransport({
        host: sysHost,
        port: sysPort,
        secure: sysPort === 465,
        auth: { user: sysUser, pass: sysPass },
        ...transportOpts,
      });
      this.logger.log(`[mail] transport SMTP Canal Système actif → ${sysUser}`);
    } else {
      this.smtpSystem = this.smtpDefault;
    }

    const actHost = config.get<string>('EMAIL_ACTIVITY_HOST')?.trim() || host;
    const actPort = Number(config.get<string>('EMAIL_ACTIVITY_PORT')?.trim() || port);
    const actUser = config.get<string>('EMAIL_ACTIVITY_USER')?.trim();
    const actPass = config.get<string>('EMAIL_ACTIVITY_PASSWORD')?.trim();
    if (mode !== 'dry-run' && mode !== 'resend' && actHost && actUser && actPass && !actPass.includes('YOUR_')) {
      this.smtpActivity = nodemailer.createTransport({
        host: actHost,
        port: actPort,
        secure: actPort === 465,
        auth: { user: actUser, pass: actPass },
        ...transportOpts,
      });
      this.logger.log(`[mail] transport SMTP Canal Activité actif → ${actUser}`);
    } else {
      this.smtpActivity = this.smtpDefault;
    }

    const hasSmtp = Boolean(this.smtpDefault || this.smtpSystem || this.smtpActivity);
    if (mode !== 'dry-run' && mode !== 'smtp' && !hasSmtp) {
      const apiKey = config.get<string>('RESEND_API_KEY')?.trim();
      this.resend = apiKey && !apiKey.includes('YOUR_') ? new Resend(apiKey) : null;
    } else {
      this.resend = null;
    }

    // Sélection unique du fournisseur actif (jamais de bascule ambiguë après erreur réseau)
    if (mode === 'dry-run') {
      this.provider = new DryRunMailProvider();
    } else if (hasSmtp && mode !== 'resend') {
      this.provider = new SmtpMailProvider((ch) =>
        ch === 'system'
          ? this.smtpSystem ?? this.smtpDefault
          : this.smtpActivity ?? this.smtpDefault,
      );
    } else if (this.resend && mode !== 'smtp') {
      this.provider = new ResendMailProvider(this.resend);
    } else {
      this.provider = new DryRunMailProvider();
    }

    const baseEmail = config.get<string>('MAIL_FROM')?.trim() || user || '';
    const baseName = config.get<string>('MAIL_FROM_NAME')?.trim() || 'ZennShop';
    this.fromDefault = baseEmail ? `${baseName} <${baseEmail}>` : baseName;

    const sysEmail = config.get<string>('MAIL_FROM_SYSTEM')?.trim() || sysUser || baseEmail;
    const sysName = config.get<string>('MAIL_FROM_SYSTEM_NAME')?.trim() || baseName;
    this.fromSystem = sysEmail ? `${sysName} <${sysEmail}>` : sysName;

    const actEmail = config.get<string>('MAIL_FROM_ACTIVITY')?.trim() || actUser || baseEmail;
    const actName = config.get<string>('MAIL_FROM_ACTIVITY_NAME')?.trim() || baseName;
    this.fromActivity = actEmail ? `${actName} <${actEmail}>` : actName;

    const frontendUrl = config.get<string>('FRONTEND_URL')?.trim();
    if (process.env.NODE_ENV === 'production' && (!frontendUrl || frontendUrl.includes('localhost'))) {
      this.logger.warn('[mail] FRONTEND_URL non configurée pour la production : les liens CTA risquent de pointer vers localhost.');
    }

    if (!this.isConfigured) {
      this.logger.warn(
        '[mail] AUCUN transport configuré (ni SMTP ni RESEND_API_KEY) — e-mails en DRY-RUN.',
      );
    }
  }

  /** Vrai si au moins un transport réel est configuré (SMTP ou Resend) */
  get isConfigured(): boolean {
    return (
      this.smtpDefault !== null ||
      this.smtpSystem !== null ||
      this.smtpActivity !== null ||
      this.resend !== null
    );
  }

  /** Exécution directe utilisée par le worker EmailOutboxWorker (lève en cas d'échec pour permettre le retry). */
  async sendPrepared(params: {
    to: string;
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    channel?: MailChannel;
  }): Promise<MailSendResult> {
    const channel = params.channel ?? 'activity';
    const from = channel === 'system' ? this.fromSystem : this.fromActivity;
    const text = params.text || htmlToPlainText(params.html);

    if (this.provider.name === 'dry-run') {
      this.logger.warn(
        `[mail:${channel}] DRY-RUN — e-mail non envoyé.\n  De : ${from}\n  À : ${params.to}\n  Sujet : ${params.subject}`,
      );
    }

    return this.provider.send({
      to: params.to,
      subject: params.subject,
      html: params.html,
      text,
      from,
      replyTo: params.replyTo,
      channel,
    });
  }

  /**
   * Envoi compatible avec l'API historique `MailService` (ne lève jamais).
   * Lorsqu'aucun outbox n'est injecté (tests unitaires), exécute `sendPrepared`.
   */
  private async deliver(
    to: string,
    subject: string,
    html: string,
    replyTo?: string | null,
    channel: MailChannel = 'activity',
  ): Promise<void> {
    try {
      const res = await this.sendPrepared({
        to,
        subject,
        html,
        text: htmlToPlainText(html),
        replyTo: replyTo || undefined,
        channel,
      });
      if (res.provider !== 'dry-run') {
        this.logger.log(`[mail:${channel}] envoyé via ${res.provider.toUpperCase()} → ${to}`);
      }
    } catch (err) {
      this.logger.error(
        `[mail:${channel}] échec d'envoi vers ${to} : ${sanitizeErrorMessage(err)}`,
      );
    }
  }

  /** Enregistre dans l'outbox transactionnelle (ou repli vers deliver en test unitaire sans outbox). */
  async queueTemplate(
    params: {
      eventType: string;
      idempotencyKey: string;
      to: string;
      subject: string;
      html: string;
      text?: string;
      replyTo?: string | null;
      channel?: MailChannel;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const channel = params.channel ?? 'activity';
    const text = params.text ?? htmlToPlainText(params.html);

    if (this.outbox) {
      await this.outbox.enqueue(
        {
          eventType: params.eventType,
          idempotencyKey: params.idempotencyKey,
          recipient: params.to,
          replyTo: params.replyTo,
          subject: params.subject,
          html: params.html,
          text,
          channel: channel === 'system' ? EmailChannelType.SYSTEM : EmailChannelType.ACTIVITY,
        },
        tx,
      );
      return;
    }

    await this.deliver(params.to, params.subject, params.html, params.replyTo, channel);
  }

  /* ======================================================================== */
  /* CANAL 1 : SYSTÈME, COMPTE & SÉCURITÉ                                     */
  /* ======================================================================== */

  async sendOtpEmail(to: string, code: string, idempotencyKey?: string): Promise<void> {
    const { subject, html } = buildOtpEmail(code);
    await this.queueTemplate({
      eventType: 'AUTH_REGISTER_OTP',
      idempotencyKey: idempotencyKey ?? `otp:register:${to.toLowerCase()}:${Date.now()}`,
      to,
      subject,
      html,
      channel: 'system',
    });
  }

  async sendPasswordResetOtpEmail(
    to: string,
    code: string,
    userName?: string | null,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildPasswordResetOtpEmail(code, userName);
    await this.queueTemplate({
      eventType: 'AUTH_RESET_OTP',
      idempotencyKey: idempotencyKey ?? `otp:reset:${to.toLowerCase()}:${Date.now()}`,
      to,
      subject,
      html,
      channel: 'system',
    });
  }

  async sendPasswordChangedEmail(data: PasswordChangedMailData, idempotencyKey?: string): Promise<void> {
    const { subject, html } = buildPasswordChangedEmail(data);
    await this.queueTemplate({
      eventType: 'AUTH_PASSWORD_CHANGED',
      idempotencyKey: idempotencyKey ?? `auth:pwd-changed:${data.userEmail.toLowerCase()}:${Date.now()}`,
      to: data.userEmail,
      subject,
      html,
      channel: 'system',
    });
  }

  async sendWelcomeAccountEmail(data: WelcomeAccountMailData, idempotencyKey?: string): Promise<void> {
    const { subject, html } = buildWelcomeAccountEmail(data);
    await this.queueTemplate({
      eventType: 'AUTH_WELCOME',
      idempotencyKey: idempotencyKey ?? `auth:welcome:${data.userEmail.toLowerCase()}`,
      to: data.userEmail,
      subject,
      html,
      channel: 'system',
    });
  }

  /* ======================================================================== */
  /* CANAL 2 : ACTIVITÉS & VIE DE LA PLATEFORME                               */
  /* ======================================================================== */

  async sendOrderConfirmation(
    data: OrderConfirmationMailData,
    tx?: Prisma.TransactionClient,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildOrderConfirmationEmail(this.toOrderMailData(data));
    await this.queueTemplate(
      {
        eventType: 'ORDER_PAID_BUYER',
        idempotencyKey: idempotencyKey ?? `order:${data.orderNumber}:paid:buyer`,
        to: data.customerEmail,
        subject,
        html,
        replyTo: data.boutiqueEmail,
        channel: 'activity',
      },
      tx,
    );
  }

  async sendSellerSaleValidated(
    data: SellerSaleValidatedMailData,
    tx?: Prisma.TransactionClient,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildSellerSaleValidatedEmail({
      orderNumber: data.orderNumber,
      boutiqueName: data.boutiqueName,
      customerName: data.customerName,
      customerPhone: data.customerPhone ?? null,
      netAmount: data.netAmount,
      commissionRate: data.commissionRate,
      items: data.items,
      deliveryPrice: data.deliveryPrice,
      total: data.total,
      formatPrice: data.formatPrice,
    });
    await this.queueTemplate(
      {
        eventType: 'ORDER_PAID_SELLER',
        idempotencyKey: idempotencyKey ?? `order:${data.orderNumber}:paid:seller`,
        to: data.sellerEmail,
        subject,
        html,
        channel: 'activity',
      },
      tx,
    );
  }

  async sendGuestReceiptLink(data: {
    customerEmail: string;
    customerName: string;
    orderReference: string;
    receiptNumber: string;
    downloadUrl: string;
    expiresInHours: number;
  }): Promise<void> {
    const { subject, html, text } = buildGuestReceiptLinkEmail({
      customerName: data.customerName,
      orderNumber: data.orderReference,
      downloadUrl: data.downloadUrl,
      expiresInHours: data.expiresInHours,
    });
    await this.queueTemplate({
      eventType: 'GUEST_RECEIPT_LINK',
      idempotencyKey: `receipt:${data.receiptNumber}:${data.customerEmail.toLowerCase()}:${Math.floor(Date.now() / 60000)}`,
      to: data.customerEmail,
      subject,
      html,
      text,
      channel: 'activity',
    });
  }

  async sendOrderCancellation(
    data: CancellationMailData,
    tx?: Prisma.TransactionClient,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildCancellationEmail(this.toOrderMailData(data));
    await this.queueTemplate(
      {
        eventType: 'ORDER_CANCELLED_BUYER',
        idempotencyKey: idempotencyKey ?? `order:${data.orderNumber}:cancelled:buyer`,
        to: data.customerEmail,
        subject,
        html,
        replyTo: data.boutiqueEmail,
        channel: 'activity',
      },
      tx,
    );
  }

  async sendSellerCancellationNotice(
    data: SellerCancellationMailData,
    tx?: Prisma.TransactionClient,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildSellerCancellationEmail({
      orderNumber: data.orderNumber,
      boutiqueName: data.boutiqueName,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      cancellationReason: data.cancellationReason,
      items: data.items,
      deliveryPrice: data.deliveryPrice,
      total: data.total,
      formatPrice: data.formatPrice,
    });
    await this.queueTemplate(
      {
        eventType: 'ORDER_CANCELLED_SELLER',
        idempotencyKey: idempotencyKey ?? `order:${data.orderNumber}:cancelled:seller`,
        to: data.sellerEmail,
        subject,
        html,
        channel: 'activity',
      },
      tx,
    );
  }

  async sendNewMessageNotice(
    to: string,
    data: NewMessageMailData,
    replyTo?: string | null,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildNewMessageEmail(data);
    await this.queueTemplate({
      eventType: 'MESSAGING_NEW_MESSAGE',
      idempotencyKey:
        idempotencyKey ?? `msg:${to.toLowerCase()}:${Math.floor(Date.now() / (15 * 60 * 1000))}`,
      to,
      subject,
      html,
      replyTo,
      channel: 'activity',
    });
  }

  async sendMilestoneReached(
    to: string,
    data: MilestoneMailData,
    tx?: Prisma.TransactionClient,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildMilestoneReachedEmail(data);
    await this.queueTemplate(
      {
        eventType: 'SELLER_MILESTONE_REACHED',
        idempotencyKey: idempotencyKey ?? `milestone:${to.toLowerCase()}:${data.milestoneTitle}`,
        to,
        subject,
        html,
        channel: 'activity',
      },
      tx,
    );
  }

  async sendSubscriptionExpiringReminder(
    to: string,
    data: SubscriptionExpiringMailData,
    idempotencyKey?: string,
  ): Promise<void> {
    const { subject, html } = buildSubscriptionExpiringEmail(data);
    await this.queueTemplate({
      eventType: 'SUBSCRIPTION_EXPIRING',
      idempotencyKey:
        idempotencyKey ?? `sub-expiring:${to.toLowerCase()}:${data.expiresAtFormatted}`,
      to,
      subject,
      html,
      channel: 'activity',
    });
  }

  /* ======================================================================== */
  /* NOUVEAUX ÉVÉNEMENTS MÉTIER OUTBOX (M06.5)                                */
  /* ======================================================================== */

  async enqueueOrderCreated(
    to: string,
    data: {
      orderId: string;
      orderNumber: string;
      customerName: string;
      boutiqueName: string;
      totalFormatted: string;
      statusLabel: string;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildOrderCreatedEmail(data);
    await this.queueTemplate(
      {
        eventType: 'ORDER_CREATED',
        idempotencyKey: `order:${data.orderId}:created`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  async enqueueOrderShipped(
    to: string,
    data: {
      orderId: string;
      orderNumber: string;
      customerName: string;
      boutiqueName: string;
      trackingNumber?: string | null;
      carrierLabel?: string | null;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildOrderShippedEmail(data);
    await this.queueTemplate(
      {
        eventType: 'ORDER_SHIPPED',
        idempotencyKey: `order:${data.orderId}:shipped`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  async enqueueDeliveryVerified(
    to: string,
    data: {
      orderId: string;
      orderNumber: string;
      recipientName: string;
      boutiqueName: string;
      role: 'BUYER' | 'SELLER';
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildDeliveryVerifiedEmail(data);
    await this.queueTemplate(
      {
        eventType: 'DELIVERY_VERIFIED',
        idempotencyKey: `order:${data.orderId}:delivery-verified:${data.role}`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  async enqueueEscrowReleased(
    to: string,
    data: {
      orderId: string;
      sellerName: string;
      boutiqueName: string;
      orderNumber: string;
      netAmountFormatted: string;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildEscrowReleasedEmail(data);
    await this.queueTemplate(
      {
        eventType: 'ESCROW_RELEASED',
        idempotencyKey: `order:${data.orderId}:escrow-released`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  async enqueueWithdrawalStatus(
    to: string,
    data: {
      withdrawalId: string;
      sellerName: string;
      boutiqueName: string;
      amountFormatted: string;
      status: 'REQUESTED' | 'APPROVED_INTERNAL' | 'REJECTED';
      reason?: string | null;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildWithdrawalStatusEmail(data);
    await this.queueTemplate(
      {
        eventType: `WITHDRAWAL_${data.status}`,
        idempotencyKey: `withdrawal:${data.withdrawalId}:${data.status}`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  async enqueueRefundStatus(
    to: string,
    data: {
      refundId: string;
      recipientName: string;
      orderNumber: string;
      amountFormatted: string;
      status: 'REQUESTED' | 'APPROVED' | 'REJECTED';
      notes?: string | null;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildRefundStatusEmail(data);
    await this.queueTemplate(
      {
        eventType: `REFUND_${data.status}`,
        idempotencyKey: `refund:${data.refundId}:${data.status}`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  async enqueueDisputeStatus(
    to: string,
    data: {
      disputeId: string;
      recipientName: string;
      orderNumber: string;
      disputeRef: string;
      status: 'OPENED' | 'RESOLVED';
      resolutionLabel?: string | null;
      roleKey: 'BUYER' | 'SELLER';
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildDisputeStatusEmail(data);
    await this.queueTemplate(
      {
        eventType: `DISPUTE_${data.status}`,
        idempotencyKey: `dispute:${data.disputeId}:${data.status}:${data.roleKey}`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  async enqueueStoreStatus(
    to: string,
    data: {
      boutiqueId: string;
      eventKey: string;
      sellerName: string;
      boutiqueName: string;
      statusTitle: string;
      summary: string;
      notes?: string | null;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildStoreStatusEmail(data);
    await this.queueTemplate(
      {
        eventType: 'STORE_STATUS_UPDATED',
        idempotencyKey: `store:${data.boutiqueId}:${data.eventKey}`,
        to,
        ...tpl,
        channel: 'system',
      },
      tx,
    );
  }

  async enqueueSubscriptionStatus(
    to: string,
    data: {
      subscriptionId: string;
      sellerName: string;
      planName: string;
      status: 'ACTIVATED' | 'EXPIRED';
      expiresAtFormatted?: string;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const tpl = buildSubscriptionStatusEmail(data);
    await this.queueTemplate(
      {
        eventType: `SUBSCRIPTION_${data.status}`,
        idempotencyKey: `subscription:${data.subscriptionId}:${data.status}`,
        to,
        ...tpl,
        channel: 'activity',
      },
      tx,
    );
  }

  private toOrderMailData(data: {
    orderNumber: string;
    customerName: string;
    customerEmail?: string | null;
    boutiqueName: string;
    boutiqueEmail?: string | null;
    customerPhone?: string | null;
    cancellationReason?: string;
    items: OrderMailData['items'];
    deliveryPrice: number;
    total: number;
    formatPrice: (value: number) => string;
  }): OrderMailData {
    return {
      orderNumber: data.orderNumber,
      customerName: data.customerName,
      customerEmail: data.customerEmail ?? null,
      boutiqueName: data.boutiqueName,
      boutiqueEmail: data.boutiqueEmail ?? null,
      customerPhone: data.customerPhone ?? null,
      cancellationReason: data.cancellationReason,
      items: data.items,
      deliveryPrice: data.deliveryPrice,
      total: data.total,
      formatPrice: data.formatPrice,
    };
  }
}
