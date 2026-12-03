"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { useAdminOverview } from "@/hooks/useAdminOverview";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Icon } from "@/components/dashboard/icons";
import { cn } from "@/lib/utils";

/**
 * Journal d'activité de la plateforme — le « qui a fait quoi, quand ».
 * ---------------------------------------------------------------------------
 * Un seul fil, trois sources :
 *  - les décisions de l'administration ;
 *  - les modifications faites par les vendeurs sur leurs fiches (prix, stock,
 *    attributs, métadonnées libres) ;
 *  - les traitements qui ont échoué.
 *
 * C'est le suivi rigoureux : on ne demande plus au vendeur « tu as changé
 * quoi ? », on le montre.
 */

type FeedSource = "admin" | "seller" | "process" | "all";

type FeedItem = {
  id: string;
  source: FeedSource;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetLabel: string | null;
  boutiqueName: string | null;
  details: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
};

type FeedPage = {
  items: FeedItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

const SOURCE_TABS: Array<{ value: FeedSource; label: string }> = [
  { value: "all", label: "Tout" },
  { value: "admin", label: "Administration" },
  { value: "seller", label: "Vendeurs" },
  { value: "process", label: "Échecs" },
];

const SOURCE_STYLE: Record<FeedSource, { chip: string; label: string }> = {
  all: { chip: "bg-ink-50 text-ink-600", label: "Activité" },
  admin: { chip: "bg-blue-50 text-blue-700", label: "Administration" },
  seller: { chip: "bg-gold-wash text-gold-strong", label: "Vendeur" },
  process: { chip: "bg-red-50 text-red-700", label: "Échec" },
};

export default function ActivitePage() {
  const [feed, setFeed] = useState<FeedPage | null>(null);
  const [q, setQ] = useState("");
  const [source, setSource] = useState<FeedSource>("all");
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "50",
        source,
      });
      if (q.trim()) params.set("q", q.trim());
      const res = await apiFetch<FeedPage>(`/admin/activity-feed?${params.toString()}`);
      setFeed(res);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger le journal");
    }
  }, [page, q, source]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const exportCsv = () => {
    if (!feed?.items.length) return;
    const headers = "Date,Source,Acteur,Action,Cible,Avant,Après\n";
    const rows = feed.items
      .map((item) =>
        [
          new Date(item.createdAt).toLocaleString("fr-FR"),
          item.source,
          `"${item.actorName}"`,
          `"${item.action}"`,
          `"${item.targetLabel ?? item.targetType}"`,
          `"${item.oldValue ?? ""}"`,
          `"${item.newValue ?? ""}"`,
        ].join(","),
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.setAttribute("href", url);
    a.setAttribute("download", "journal-activite.csv");
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Gouvernance"
        title="Journal d'activité"
        description="Qui a fait quoi, et quand : décisions de l'administration, modifications des vendeurs sur leurs fiches, traitements en échec."
        actions={
          <button
            onClick={exportCsv}
            disabled={!feed?.items.length}
            className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink-700 shadow-sm transition-all hover:border-gold-mid hover:text-gold-strong active:scale-95 disabled:opacity-40"
          >
            <Icon name="download" size={14} /> Exporter CSV
          </button>
        }
      />

      <DashboardCard className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-5 py-4">
          <h2 className="text-base font-semibold text-ink-950">
            Flux d&apos;activité ({feed?.total ?? 0})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
              {SOURCE_TABS.map((tab) => (
                <button
                  key={tab.value}
                  onClick={() => {
                    setSource(tab.value);
                    setPage(1);
                  }}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1 font-mono text-[11px] transition-colors",
                    source === tab.value
                      ? "bg-blue-700 font-semibold text-white"
                      : "text-ink-600 hover:text-ink-950",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher un produit, un prix, une erreur…"
              className="rounded-lg border border-line px-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 border-b border-line/70 bg-red-50 px-5 py-3 text-sm font-medium text-red-700">
            <Icon name="alert" size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!feed?.items.length ? (
          <div className="p-5">
            <EmptyState
              icon="clock"
              title="Aucune activité"
              description="Le flux se remplit au fil de l'eau : décisions administratives, modifications des fiches produits par les vendeurs, traitements en échec."
            />
          </div>
        ) : (
          <ul className="divide-y divide-line/70">
            {feed.items.map((item) => {
              const style = SOURCE_STYLE[item.source];
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 transition-colors hover:bg-ink-50/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                          style.chip,
                        )}
                      >
                        {style.label}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-ink-900">
                        {item.action}
                      </span>
                      {item.targetLabel && (
                        <span className="truncate text-xs text-ink-700">
                          {item.targetLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-ink-500">
                      {item.actorName}
                      {item.actorRole ? ` (${item.actorRole})` : ""}
                      {item.boutiqueName ? ` · ${item.boutiqueName}` : ""}
                    </p>
                    {(item.oldValue || item.newValue) && (
                      <p className="mt-1 font-mono text-[11px] text-ink-600">
                        {item.oldValue ? `${item.oldValue} → ` : ""}
                        <span className="font-semibold text-ink-900">
                          {item.newValue ?? "—"}
                        </span>
                      </p>
                    )}
                    {item.source === "process" && item.details && (
                      <p className="mt-1 text-[11px] text-red-600">{item.details}</p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-ink-400">
                    {new Date(item.createdAt).toLocaleString("fr-FR")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {feed && feed.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-line/70 px-5 py-3 text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border border-line px-2.5 py-1 disabled:opacity-40"
            >
              Précédent
            </button>
            <span>
              Page {feed.page} / {feed.totalPages}
            </span>
            <button
              type="button"
              disabled={page >= feed.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-line px-2.5 py-1 disabled:opacity-40"
            >
              Suivant
            </button>
          </div>
        )}
      </DashboardCard>
    </div>
  );
}
