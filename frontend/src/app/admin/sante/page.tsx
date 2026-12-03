"use client";

import { useState } from "react";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Icon } from "@/components/dashboard/icons";
import { cn, timeAgo } from "@/lib/utils";
import { useAdminMonitoring, useAdminErrors, resolveError } from "@/hooks/useAdminMonitoring";

/**
 * Santé de la plateforme — supervision côté administration.
 * ---------------------------------------------------------------------------
 * Cet écran ne montre pas des métadonnées : il répond à des questions
 * d'exploitation.
 *
 *   1. « Est-ce que ça marche ? » — erreurs en cours, workers vivants,
 *      base de données joignable.
 *   2. « Qu'est-ce qui attend une intervention ? » — files d'attente qui
 *      grossissent : e-mails à envoyer, retraits à payer, KYC à traiter,
 *      litiges à trancher.
 *   3. « Qu'est-ce qui a cassé ? » — les erreurs signalées, avec leur
 *      compteur d'occurrences, jusqu'à ce qu'on les marque comme traitées.
 *
 * Les erreurs remontent de deux côtés : le serveur (filtre global
 * d'exceptions) et le navigateur (`window.onerror`, promesses rejetées).
 */

const WORKER_LABELS: Record<string, string> = {
  "email-outbox": "Envoi des e-mails",
  settlement: "Règlement des ventes",
  "kyc-retention": "Rétention des pièces KYC",
};

