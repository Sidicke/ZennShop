import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KycRetentionService } from './kyc-retention.service';

@Injectable()
export class KycRetentionWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KycRetentionWorker.name);
  private readonly enabled: boolean;
  private readonly pollIntervalMs: number;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly retention: KycRetentionService,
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
      await this.retention.scheduleAbandonedDrafts();
      const res = await this.retention.runCleanup({ dryRun: false });
      if (!res.skippedPolicyDisabled && (res.deletedCount > 0 || res.failedCount > 0)) {
        this.logger.log(
          `[kyc-retention-worker] cycle terminé: deleted=${res.deletedCount}, failed=${res.failedCount}`,
        );
      }
    } catch (err) {
      this.logger.error(`[kyc-retention-worker] erreur cycle: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
