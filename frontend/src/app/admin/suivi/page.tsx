"use client";

import { useCallback, useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { serviceDownMessage } from "@/lib/api/errorMessages";
import { useAsyncResource } from "@/hooks/useAsyncResource";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Icon } from "@/components/dashboard/icons";
import { cn, timeAgo } from "@/lib/utils";

/**
 * Suivi des traitements — la réponse à « qu'est-ce qui s'est passé ? ».
 * ---------------------------------------------------------------------------
 * La plateforme exécute des flux qu'on ne voit pas : envois d'e-mails,
 * encaissements, commandes, publication de produits. Chacun laisse une trace.
 * Cet écran n'affiche pas des métadonnées : il répond à des questions
 * d'exploitation — qu'est-ce qui a échoué, depuis quand, pour quelle boutique,
 * avec quelle erreur.
 */

type ProcessStatus = "SUCCESS" | "FAILURE" | "PENDING" | "RUNNING";

type ProcessEventItem = {
  id: string;
  kind: string;
  status: ProcessStatus;
  label: string | null;
  durationMs: number | null;
  actorName: string | null;
  actorRole: string | null;
  boutiqueName: string | null;
  targetType: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
};

type ProcessEventPage = {
  items: ProcessEventItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type TrackingSummary = {
  windowHours: number;
  total: number;
  previousTotal: number;
  failures: number;
  successRate: number;
  avgDurationMs: number;
  flows: Array<{
    kind: string;
    success: number;
    failure: number;
    pending: number;
    running: number;
  }>;
  recentFailures: Array<{
    id: string;
    kind: string;
    label: string | null;
    errorCode: string | null;
    errorMessage: string | null;
    actorName: string | null;
    boutiqueName: string | null;
    createdAt: string;
  }>;
  emailQueue: Array<{ status: string; count: number }>;
};

const WINDOWS = [
  { value: 1, label: "1 h" },
  { value: 24, label: "24 h" },
  { value: 168, label: "7 j" },
  { value: 720, label: "30 j" },
];

const STATUS_TABS: Array<{ value: ProcessStatus | "all"; label: string }> = [
  { value: "all", label: "Tous" },
  { value: "FAILURE", label: "Échecs" },
  { value: "SUCCESS", label: "Réussis" },
];

/**
 * Message d'erreur actionnable. Le cas le plus fréquent n'est pas une panne :
 * c'est l'API Nest qui recompile après une modification (~1 min 30), le temps
 * que le serveur redevienne joignable. Le message le dit, pour que l'utilisateur
 * sache qu'il suffit de patienter — la page réessaie toute seule.
 */

export default function SuiviPage() {
  const [hours, setHours] = useState(24);
  const [status, setStatus] = useState<ProcessStatus | "all">("all");
  const [page, setPage] = useState(1);

  /**
   * Une seule requête logique : le résumé + la page courante du journal.
   * `useAsyncResource` gère le chargement, les erreurs **et** la reprise
   * automatique quand l'API redémarre.
   */
  const fetcher = useCallback(async () => {
    const [summary, events] = await Promise.all([
      apiFetch<TrackingSummary>(`/admin/tracking/summary?hours=${hours}`),
      apiFetch<ProcessEventPage>(
        `/admin/tracking/events?hours=${hours}&page=${page}&limit=25${
          status !== "all" ? `&status=${status}` : ""
        }`,
      ),
    ]);
    return { summary, events };
  }, [hours, status, page]);

  const { data, loading, error, refresh, down, retryIn } = useAsyncResource(
    fetcher,
    serviceDownMessage(),
  );

  const summary = data?.summary ?? null;
  const events = data?.events ?? null;

  const delta = summary
    ? summary.total - summary.previousTotal
    : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Pilotage"
        title="Suivi des traitements"
        description="Ce qui s'est passé sur la plateforme : commandes, paiements, envois, publications. Les échecs remontent en premier."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
              {WINDOWS.map((w) => (
                <button
                  key={w.value}
                  onClick={() => {
                    setHours(w.value);
                    setPage(1);
                  }}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] transition-colors",
                    hours === w.value
                      ? "bg-blue-700 font-semibold text-white"
                      : "text-ink-600 hover:text-ink-950",
                  )}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => void refresh()}
              className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink-700 shadow-sm transition-all hover:border-gold-mid hover:text-gold-strong active:scale-95"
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
          {down && retryIn !== null && (
            <span className="shrink-0 rounded-lg bg-white/70 px-2.5 py-1 font-mono text-[11px] text-red-700">
              Nouvelle tentative dans {retryIn} s
            </span>
          )}
          <button
            onClick={() => void refresh()}
            className="flex shrink-0 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:border-red-300 hover:bg-red-100"
          >
            <Icon name="refresh" size={12} /> Réessayer
          </button>
        </div>
      )}

      {/* Indicateurs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardCard className="p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Traitements
          </p>
          <p className="mt-1 font-mono text-3xl font-bold text-ink-950">
            {summary?.total ?? "—"}
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-[11px]",
              delta >= 0 ? "text-emerald-600" : "text-terracotta",
            )}
          >
            {delta >= 0 ? "+" : ""}
            {delta} vs période précédente
          </p>
        </DashboardCard>
        <DashboardCard className="p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Taux de réussite
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-3xl font-bold",
              (summary?.successRate ?? 100) >= 95
                ? "text-emerald-600"
                : (summary?.successRate ?? 100) >= 80
                  ? "text-amber-600"
                  : "text-terracotta",
            )}
          >
            {summary ? `${summary.successRate}%` : "—"}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-400">
            sur les {WINDOWS.find((w) => w.value === hours)?.label}
          </p>
        </DashboardCard>
        <DashboardCard className="p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Échecs
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-3xl font-bold",
              (summary?.failures ?? 0) > 0 ? "text-terracotta" : "text-ink-950",
            )}
          >
            {summary?.failures ?? "—"}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-400">
            à traiter en priorité
          </p>
        </DashboardCard>
        <DashboardCard className="p-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Durée moyenne
          </p>
          <p className="mt-1 font-mono text-3xl font-bold text-ink-950">
            {summary ? `${summary.avgDurationMs} ms` : "—"}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-400">
            file d&apos;envois :{" "}
            {summary?.emailQueue
              .map((q) => `${q.count} ${q.status.toLowerCase()}`)
              .join(" · ") || "—"}
          </p>
        </DashboardCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Journal des traitements */}
        <DashboardCard className="overflow-hidden">
          <CardHeader
            title="Journal des traitements"
            subtitle="Chaque flux laisse une trace : ce qui a réussi, ce qui a échoué, et en combien de temps."
            action={
              <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
                {STATUS_TABS.map((t) => (
                  <button
                    key={t.value}
                    onClick={() => {
                      setStatus(t.value);
                      setPage(1);
                    }}
                    className={cn(
                      "cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] transition-colors",
                      status === t.value
                        ? "bg-blue-700 font-semibold text-white"
                        : "text-ink-600 hover:text-ink-950",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            }
          />
          <div className="border-t border-line/70">
            {loading && !events ? (
              <div className="h-64 animate-pulse rounded-b-2xl bg-ink-50/40" />
            ) : !events?.items.length ? (
              <div className="p-5">
                <EmptyState
                  icon="clock"
                  title="Aucun traitement sur la période"
                  description="Les traces apparaissent ici dès qu'un flux est exécuté : commande, paiement, envoi d'e-mail, publication de produit."
                />
              </div>
            ) : (
              <ul className="divide-y divide-line/70">
                {events.items.map((event) => (
                  <li
                    key={event.id}
                    className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-ink-50/40"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
                        event.status === "FAILURE"
                          ? "bg-red-50 text-red-600"
                          : event.status === "SUCCESS"
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-ink-50 text-ink-500",
                      )}
                    >
                      <Icon
                        name={
                          event.status === "FAILURE"
                            ? "alert"
                            : event.status === "SUCCESS"
                              ? "checkCircle"
                              : "clock"
                        }
                        size={13}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-mono text-[11px] font-semibold text-ink-900">
                          {event.kind}
                        </span>
                        {event.boutiqueName && (
                          <span className="font-mono text-[10px] text-ink-400">
                            {event.boutiqueName}
                          </span>
                        )}
                      </div>
                      {event.label && (
                        <p className="truncate text-xs text-ink-700">{event.label}</p>
                      )}
                      {event.errorMessage && (
                        <p className="mt-0.5 truncate text-[11px] text-red-600">
                          {event.errorCode ? `${event.errorCode} — ` : ""}
                          {event.errorMessage}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-[10px] text-ink-400">
                        {timeAgo(event.createdAt)}
                      </p>
                      {event.durationMs !== null && (
                        <p className="font-mono text-[10px] text-ink-400">
                          {event.durationMs} ms
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {events && events.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-line/70 px-5 py-3">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="rounded-lg border border-line px-3 py-1.5 font-mono text-[11px] text-ink-600 disabled:opacity-40"
                >
                  Précédent
                </button>
                <span className="font-mono text-[11px] text-ink-400">
                  {events.total} traitement{events.total > 1 ? "s" : ""} · page{" "}
                  {events.page}/{events.totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= events.totalPages}
                  className="rounded-lg border border-line px-3 py-1.5 font-mono text-[11px] text-ink-600 disabled:opacity-40"
                >
                  Suivant
                </button>
              </div>
            )}
          </div>
        </DashboardCard>

        {/* Flux en erreur + répartition par flux */}
        <div className="flex flex-col gap-6">
          <DashboardCard className="overflow-hidden">
            <CardHeader
              title="Derniers échecs"
              subtitle="Ce qui n'a pas abouti"
            />
            <div className="border-t border-line/70">
              {!summary?.recentFailures.length ? (
                <p className="px-5 py-6 text-center text-xs text-ink-400">
                  Aucun échec sur la période.
                </p>
              ) : (
                <ul className="divide-y divide-line/70">
                  {summary.recentFailures.slice(0, 8).map((failure) => (
                    <li key={failure.id} className="px-5 py-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-ink-900">
                          {failure.kind}
                        </span>
                        <span className="font-mono text-[10px] text-ink-400">
                          {timeAgo(failure.createdAt)}
                        </span>
                      </div>
                      {failure.label && (
                        <p className="truncate text-xs text-ink-700">{failure.label}</p>
                      )}
                      {failure.errorMessage && (
                        <p className="mt-0.5 text-[11px] text-red-600">
                          {failure.errorCode ? `${failure.errorCode} — ` : ""}
                          {failure.errorMessage}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </DashboardCard>

          <DashboardCard className="overflow-hidden">
            <CardHeader title="Flux surveillés" subtitle="Volume par traitement" />
            <div className="border-t border-line/70">
              {!summary?.flows.length ? (
                <p className="px-5 py-6 text-center text-xs text-ink-400">
                  Aucun flux enregistré sur la période.
                </p>
              ) : (
                <ul className="divide-y divide-line/70">
                  {summary.flows.map((flow) => {
                    const total =
                      flow.success + flow.failure + flow.pending + flow.running;
                    const failureRate = total
                      ? Math.round((flow.failure / total) * 100)
                      : 0;
                    return (
                      <li key={flow.kind} className="px-5 py-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-[11px] font-semibold text-ink-900">
                            {flow.kind}
                          </span>
                          <span className="font-mono text-[10px] text-ink-400">
                            {total}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
                          <div className="flex h-full">
                            <div
                              className="bg-emerald-500"
                              style={{ width: `${(flow.success / total) * 100}%` }}
                            />
                            <div
                              className="bg-red-500"
                              style={{ width: `${(flow.failure / total) * 100}%` }}
                            />
                          </div>
                        </div>
                        {flow.failure > 0 && (
                          <p className="mt-1 font-mono text-[10px] text-red-600">
                            {failureRate}% en échec ({flow.failure})
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </DashboardCard>
        </div>
      </div>
    </div>
  );
}