function StatCard({
  label,
  value,
  hint,
  tone = "ink",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "ink" | "ok" | "warn" | "bad";
}) {
  return (
    <DashboardCard className="p-5">
      <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">{label}</p>
      <p
        className={cn(
          "mt-1 font-mono text-3xl font-bold",
          tone === "ok" && "text-emerald-600",
          tone === "warn" && "text-amber-600",
          tone === "bad" && "text-terracotta",
          tone === "ink" && "text-ink-950",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1 font-mono text-[11px] text-ink-400">{hint}</p>}
    </DashboardCard>
  );
}

export default function SantePage() {
  const { data, loading, error, refresh, down, retryIn } = useAdminMonitoring();
  const [filtre, setFiltre] = useState<"pending" | "resolved" | "all">("pending");
  const errors = useAdminErrors(filtre);
  const [actionEnCours, setActionEnCours] = useState<string | null>(null);

  const marquerTraitee = async (id: string) => {
    setActionEnCours(id);
    try {
      await resolveError(id);
      await errors.refresh();
    } finally {
      setActionEnCours(null);
    }
  };

  const workers = data?.workers ?? [];
  const workersEnRetard = workers.filter((w) => w.stale).length;
  const backlogs = data?.backlogs;
  const filesQuiGrossissent =
    (backlogs?.emailsFailed ?? 0) +
    (backlogs?.emailsDead ?? 0) +
    (backlogs?.withdrawalsPending ?? 0) +
    (backlogs?.kycToReview ?? 0) +
    (backlogs?.disputesOpen ?? 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Pilotage"
        title="Santé de la plateforme"
        description="Erreurs en cours, traitements qui tournent encore, files d'attente qui attendent. Ce que la plateforme sait d'elle-même."
        actions={
          <>
            {down && retryIn !== null && (
              <span className="rounded-lg bg-red-50 px-3 py-2 font-mono text-[11px] text-red-700">
                Nouvelle tentative dans {retryIn} s
              </span>
            )}
            <button
              onClick={() => void refresh()}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink-700 transition-colors hover:bg-ink-50"
            >
              <Icon name="refresh" size={14} /> Actualiser
            </button>
          </>
        }
      />

      {error && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <Icon name="alert" size={16} className="shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button
            onClick={() => void refresh()}
            className="shrink-0 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* ── État général ── */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Erreurs (24 h)"
          value={data?.errors.last24h ?? "—"}
          hint={data ? `${data.errors.last7d} sur 7 jours` : undefined}
          tone={data && data.errors.last24h > 0 ? "warn" : "ok"}
        />
        <StatCard
          label="À traiter"
          value={data?.errors.unresolved ?? "—"}
          hint="erreurs non traitées"
          tone={data && data.errors.unresolved > 0 ? "bad" : "ok"}
        />
        <StatCard
          label="Traitements"
          value={workers.length ? `${workers.length - workersEnRetard}/${workers.length}` : "—"}
          hint={workersEnRetard > 0 ? `${workersEnRetard} sans battement` : "tous vivants"}
          tone={workersEnRetard > 0 ? "bad" : "ok"}
        />
        <StatCard
          label="Base de données"
          value={data ? `${data.database.latencyMs} ms` : "—"}
          hint={data ? `en service depuis ${Math.round((data.uptimeSeconds ?? 0) / 60)} min` : undefined}
          tone={data?.database.up ? "ok" : "bad"}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* ── Workers ── */}
        <DashboardCard className="overflow-hidden">
          <CardHeader
            title="Traitements en arrière-plan"
            subtitle="Chaque traitement écrit son battement de cœur : un silence prolonged veut dire qu'il est bloqué."
          />
          <div className="border-t border-line/70">
            {workers.length === 0 ? (
              <EmptyState
                icon="zap"
                title="Aucun traitement enregistré"
                description="Les battements de cœur apparaissent dès que le premier cycle d'un worker est terminé."
              />
            ) : (
              <ul className="divide-y divide-line/60">
                {workers.map((worker) => (
                  <li key={worker.worker} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-950">
                        {WORKER_LABELS[worker.worker] ?? worker.worker}
                      </p>
                      <p className="font-mono text-[11px] text-ink-400">
                        dernier cycle {timeAgo(worker.lastBeatAt)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-lg px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider",
                        worker.stale
                          ? "bg-red-50 text-red-700"
                          : "bg-emerald-50 text-emerald-700",
                      )}
                    >
                      {worker.stale ? "bloqué" : "vivant"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DashboardCard>

        {/* ── Files d'attente ── */}
        <DashboardCard className="overflow-hidden">
          <CardHeader
            title="Ce qui attend une action"
            subtitle="Une file qui grossit est une action qui n'a pas eu lieu."
          />
          <div className="border-t border-line/70">
            {!backlogs ? (
              <EmptyState icon="inbox" title="Aucune donnée" description="Chargement des compteurs…" />
            ) : (
              <ul className="divide-y divide-line/60">
                {[
                  { label: "E-mails à envoyer", value: backlogs.emailsPending, alert: false },
                  { label: "E-mails en échec", value: backlogs.emailsFailed, alert: backlogs.emailsFailed > 0 },
                  { label: "E-mails abandonnés", value: backlogs.emailsDead, alert: backlogs.emailsDead > 0 },
                  { label: "Commandes non payées", value: backlogs.ordersUnpaid, alert: false },
                  { label: "Commandes en cours", value: backlogs.ordersInProgress, alert: false },
                  { label: "Retraits à payer", value: backlogs.withdrawalsPending, alert: backlogs.withdrawalsPending > 0 },
                  { label: "KYC à traiter", value: backlogs.kycToReview, alert: backlogs.kycToReview > 0 },
                  { label: "Litiges ouverts", value: backlogs.disputesOpen, alert: backlogs.disputesOpen > 0 },
                ].map((row) => (
                  <li key={row.label} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <span className="text-sm text-ink-700">{row.label}</span>
                    <span
                      className={cn(
                        "font-mono text-sm font-bold",
                        row.alert && row.value > 0 ? "text-terracotta" : "text-ink-950",
                      )}
                    >
                      {row.value}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DashboardCard>
      </div>

      {/* ── Erreurs signalées ── */}
      <DashboardCard className="overflow-hidden">
        <CardHeader
          title="Erreurs signalées"
          subtitle="Serveur et navigateur. Les occurrences d'une même erreur sont regroupées sous une signature."
          action={
            <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
              {(
                [
                  { value: "pending", label: "À traiter" },
                  { value: "resolved", label: "Traitées" },
                  { value: "all", label: "Toutes" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => setFiltre(tab.value)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    filtre === tab.value
                      ? "bg-midnight-950 text-gold-300"
                      : "text-ink-500 hover:bg-ink-50 hover:text-ink-950",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        />
        <div className="border-t border-line/70">
          {errors.loading && !errors.data ? (
            <EmptyState icon="clock" title="Chargement…" description="Lecture des erreurs signalées." />
          ) : !errors.data?.items.length ? (
            <EmptyState
              icon="check"
              title="Aucune erreur à ce filtre"
              description="Les erreurs remontées par le serveur et le navigateur s'affichent ici."
            />
          ) : (
            <ul className="divide-y divide-line/60">
              {errors.data.items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-950">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider",
                          item.kind === "server" ? "bg-ink-100 text-ink-600" : "bg-amber-50 text-amber-700",
                        )}
                      >
                        {item.kind === "server" ? "serveur" : "navigateur"}
                      </span>
                      <span className="font-mono text-[11px] text-ink-400">{item.source}</span>
                      {item.occurrences > 1 && (
                        <span className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-700">
                          ×{item.occurrences}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 break-words text-sm text-ink-700">{item.message}</p>
                    <p className="mt-1 font-mono text-[11px] text-ink-400">
                      vu {timeAgo(item.lastSeenAt)}
                      {item.resolvedAt ? ` · traité par ${item.resolvedBy}` : ""}
                    </p>
                  </div>
                  {!item.resolvedAt && (
                    <button
                      onClick={() => void marquerTraitee(item.id)}
                      disabled={actionEnCours === item.id}
                      className="shrink-0 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-50 disabled:opacity-50"
                    >
                      {actionEnCours === item.id ? "…" : "Marquer traitée"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DashboardCard>

      {filesQuiGrossissent > 0 && (
        <p className="text-xs text-ink-400">
          {filesQuiGrossissent} élément(s) attendent une action. Le détail par écran :{" "}
          <span className="font-semibold text-ink-600">Retraits vendeurs</span>,{" "}
          <span className="font-semibold text-ink-600">Vérifications KYC</span>,{" "}
          <span className="font-semibold text-ink-600">Litiges livraison</span>.
        </p>
      )}
    </div>
  );
}
