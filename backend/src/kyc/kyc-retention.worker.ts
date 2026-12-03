import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { MonitoringService } from '../monitoring/monitoring.service';
import { KycRetentionService } from './kyc-retention.service';

@Injectable()
export class KycRetentionWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KycRetentionWorker.name);
  private readonly enabled: boolean;
  private readonly pollIntervalMs: number;
  /** Identifiant de cette instance : c'est elle qui tient le bail. */
  private readonly instance = `kyc-${process.pid}-${randomUUID().slice(0, 8)}`;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly retention: KycRetentionService,
    private readonly monitoring: MonitoringService,
    config: ConfigService,
  ) {
    this.enabled =
      config.get<string>('KYC_RETENTION_WORKER_ENABLED') !== 'false' &&
      process.env.NODE_ENV !== 'test';
    this.pollIntervalMs = Math.max(
      30_000,
      Number(config.get<string>('KYC_RETENTION_POLL_INTERVAL_MS') || 300_000),
    );
  }

  onModuleInit(): void {
    if (!this.enabled) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.pollIntervalMs);
    this.timer.unref?.();
    this.logger.log(`[kyc-retention-worker] démarré · interval=${this.pollIntervalMs}ms`);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      // Bail d'exécution unique : en cas de déploiement à plusieurs instances,
      // une seule traite le cycle. Le bail **expire tout seul** — une instance
      // morte ne bloque donc jamais le traitement indéfiniment.
      const leaseMs = Math.max(this.pollIntervalMs * 2, 60_000);
      const claimed = await this.monitoring.claimLease(
        'kyc-retention',
        this.instance,
        leaseMs,
      );
      if (!claimed) {
        this.logger.debug(
          '[kyc-retention-worker] bail détenu par une autre instance — cycle ignoré',
        );
        // Le worker est vivant : on le dit quand même, sinon l'écran « Santé »
        // le montrerait comme bloqué alors qu'il attend simplement son tour.
        await this.monitoring.beat(
          'kyc-retention',
          { intervalMs: this.pollIntervalMs, skipped: 'bail détenu par une autre instance' },
          this.instance,
        );
        return;
      }

      await this.retention.scheduleAbandonedDrafts();
      const res = await this.retention.runCleanup({ dryRun: false });
      if (!res.skippedPolicyDisabled && (res.deletedCount > 0 || res.failedCount > 0)) {
        this.logger.log(
          `[kyc-retention-worker] cycle terminé: deleted=${res.deletedCount}, failed=${res.failedCount}`,
        );
      }
      // Battement de cœur : prouve que le worker tourne encore.
      await this.monitoring.beat(
        'kyc-retention',
        {
          intervalMs: this.pollIntervalMs,
          deleted: res.deletedCount,
          failed: res.failedCount,
        },
        this.instance,
      );
    } catch (err) {
      this.logger.error(`[kyc-retention-worker] erreur cycle: ${(err as Error).message}`);
      await this.monitoring.beat(
        'kyc-retention',
        {
          intervalMs: this.pollIntervalMs,
          error: (err as Error).message,
        },
        this.instance,
      );
    } finally {
      this.running = false;
    }
  }
}
