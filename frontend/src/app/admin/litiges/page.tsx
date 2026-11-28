"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { formatCurrency, cn } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Modal } from "@/components/dashboard/ui/Modal";

type DisputeRow = {
  id: string;
  reference: string;
  disputeScope: string;
  status: string;
  reason: string;
  createdAt: string;
  order: { id: string; reference: string; total: string | number; status: string };
  boutique: { id: string; name: string };
  shipment: { id: string; status: string } | null;
};

type ResolutionType = "RESOLVED_RELEASE_SELLER" | "RESOLVED_REFUND_CLIENT";

function disputeStatusBadge(status: string) {
  if (status === "OPEN") return "border-red-200 bg-red-50 text-red-700";
  if (status === "UNDER_REVIEW") return "border-amber-200 bg-amber-50 text-amber-800";
  if (status === "RESOLVED_RELEASE_SELLER") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "RESOLVED_REFUND_CLIENT") return "border-blue-200 bg-blue-50 text-blue-800";
  return "border-line bg-ink-50 text-ink-700";
}

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDecision, setPendingDecision] = useState<{
    dispute: DisputeRow;
    resolution: ResolutionType;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      setDisputes(await apiFetch<DisputeRow[]>(`/admin/disputes${qs}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger les litiges.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirmResolve = async () => {
    if (!pendingDecision) return;
    const { dispute, resolution } = pendingDecision;
    const resolutionNotes = (notes[dispute.id] ?? "").trim();
    if (resolutionNotes.length < 3 || busyId) return;

    setBusyId(dispute.id);
    setError("");
    try {
      await apiFetch(`/delivery/admin/disputes/${encodeURIComponent(dispute.id)}/resolve`, {
        method: "PATCH",
        body: JSON.stringify({ resolution, resolutionNotes }),
      });
      setPendingDecision(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'arbitrer le litige.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Finances & Litiges"
        title="Litiges de livraison"
        description="Tout litige ouvert maintient les fonds concernés bloqués jusqu'à arbitrage administratif."
        actions={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrer les litiges par statut"
            className="zenn-focus-ring rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink-950"
          >
            <option value="">Tous les statuts</option>
            <option value="OPEN">Ouverts</option>
            <option value="UNDER_REVIEW">En examen</option>
            <option value="RESOLVED_RELEASE_SELLER">Libérés au vendeur</option>
            <option value="RESOLVED_REFUND_CLIENT">Remboursement client</option>
          </select>
        }
      />

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-line bg-surface" />
          ))}
        </div>
      ) : disputes.length === 0 ? (
        <DashboardCard>
          <EmptyState
            icon="shield"
            title="Aucun litige trouvé"
            description="Aucun dossier de litige ne correspond au filtre sélectionné."
          />
        </DashboardCard>
      ) : (
        <div className="space-y-4">
          {disputes.map((d) => {
            const isOpen = d.status === "OPEN" || d.status === "UNDER_REVIEW";
            const noteText = (notes[d.id] ?? "").trim();
            return (
              <DashboardCard key={d.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-base font-bold text-ink-950">
                        Commande #{d.order.reference} · {d.boutique.name}
                      </p>
                      <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold", disputeStatusBadge(d.status))}>
                        {d.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-500">
                      Réf. {d.reference} · Portée : {d.disputeScope} · {new Date(d.createdAt).toLocaleString("fr-FR")}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-ink-950">
                    {formatCurrency(Number(d.order.total) || 0)}
                  </span>
                </div>

                <p className="rounded-xl border border-line/80 bg-ink-50/40 p-3 text-xs leading-relaxed text-ink-800">
                  {d.reason}
                </p>

                {isOpen && (
                  <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
                    <input
                      value={notes[d.id] ?? ""}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                      placeholder="Motif d'arbitrage (min. 3 caractères)…"
                      aria-label={`Motif d'arbitrage pour ${d.reference}`}
                      className="zenn-focus-ring min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === d.id || noteText.length < 3}
                        onClick={() =>
                          setPendingDecision({ dispute: d, resolution: "RESOLVED_RELEASE_SELLER" })
                        }
                        className="rounded-xl bg-midnight-950 px-3.5 py-2 text-xs font-semibold text-gold-300 transition-colors hover:bg-midnight-800 disabled:opacity-50 cursor-pointer"
                      >
                        Libérer au vendeur
                      </button>
                      <button
                        type="button"
                        disabled={busyId === d.id || noteText.length < 3}
                        onClick={() =>
                          setPendingDecision({ dispute: d, resolution: "RESOLVED_REFUND_CLIENT" })
                        }
                        className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                      >
                        Rembourser le client
                      </button>
                    </div>
                  </div>
                )}
              </DashboardCard>
            );
          })}
        </div>
      )}

      {/* Modale de confirmation explicite avant arbitrage financier */}
      <Modal
        open={Boolean(pendingDecision)}
        onClose={() => setPendingDecision(null)}
        title="Confirmer la décision d'arbitrage"
        subtitle={pendingDecision ? `Dossier ${pendingDecision.dispute.reference} · Commande #${pendingDecision.dispute.order.reference}` : undefined}
        size="md"
      >
        {pendingDecision && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-ink-700">
              {pendingDecision.resolution === "RESOLVED_RELEASE_SELLER"
                ? "Vous êtes sur le point de lever le blocage et de libérer les fonds au vendeur."
                : "Vous êtes sur le point d'arbitrer en faveur d'un remboursement client."}
            </p>
            <div className="rounded-xl border border-line bg-ink-50/60 p-3 text-xs text-ink-800">
              <strong>Motif enregistré :</strong> {notes[pendingDecision.dispute.id]}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDecision(null)}
                className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink-700 hover:bg-ink-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => void confirmResolve()}
                className={cn(
                  "rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50",
                  pendingDecision.resolution === "RESOLVED_RELEASE_SELLER"
                    ? "bg-midnight-950 text-gold-300 hover:bg-midnight-800"
                    : "bg-red-600 hover:bg-red-700"
                )}
              >
                Confirmer l&apos;arbitrage
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
