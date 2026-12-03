import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { MonitoringService } from '../monitoring/monitoring.service';
import { DeliveryService } from './delivery.service';

/**
 * Worker périodique de libération des allocations après expiration de la fenêtre
 * de conformité de 48 heures. Sûr en multi-instance grâce aux transitions atomiques
 * conditionnelles de DeliveryService.
 */
@Injectable()
export class SettlementWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SettlementWorker.name);
  private readonly enabled: boolean;
  private readonly pollIntervalMs: number;
  /** Identifiant de cette instance : visible dans l'écran « Santé ». */
  private readonly instance = `settlement-${process.pid}-${randomUUID().slice(0, 8)}`;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly deliveryService: DeliveryService,
    private readonly monitoring: MonitoringService,
    config: ConfigService,
  ) {
    this.enabled =
      config.get<string>('SETTLEMENT_WORKER_ENABLED') !== 'false' &&
      process.env.NODE_ENV !== 'test';
    this.pollIntervalMs = Math.max(
      10_000,
      Number(config.get<string>('SETTLEMENT_POLL_INTERVAL_MS') || 300_000),
    );
  }

  onModuleInit(): void {
    if (!this.enabled) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.pollIntervalMs);
    this.timer.unref?.();
    this.logger.log(`[settlement-worker] démarré · interval=${this.pollIntervalMs}ms`);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<{ releasedCount: number; skippedCount: number } | null> {
    if (this.running) return null;
    this.running = true;
    try {
      const res = await this.deliveryService.processEligibleSellerSettlementsAfterConformityWindow();
      if (res.releasedCount > 0 || res.skippedCount > 0) {
        this.logger.log(
          `[settlement-worker] cycle: released=${res.releasedCount}, skipped=${res.skippedCount}`,
        );
      }
      // Battement de cœur : prouve que le worker tourne encore.
      await this.monitoring.beat(
        'settlement',
        {
          intervalMs: this.pollIntervalMs,
          released: res.releasedCount,
          skipped: res.skippedCount,
        },
        this.instance,
      );
      return { releasedCount: res.releasedCount, skippedCount: res.skippedCount };
    } catch (err) {
      this.logger.error(`[settlement-worker] erreur cycle: ${(err as Error).message}`);
      await this.monitoring.beat(
        'settlement',
        {
          intervalMs: this.pollIntervalMs,
          error: (err as Error).message,
        },
        this.instance,
      );
      return null;
    } finally {
      this.running = false;
    }
  }
}
