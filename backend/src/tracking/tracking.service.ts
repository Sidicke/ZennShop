import { Injectable, Logger } from '@nestjs/common';
import { ProcessStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Ce qu'on veut savoir d'un traitement, sans avoir à relire le code :
 * quel flux, par qui, sur quoi, avec quel résultat, en combien de temps,
 * et l'erreur sinon.
 */
export interface ProcessEventInput {
  /** Flux suivi : "order.created", "payment.attempt", "email.sent"… */
  kind: string;
  status?: ProcessStatus;
  /** Phrase lisible affichée dans le suivi. */
  label?: string | null;
  /** Durée du traitement en millisecondes. */
  durationMs?: number | null;
  actorId?: string | null;
  actorRole?: string | null;
  /** Boutique concernée : le suivi reste scopé au vendeur. */
  boutiqueId?: string | null;
  /** Entité visée : "order", "product", "message", "boutique"… */
  targetType?: string | null;
  targetId?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
  /** Détails libres (montant, lignes rejetées, motif…). */
  context?: Prisma.InputJsonValue;
}

export interface TrackMeta extends Omit<ProcessEventInput, 'kind' | 'status'> {}

/**
 * TrackingService — les métadonnées de PROCESSUS.
 * ---------------------------------------------------------------------------
 * La plateforme fait tourner des flux qu'on ne voit pas : envois d'e-mails,
 * encaissements, changement de statut de commande, publication de produit. Pour
 * chacun, on garde une trace exploitable : c'est ce qui permet de répondre en
 * quelques minutes à « mon import n'a pas marché » ou « mon paiement n'est
 * pas passé », au lieu de deviner.
 *
 * Règle : la traçabilité ne doit JAMAIS casser le flux métier qu'elle
 * observe. `record()` n'échoue jamais ; `track()` restitue l'erreur du flux.
 */
@Injectable()
export class TrackingService {
  private readonly logger = new Logger(TrackingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Enregistre une trace de traitement. Ne lève jamais. */
  async record(input: ProcessEventInput): Promise<void> {
    try {
      await this.prisma.processEvent.create({
        data: {
          kind: input.kind,
          status: input.status ?? ProcessStatus.SUCCESS,
          label: input.label ?? null,
          durationMs: input.durationMs ?? null,
          actorId: input.actorId ?? null,
          actorRole: input.actorRole ?? null,
          boutiqueId: input.boutiqueId ?? null,
          targetType: input.targetType ?? null,
          targetId: input.targetId ?? null,
          errorCode: input.errorCode ?? null,
          errorMessage: input.errorMessage ?? null,
          context: input.context ?? Prisma.JsonNull,
        },
      });
    } catch (error) {
      this.logger.warn(
        `[tracking] trace « ${input.kind} » non enregistrée : ${(error as Error).message}`,
      );
    }
  }

  /**
   * Exécute un traitement et en trace le résultat : succès, échec, durée.
   * L'erreur du traitement est RELANCÉE à l'appelant — la trace ne masque
   * rien, elle s'ajoute.
   */
  async track<T>(
    kind: string,
    meta: TrackMeta,
    fn: () => Promise<T>,
  ): Promise<T> {
    const startedAt = Date.now();
    try {
      const result = await fn();
      await this.record({
        ...meta,
        kind,
        status: ProcessStatus.SUCCESS,
        durationMs: Date.now() - startedAt,
      });
      return result;
    } catch (error) {
      const err = error as Error;
      await this.record({
        ...meta,
        kind,
        status: ProcessStatus.FAILURE,
        durationMs: Date.now() - startedAt,
        errorCode: err.name || 'Error',
        errorMessage: err.message?.slice(0, 500) ?? null,
      });
      throw error;
    }
  }

  /**
   * Journal des traitements, filtrable. C'est la vue « qu'est-ce qui s'est
   * passé, et qu'est-ce qui a échoué ».
   */
  async listEvents(query: {
    kind?: string;
    status?: ProcessStatus;
    boutiqueId?: string;
    targetType?: string;
    since?: Date;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));
    const where: Prisma.ProcessEventWhereInput = {
      ...(query.kind ? { kind: { startsWith: query.kind } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.boutiqueId ? { boutiqueId: query.boutiqueId } : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
      ...(query.since ? { createdAt: { gte: query.since } } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.processEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
          boutique: { select: { id: true, name: true, slug: true } },
        },
      }),
      this.prisma.processEvent.count({ where }),
    ]);

    return {
      items: items.map((e) => ({
        id: e.id,
        kind: e.kind,
        status: e.status,
        label: e.label,
        durationMs: e.durationMs,
        actorName: e.actor?.name ?? null,
        actorRole: e.actorRole ?? e.actor?.role ?? null,
        boutiqueName: e.boutique?.name ?? null,
        boutiqueId: e.boutiqueId,
        targetType: e.targetType,
        targetId: e.targetId,
        errorCode: e.errorCode,
        errorMessage: e.errorMessage,
        context: e.context,
        createdAt: e.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /**
   * Synthèse sur une fenêtre : volume, taux d'échec, durée moyenne, flux en
   * erreur et état de la file d'envoi. C'est le tableau de bord du suivi.
   */
  async summary(hours = 24) {
    const since = new Date(Date.now() - hours * 3600 * 1000);
    const previousSince = new Date(since.getTime() - hours * 3600 * 1000);

    const [current, previous, byKind, failures, outbox] = await Promise.all([
      this.prisma.processEvent.count({ where: { createdAt: { gte: since } } }),
      this.prisma.processEvent.count({
        where: { createdAt: { gte: previousSince, lt: since } },
      }),
      this.prisma.processEvent.groupBy({
        by: ['kind', 'status'],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.processEvent.findMany({
        where: { status: ProcessStatus.FAILURE, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          actor: { select: { name: true } },
          boutique: { select: { name: true } },
        },
      }),
      this.prisma.emailOutbox.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const failuresCount = byKind
      .filter((k) => k.status === ProcessStatus.FAILURE)
      .reduce((sum, k) => sum + k._count._all, 0);

    const durations = await this.prisma.processEvent.findMany({
      where: { createdAt: { gte: since }, durationMs: { not: null } },
      select: { durationMs: true },
    });
    const avgDuration = durations.length
      ? Math.round(
          durations.reduce((s, d) => s + (d.durationMs ?? 0), 0) / durations.length,
        )
      : 0;

    const flows = new Map<
      string,
      { kind: string; success: number; failure: number; pending: number; running: number }
    >();
    for (const entry of byKind) {
      const flow = flows.get(entry.kind) ?? {
        kind: entry.kind,
        success: 0,
        failure: 0,
        pending: 0,
        running: 0,
      };
      if (entry.status === ProcessStatus.SUCCESS) flow.success += entry._count._all;
      if (entry.status === ProcessStatus.FAILURE) flow.failure += entry._count._all;
      if (entry.status === ProcessStatus.PENDING) flow.pending += entry._count._all;
      if (entry.status === ProcessStatus.RUNNING) flow.running += entry._count._all;
      flows.set(entry.kind, flow);
    }

    return {
      windowHours: hours,
      total: current,
      previousTotal: previous,
      failures: failuresCount,
      successRate: current ? Math.round(((current - failuresCount) / current) * 100) : 100,
      avgDurationMs: avgDuration,
      flows: [...flows.values()].sort((a, b) => b.failure - a.failure || b.success - a.success),
      recentFailures: failures.map((f) => ({
        id: f.id,
        kind: f.kind,
        label: f.label,
        errorCode: f.errorCode,
        errorMessage: f.errorMessage,
        actorName: f.actor?.name ?? null,
        boutiqueName: f.boutique?.name ?? null,
        createdAt: f.createdAt,
      })),
      emailQueue: outbox.map((o) => ({ status: o.status, count: o._count._all })),
    };
  }
}
