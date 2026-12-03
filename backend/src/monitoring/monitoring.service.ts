import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Supervision de la plateforme — ce que le système a vu et ce qu'il fait.
 * ---------------------------------------------------------------------------
 * Deux questions que l'observabilité classique ne répond pas :
 *
 *   1. « Y a-t-il une erreur en ce moment ? » Les erreurs serveur non
 *      gérées ne restent que dans la console du conteneur : hors de la
 *      machine, personne ne les voit. Elles sont donc enregistrées ici,
 *      regroupées par signature, avec leur compteur d'occurrences.
 *   2. « Les traitements tournent-ils encore ? » Les workers vivent dans le
 *      processus de l'API. L'API peut répondre 200 alors qu'un worker est
 *      bloqué depuis une heure. Chaque worker écrit donc son battement de
 *      cœur à chaque cycle : l'écart dit si un traitement ne tourne plus.
 *
 * Règle : la surveillance ne doit JAMAIS casser le flux qu'elle observe.
 * `recordError()` et `beat()` ne lèvent jamais.
 */

export type ErrorKind = 'server' | 'client';

export interface ErrorReportInput {
  kind: ErrorKind;
  /** Route API ("GET /admin/tracking/summary") ou page/composant navigateur. */
  source: string;
  message: string;
  stack?: string | null;
  context?: Prisma.InputJsonValue;
}

export interface ErrorListFilters {
  kind?: string;
  resolved?: 'pending' | 'resolved' | 'all';
  hours?: number;
  page?: number;
  limit?: number;
}

