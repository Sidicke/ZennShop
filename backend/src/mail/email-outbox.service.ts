import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailChannelType, EmailOutbox, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MailPermanentError, sanitizeHeaderText, sanitizeRecipientEmail } from './mail-provider';

export interface EnqueueEmailInput {
  eventType: string;
  channel?: EmailChannelType;
  recipient: string;
  replyTo?: string | null;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
  maxAttempts?: number;
}

@Injectable()
export class EmailOutboxService {
  private readonly logger = new Logger(EmailOutboxService.name);
  private readonly defaultMaxAttempts: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.defaultMaxAttempts = Math.max(
      1,
      Number(config.get<string>('EMAIL_OUTBOX_MAX_ATTEMPTS') || 5),
    );
  }

  /**
   * Enregistre un événement e-mail dans `EmailOutbox` (dans la transaction Prisma métier si `tx` fourni).
   * Garantit l'idempotence via `idempotencyKey` unique : un doublon est ignoré proprement sans lever d'erreur.
   * Ne réalise jamais d'appel réseau SMTP/HTTP à l'intérieur de la transaction.
   */
  async enqueue(
    input: EnqueueEmailInput,
    tx?: Prisma.TransactionClient,
  ): Promise<EmailOutbox | null> {
    let recipient: string;
    try {
      recipient = sanitizeRecipientEmail(input.recipient);
    } catch (err) {
      if (err instanceof MailPermanentError) {
        this.logger.warn(
          `[outbox] destinataire rejeté pour ${input.eventType} (${input.idempotencyKey})`,
        );
        return null;
      }
      throw err;
    }

    const replyTo = input.replyTo
      ? (() => {
          try {
            return sanitizeRecipientEmail(input.replyTo);
          } catch {
            return null;
          }
        })()
      : null;

    const db = tx ?? this.prisma;
    const payload = {
      subject: sanitizeHeaderText(input.subject),
      html: input.html,
      text: input.text,
    };

    try {
      return await db.emailOutbox.create({
        data: {
          eventType: input.eventType,
          channel: input.channel ?? EmailChannelType.ACTIVITY,
          recipient,
          replyTo,
          payload,
          idempotencyKey: input.idempotencyKey,
          status: 'PENDING',
          maxAttempts: input.maxAttempts ?? this.defaultMaxAttempts,
        },
      });
    } catch (err: any) {
      // P2002 = unique constraint failed on idempotencyKey -> déduplication silencieuse
      if (err?.code === 'P2002') {
        return null;
      }
      throw err;
    }
  }

  /**
   * Réservation atomique PostgreSQL via `SELECT ... FOR UPDATE SKIP LOCKED`.
   * Reprend les tâches `PENDING` / `FAILED` arrivées à échéance, ainsi que
   * les tâches `PROCESSING` dont le bail (`lockedUntil`) a expiré après un crash worker.
   */
  async claimBatch(workerId: string, batchSize: number, leaseMs: number): Promise<EmailOutbox[]> {
    const now = new Date();
    const lockedUntil = new Date(now.getTime() + leaseMs);

    return this.prisma.$queryRaw<EmailOutbox[]>`
      WITH candidate AS (
        SELECT id
        FROM "EmailOutbox"
        WHERE (
          ("status" IN ('PENDING'::"EmailOutboxStatus", 'FAILED'::"EmailOutboxStatus") AND "nextRetryAt" <= ${now})
          OR ("status" = 'PROCESSING'::"EmailOutboxStatus" AND "lockedUntil" IS NOT NULL AND "lockedUntil" < ${now})
        )
        ORDER BY "nextRetryAt" ASC, "createdAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE "EmailOutbox" o
      SET
        "status" = 'PROCESSING'::"EmailOutboxStatus",
        "attempts" = o."attempts" + 1,
        "lockedAt" = ${now},
        "lockedUntil" = ${lockedUntil},
        "lockedBy" = ${workerId},
        "updatedAt" = ${now}
      FROM candidate
      WHERE o.id = candidate.id
      RETURNING o.*;
    `;
  }

  async markSent(id: string, provider: string, providerMessageId?: string): Promise<void> {
    await this.prisma.emailOutbox.update({
      where: { id },
      data: {
        status: 'SENT',
        provider,
        providerMessageId: providerMessageId ?? null,
        sentAt: new Date(),
        lockedAt: null,
        lockedUntil: null,
        lockedBy: null,
        lastError: null,
      },
    });
  }

  async markRetryOrDead(
    row: Pick<EmailOutbox, 'id' | 'attempts' | 'maxAttempts'>,
    errorMessage: string,
    permanent: boolean,
    retryBaseMs: number,
  ): Promise<'FAILED' | 'DEAD'> {
    const exhaust = permanent || row.attempts >= row.maxAttempts;
    const nextStatus = exhaust ? 'DEAD' : 'FAILED';
    const backoffMs = retryBaseMs * Math.pow(2, Math.max(0, row.attempts - 1));
    const nextRetryAt = exhaust ? new Date() : new Date(Date.now() + backoffMs);

    await this.prisma.emailOutbox.update({
      where: { id: row.id },
      data: {
        status: nextStatus,
        nextRetryAt,
        lastError: errorMessage,
        lockedAt: null,
        lockedUntil: null,
        lockedBy: null,
      },
    });

    return nextStatus;
  }

  /** Permet à l'administration/ops de relancer manuellement une tâche FAILED ou DEAD. */
  async requeue(id: string): Promise<EmailOutbox> {
    return this.prisma.emailOutbox.update({
      where: { id },
      data: {
        status: 'PENDING',
        attempts: 0,
        nextRetryAt: new Date(),
        lockedAt: null,
        lockedUntil: null,
        lockedBy: null,
        lastError: null,
      },
    });
  }
}
