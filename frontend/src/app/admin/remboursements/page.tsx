"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { refundsApi, ApiRefundRequest } from "@/lib/api/refunds";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Icon } from "@/components/dashboard/icons";
import { cn } from "@/lib/utils";

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  PENDING: { label: "Nouveau", className: "border-blue-200 bg-blue-50 text-blue-700" },
  VENDOR_REPLIED: { label: "Réponse vendeur", className: "border-amber-200 bg-amber-50 text-amber-800" },
  REVIEWING: { label: "En examen", className: "border-purple-200 bg-purple-50 text-purple-700" },
  APPROVED: { label: "Approuvé (versement en attente)", className: "border-amber-200 bg-amber-50 text-amber-800" },
  REJECTED: { label: "Rejeté", className: "border-red-200 bg-red-50 text-red-700" },
  COMPLETED: { label: "Clôturé", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
};

const ACTION_REQUIRED_STATUSES = new Set(["PENDING", "VENDOR_REPLIED", "REVIEWING"]);

export default function RefundsPage() {
  const { data: refunds = [], isLoading } = useSWR("adminRefunds", refundsApi.getAdminRequests);
  const [filter, setFilter] = useState<"ALL" | "ACTION_REQUIRED">("ALL");
  const [query, setQuery] = useState("");

  const actionRequiredCount = useMemo(
    () => refunds.filter((r) => ACTION_REQUIRED_STATUSES.has(r.status)).length,
    [refunds]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return refunds.filter((r) => {
      const matchTab = filter === "ALL" || ACTION_REQUIRED_STATUSES.has(r.status);
      const matchQuery =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.order.id.toLowerCase().includes(q) ||
        (r.boutique?.name && r.boutique.name.toLowerCase().includes(q)) ||
        r.client.name.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q);
      return matchTab && matchQuery;
    });
  }, [refunds, filter, query]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Finances & Litiges"
        title="Demandes de remboursement"
        description="Examinez les dossiers clients-vendeurs. Une approbation ne confirme pas l'exécution externe du remboursement."
      />

      <DashboardCard className="overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter("ALL")}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                filter === "ALL"
                  ? "bg-midnight-950 text-gold-300"
                  : "border border-line bg-surface text-ink-600 hover:text-ink-950"
              )}
            >
              Tous les dossiers ({refunds.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("ACTION_REQUIRED")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                filter === "ACTION_REQUIRED"
                  ? "bg-midnight-950 text-gold-300"
                  : "border border-line bg-surface text-ink-600 hover:text-ink-950"
              )}
            >
              <span>Action requise</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                  filter === "ACTION_REQUIRED"
                    ? "bg-gold-400/20 text-gold-300"
                    : "bg-amber-100 text-amber-800"
                )}
              >
                {actionRequiredCount}
              </span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Icon name="search" size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher dossier, client, boutique…"
              aria-label="Rechercher un dossier de remboursement"
              className="zenn-focus-ring w-full rounded-xl border border-line bg-surface py-2 pl-9 pr-3 text-xs text-ink-950"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-ink-500">Chargement des dossiers…</div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon="shield"
              title="Aucun dossier trouvé"
              description="Aucune demande de remboursement ne correspond à ces critères."
            />
          </div>
        ) : (
          <>
            {/* Cartes mobiles */}
            <div className="divide-y divide-line md:hidden">
              {filtered.map((refund: ApiRefundRequest) => {
                const statusInfo = STATUS_CONFIG[refund.status] ?? {
                  label: refund.status,
                  className: "border-line bg-ink-50 text-ink-700",
                };
                return (
                  <div key={refund.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-ink-950">{refund.id.slice(0, 12)}</p>
                        <p className="text-xs text-ink-500">
                          {refund.boutique?.name || "Boutique inconnue"} · {refund.client.name}
                        </p>
                      </div>
                      <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold", statusInfo.className)}>
                        {statusInfo.label}
                      </span>
                    </div>
                    <p className="text-xs text-ink-700">{refund.reason}</p>
                    <Link
                      href={`/admin/remboursements/${refund.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-midnight-950 px-3.5 py-2 text-xs font-semibold text-gold-300"
                    >
                      <Icon name="eye" size={14} />
                      Examiner le dossier
                    </Link>
                  </div>
                );
              })}
            </div>

            {/* Tableau desktop */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs text-ink-700">
                <thead className="border-b border-line bg-ink-50/60 font-mono text-[10px] uppercase tracking-wider text-ink-500">
                  <tr>
                    <th className="px-5 py-3.5">Dossier</th>
                    <th className="px-5 py-3.5">Commande</th>
                    <th className="px-5 py-3.5">Boutique &amp; Client</th>
                    <th className="px-5 py-3.5">Motif</th>
                    <th className="px-5 py-3.5">Statut</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-white">
                  {filtered.map((refund: ApiRefundRequest) => {
                    const statusInfo = STATUS_CONFIG[refund.status] ?? {
                      label: refund.status,
                      className: "border-line bg-ink-50 text-ink-700",
                    };
                    return (
                      <tr key={refund.id} className="transition-colors hover:bg-ink-50/50">
                        <td className="whitespace-nowrap px-5 py-4 font-mono font-semibold text-ink-950">
                          {refund.id}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-ink-600">
                          <Link
                            href={`/admin/orders/${refund.order.id.slice(0, 8).replace("#", "")}`}
                            className="font-mono hover:text-gold-strong hover:underline"
                          >
                            {refund.order.id}
                          </Link>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-ink-950">{refund.boutique?.name || "Boutique inconnue"}</div>
                          <div className="text-[11px] text-ink-500">Client : {refund.client.name}</div>
                        </td>
                        <td className="px-5 py-4 text-ink-600">{refund.reason}</td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold", statusInfo.className)}>
                            {statusInfo.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <Link
                            href={`/admin/remboursements/${refund.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-800 transition-colors hover:border-gold-mid hover:text-gold-strong"
                          >
                            <Icon name="eye" size={14} />
                            Examiner
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </DashboardCard>
    </div>
  );
}