/** Worker connu de la plateforme et battement attendu (en millisecondes). */
const WORKER_STALE_FACTOR = 3;
const WORKER_STALE_FLOOR_MS = 5 * 60 * 1000;

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger(MonitoringService.name);
  private readonly startedAt = Date.now();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Signature d'une erreur : stable malgré les variations (identifiants,
   * numéros, dates). Deux occurrences de la même erreur se regroupent donc
   * sous une seule ligne, qui porte un compteur.
   *
   * Elle est calculée **côté serveur** : le client ne fournit ni la clé ni
   * une clé de regroupement de son choix.
   */
  private fingerprint(kind: ErrorKind, source: string, message: string): string {
    const normalizedMessage = message
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '#')
      .replace(/\b[0-9a-f]{16,}\b/gi, '#')
      .replace(/\d+/g, '#')
      .slice(0, 300);
    return createHash('sha256')
      .update(`${kind}|${source.trim().slice(0, 200)}|${normalizedMessage}`)
      .digest('hex')
      .slice(0, 32);
  }

  /** Enregistre une erreur. Ne lève jamais. */
  async recordError(input: ErrorReportInput): Promise<void> {
    try {
      const fingerprint = this.fingerprint(input.kind, input.source, input.message);
      const existing = await this.prisma.errorReport.findUnique({
        where: { fingerprint },
        select: { id: true },
      });

      if (existing) {
        await this.prisma.errorReport.update({
          where: { id: existing.id },
          data: {
            occurrences: { increment: 1 },
            lastSeenAt: new Date(),
            stack: input.stack ?? undefined,
            context: input.context ?? undefined,
          },
        });
        return;
      }

      await this.prisma.errorReport.create({
        data: {
          kind: input.kind,
          source: input.source.slice(0, 300),
          message: input.message.slice(0, 1000),
          fingerprint,
          stack: input.stack?.slice(0, 4000) ?? null,
          context: input.context ?? Prisma.JsonNull,
        },
      });
    } catch (error) {
      this.logger.warn(
        `[monitoring] impossible d'enregistrer l'erreur : ${(error as Error).message}`,
      );
    }
  }

  /** List des erreurs, les plus récentes d'abord. */
  async listErrors(filters: ErrorListFilters) {
    const window = filters.hours ? Math.min(720, Math.max(1, filters.hours)) : 24;
    const since = new Date(Date.now() - window * 3600 * 1000);

    const where: Prisma.ErrorReportWhereInput = {
      lastSeenAt: { gte: since },
    };
    if (filters.kind && filters.kind !== 'all') where.kind = filters.kind;
    if (filters.resolved === 'pending') where.resolvedAt = null;
    else if (filters.resolved === 'resolved') where.resolvedAt = { not: null };

    const page = filters.page ? Math.max(1, filters.page) : 1;
    const limit = filters.limit ? Math.min(100, Math.max(1, filters.limit)) : 25;

    const [items, total] = await Promise.all([
      this.prisma.errorReport.findMany({
        where,
        orderBy: [{ lastSeenAt: 'desc' }, { occurrences: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.errorReport.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        kind: item.kind,
        source: item.source,
        message: item.message,
        occurrences: item.occurrences,
        firstSeenAt: item.firstSeenAt,
        lastSeenAt: item.lastSeenAt,
        resolvedAt: item.resolvedAt,
        resolvedBy: item.resolvedBy,
        context: item.context,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /** Marque une erreur comme traitée. */
  async resolveError(id: string, resolvedBy: string) {
    const updated = await this.prisma.errorReport.update({
      where: { id },
      data: { resolvedAt: new Date(), resolvedBy },
      select: { id: true, resolvedAt: true, resolvedBy: true },
    });
    return updated;
  }

  /** Battement de cœur d'un worker. Ne lève jamais. */
  async beat(
    worker: string,
    detail?: Prisma.InputJsonValue,
    instance?: string,
  ): Promise<void> {
    try {
      await this.prisma.workerHeartbeat.upsert({
        where: { worker },
        create: {
          worker,
          lastBeatAt: new Date(),
          instance: instance ?? null,
          detail: detail ?? Prisma.JsonNull,
        },
        update: {
          lastBeatAt: new Date(),
          instance: instance ?? undefined,
          detail: detail ?? Prisma.JsonNull,
        },
      });
    } catch (error) {
      this.logger.warn(
        `[monitoring] battement « ${worker} » non enregistré : ${(error as Error).message}`,
      );
    }
  }

  /**
   * Prend le bail d'un worker (exécution unique en multi-instance).
   *
   * Le bail est un verrou **à expiration** : une instance morte ne bloque
   * jamais le traitement pour toujours — au pire, le bail attend d'expirer.
   * Renvoie `true` si le bail est pris (donc : le cycle peut s'exécuter).
   */
  async claimLease(
    worker: string,
    instance: string,
    leaseMs: number,
  ): Promise<boolean> {
    try {
      const now = new Date();
      const leaseUntil = new Date(now.getTime() + leaseMs);
      const claimed = await this.prisma.workerHeartbeat.updateMany({
        where: {
          worker,
          OR: [
            { lockedUntil: null },
            { lockedUntil: { lt: now } },
            { instance },
          ],
        },
        data: {
          instance,
          lockedUntil: leaseUntil,
          lastBeatAt: now,
        },
      });
      if (claimed.count > 0) return true;

      // Rien mis à jour : soit une autre instance tient le bail, soit la ligne
      // n'existe pas encore (premier cycle sur une base neuve). On distingue
      // les deux — sinon le worker ne tournerait jamais sur une base fraîche.
      const existing = await this.prisma.workerHeartbeat.findUnique({
        where: { worker },
        select: { instance: true },
      });
      if (!existing) {
        try {
          await this.prisma.workerHeartbeat.create({
            data: {
              worker,
              instance,
              lockedUntil: leaseUntil,
              lastBeatAt: now,
            },
          });
          return true;
        } catch (error) {
          // Course perdue : une autre instance a créé la ligne entre-temps.
          this.logger.debug(
            `[monitoring] bail « ${worker} » pris au dernier moment par une autre instance`,
          );
          return false;
        }
      }

      // Cas normal : une autre instance tient le bail. Ce n'est pas une
      // panne — on ne dit donc pas « échec », mais « autre instance ».
      this.logger.debug(
        `[monitoring] bail « ${worker} » détenu par une autre instance — cycle ignoré`,
      );
      return false;
    } catch (error) {
      // Ici c'est une vraie panne (base injoignable, colonne absente…) :
      // on la remonte au niveau ERROR, sinon elle passe inaperçue dans un
      // journal de niveau WARN.
      this.logger.error(
        `[monitoring] bail « ${worker} » illisible : ${(error as Error).message}`,
      );
      return false;
    }
  }

  /**
   * État de la plateforme : erreurs, workers, files d'attente, base de données.
   * C'est l'écran « Santé » côté administration.
   */
  async summary() {
    const now = Date.now();
    const since24 = new Date(now - 24 * 3600 * 1000);
    const since7d = new Date(now - 7 * 24 * 3600 * 1000);

    const dbStart = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - dbStart;

    const [
      errors24h,
      errors7d,
      unresolved,
      topErrors,
      heartbeats,
      outboxPending,
      outboxFailed,
      outboxDead,
      ordersUnpaid,
      ordersInProgress,
      withdrawalsPending,
      kycToReview,
      disputesOpen,
      lastError,
    ] = await Promise.all([
      this.prisma.errorReport.count({ where: { lastSeenAt: { gte: since24 } } }),
      this.prisma.errorReport.count({ where: { lastSeenAt: { gte: since7d } } }),
      this.prisma.errorReport.count({ where: { resolvedAt: null } }),
      this.prisma.errorReport.groupBy({
        by: ['fingerprint'],
        where: { resolvedAt: null },
        _sum: { occurrences: true },
        _count: { _all: true },
        orderBy: { _sum: { occurrences: 'desc' } },
        take: 5,
      }),
      this.prisma.workerHeartbeat.findMany(),
      this.prisma.emailOutbox.count({ where: { status: 'PENDING' } }),
      this.prisma.emailOutbox.count({ where: { status: 'FAILED' } }),
      this.prisma.emailOutbox.count({ where: { status: 'DEAD' } }),
      this.prisma.order.count({ where: { status: 'PENDING' } }),
      this.prisma.order.count({ where: { status: { in: ['PAID', 'SHIPPING'] } } }),
      this.prisma.withdrawalRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.kycDossier.count({
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'RESUBMITTED', 'NEEDS_MORE_INFO'] } },
      }),
      this.prisma.deliveryDispute.count({
        where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } },
      }),
      this.prisma.errorReport.findFirst({
        where: { resolvedAt: null },
        orderBy: { lastSeenAt: 'desc' },
        select: { message: true, source: true, kind: true, lastSeenAt: true, occurrences: true },
      }),
    ]);

    const workers = heartbeats.map((beat) => {
      const intervalMs =
        typeof beat.detail === 'object' && beat.detail !== null && !Array.isArray(beat.detail)
          ? Number((beat.detail as Record<string, unknown>).intervalMs ?? 0) || 0
          : 0;
      const staleAfter = Math.max(intervalMs * WORKER_STALE_FACTOR, WORKER_STALE_FLOOR_MS);
      const ageMs = now - beat.lastBeatAt.getTime();
      return {
        worker: beat.worker,
        lastBeatAt: beat.lastBeatAt,
        ageSeconds: Math.round(ageMs / 1000),
        stale: ageMs > staleAfter,
        detail: beat.detail,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: { up: true, latencyMs: dbLatencyMs },
      errors: {
        last24h: errors24h,
        last7d: errors7d,
        unresolved,
        lastSeen: lastError,
        top: topErrors.map((row) => ({
          fingerprint: row.fingerprint,
          occurrences: row._sum.occurrences ?? 0,
        })),
      },
      workers,
      backlogs: {
        emailsPending: outboxPending,
        emailsFailed: outboxFailed,
        emailsDead: outboxDead,
        ordersUnpaid: ordersUnpaid,
        ordersInProgress,
        withdrawalsPending,
        kycToReview,
        disputesOpen,
      },
    };
  }
}
