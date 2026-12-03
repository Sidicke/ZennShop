import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailOutbox } from '@prisma/client';
import { randomUUID } from 'crypto';
import { EmailOutboxService } from './email-outbox.service';
import { MailService } from './mail.service';
import { MailPermanentError, sanitizeErrorMessage } from './mail-provider';
import { TrackingService } from '../tracking/tracking.service';
import { MonitoringService } from '../monitoring/monitoring.service';

/**
 * Worker asynchrone PostgreSQL pour `EmailOutbox`.
 *
 * Garantie réelle : **livraison au moins une fois** (at-least-once delivery)
 * avec déduplication applicative par `idempotencyKey`. Si un fournisseur accepte
 * un e-mail juste avant une panne du worker, une nouvelle tentative peut survenir
 * à l'expiration du bail (`lockedUntil`).
 */
@Injectable()
export class EmailOutboxWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailOutboxWorker.name);
  private readonly workerId = `worker-${process.pid}-${randomUUID().slice(0, 8)}`;
  private readonly enabled: boolean;
  private readonly pollIntervalMs: number;
  private readonly batchSize: number;
  private readonly retryBaseMs: number;
  private readonly leaseMs: number;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly outbox: EmailOutboxService,
    private readonly mail: MailService,
    private readonly tracking: TrackingService,
    private readonly monitoring: MonitoringService,
    config: ConfigService,
  ) {
    const rawEnabled = config.get<string>('EMAIL_OUTBOX_WORKER_ENABLED');
    this.enabled = rawEnabled !== 'false' && process.env.NODE_ENV !== 'test';
    this.pollIntervalMs = Math.max(1000, Number(config.get<string>('EMAIL_OUTBOX_POLL_INTERVAL_MS') || 5000));
    this.batchSize = Math.max(1, Number(config.get<string>('EMAIL_OUTBOX_BATCH_SIZE') || 20));
    this.retryBaseMs = Math.max(1000, Number(config.get<string>('EMAIL_OUTBOX_RETRY_BASE_MS') || 15000));
    this.leaseMs = Math.max(5000, Number(config.get<string>('EMAIL_OUTBOX_LEASE_MS') || 60000));
  }

  onModuleInit(): void {
    if (!this.enabled) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.pollIntervalMs);
    this.timer.unref?.();
    this.logger.log(
      `[outbox-worker] démarré (${this.workerId}) · poll=${this.pollIntervalMs}ms · batch=${this.batchSize}`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Exécute un cycle de traitement (exposé aussi pour les tests d'intégration). */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const batch = await this.outbox.claimBatch(this.workerId, this.batchSize, this.leaseMs);
      for (const item of batch) {
        await this.processItem(item);
      }
      // Battement de cœur : prouve que le worker tourne encore.
      await this.monitoring.beat(
        'email-outbox',
        {
          intervalMs: this.pollIntervalMs,
          processed: batch.length,
        },
        this.workerId,
      );
      return batch.length;
    } catch (err) {
      this.logger.error(`[outbox-worker] erreur cycle : ${sanitizeErrorMessage(err)}`);
      await this.monitoring.beat(
        'email-outbox',
        {
          intervalMs: this.pollIntervalMs,
          error: sanitizeErrorMessage(err),
        },
        this.workerId,
      );
      return 0;
    } finally {
      this.running = false;
    }
  }

  private async processItem(item: EmailOutbox): Promise<void> {
    const payload = (item.payload ?? {}) as {
      subject?: string;
      html?: string;
      text?: string;
    };

    const startedAt = Date.now();
    try {
      const channel = item.channel === 'SYSTEM' ? 'system' : 'activity';
      const result = await this.mail.sendPrepared({
        to: item.recipient,
        subject: String(payload.subject ?? ''),
        html: String(payload.html ?? ''),
        text: String(payload.text ?? ''),
        replyTo: item.replyTo ?? undefined,
        channel,
      });

      await this.outbox.markSent(item.id, result.provider, result.messageId);
      this.logger.log(
        `[outbox] SENT id=${item.id} event=${item.eventType} provider=${result.provider} attempts=${item.attempts}`,
      );
      await this.tracking.record({
        kind: 'email.sent',
        label: `${item.eventType} → ${item.recipient}`,
        durationMs: Date.now() - startedAt,
        actorRole: 'SYSTEM',
        targetType: 'email',
        targetId: item.id,
        context: {
          eventType: item.eventType,
          provider: result.provider,
          attempts: item.attempts,
        },
      });
    } catch (err) {
      const permanent = err instanceof MailPermanentError;
      const sanitized = sanitizeErrorMessage(err);
      const nextStatus = await this.outbox.markRetryOrDead(
        item,
        sanitized,
        permanent,
        this.retryBaseMs,
      );
      this.logger.warn(
        `[outbox] ${nextStatus} id=${item.id} event=${item.eventType} attempts=${item.attempts}/${item.maxAttempts} reason=${sanitized}`,
      );
      await this.tracking.record({
        kind: nextStatus === 'DEAD' ? 'email.dead' : 'email.retry',
        label: `${item.eventType} → ${item.recipient}`,
        durationMs: Date.now() - startedAt,
        actorRole: 'SYSTEM',
        targetType: 'email',
        targetId: item.id,
        errorCode: permanent ? 'PERMANENT_ERROR' : 'SEND_ERROR',
        errorMessage: sanitized,
        context: {
          eventType: item.eventType,
          attempts: item.attempts,
          maxAttempts: item.maxAttempts,
          permanent,
        },
      });
    }
  }
}
