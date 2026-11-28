"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { cn, formatCurrency } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Modal } from "@/components/dashboard/ui/Modal";
import { VoucherButton } from "@/components/receipts/VoucherButton";

type WithdrawalRow = {
  id: string;
  boutiqueId: string;
  boutiqueName: string;
  sellerName: string;
  sellerEmail: string;
  amount: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  executionStatus: string;
  externalExecutionConfirmed: boolean;
  paymentInfo: string | null;
  createdAt: string;
  processedAt: string | null;
  decisions: Array<{
    id: string;
    action: string;
    details: { reason?: string } | null;
    createdAt: string;
    admin?: { name: string | null; email: string | null };
  }>;
};

type WithdrawalDetail = {
  id: string;
  boutiqueName: string;
  seller: { name: string | null; email: string; phone: string | null };
  amount: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  executionStatus: string;
  externalExecutionConfirmed: boolean;
  paymentInfo: string | null;
  createdAt: string;
  wallet: {
    balance: number;
    heldAmount: number;
    availableToWithdraw: number;
    pendingWithdrawals: number;
    journalReconciled: boolean;
  };
  decisions: Array<{
    id: string;
    action: string;
    details: { reason?: string } | null;
    createdAt: string;
    admin?: { name: string | null; email: string | null };
  }>;
};

const STATUS_BADGE: Record<string, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-800",
  APPROVED: "border-blue-200 bg-blue-50 text-blue-800",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
};

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Demandé (en attente)",
  APPROVED: "Approuvé (non exécuté)",
  REJECTED: "Rejeté",
};

const EXECUTION_LABEL: Record<string, string> = {
  PENDING_ADMIN_DECISION: "En attente de décision admin",
  AWAITING_EXTERNAL_EXECUTION: "Approuvé (en attente d'exécution externe non confirmée)",
  REJECTED_FUNDS_RELEASED: "Rejeté (fonds restitués au solde interne)",
};

export default function AdminWithdrawalsPage() {
  const [rows, setRows] = useState<WithdrawalRow[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<WithdrawalDetail | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDecision, setConfirmDecision] = useState<"APPROVE" | "REJECT" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (statusFilter) params.set("status", statusFilter);
      const data = await apiFetch<WithdrawalRow[]>(`/admin/withdrawals?${params.toString()}`);
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger les demandes de retrait.");
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    return {
      total: rows.length,
      pending: rows.filter((r) => r.status === "PENDING").length,
      approved: rows.filter((r) => r.status === "APPROVED").length,
      rejected: rows.filter((r) => r.status === "REJECTED").length,
    };
  }, [rows]);

  const inspect = async (id: string) => {
    setError("");
    try {
      const detail = await apiFetch<WithdrawalDetail>(`/admin/withdrawals/${encodeURIComponent(id)}`);
      setSelected(detail);
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger le détail du retrait.");
    }
  };

  const decide = async (action: "APPROVE" | "REJECT") => {
    if (!selected || reason.trim().length < 3 || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/admin/withdrawals/${encodeURIComponent(selected.id)}/decide`, {
        method: "PATCH",
        body: JSON.stringify({ action, reason: reason.trim() }),
      });
      setConfirmDecision(null);
      await load();
      await inspect(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action refusée.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Finances & Contrôle"
        title="Retraits vendeurs"
        description="Une approbation administrative valide l'éligibilité interne mais ne confirme jamais l'exécution externe du virement."
      />

      {/* Indicateurs dérivés des demandes réelles */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardCard className="p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-800">
            En attente de décision
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-amber-700">{stats.pending}</p>
        </DashboardCard>
        <DashboardCard className="p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-blue-800">
            Approuvés (exécution externe non confirmée)
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-blue-700">{stats.approved}</p>
        </DashboardCard>
        <DashboardCard className="p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-red-700">
            Rejetés
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-red-700">{stats.rejected}</p>
        </DashboardCard>
        <DashboardCard className="p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
            Total affiché
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-ink-950">{stats.total}</p>
        </DashboardCard>
      </div>

      {/* Filtres */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher boutique, vendeur ou ID…"
          aria-label="Rechercher une demande de retrait"
          className="zenn-focus-ring min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs text-ink-950"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filtrer par statut de retrait"
          className="zenn-focus-ring rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink-950"
        >
          <option value="">Tous les statuts</option>
          <option value="PENDING">Demandé (en attente)</option>
          <option value="APPROVED">Approuvé (exécution externe non confirmée)</option>
          <option value="REJECTED">Rejeté</option>
        </select>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-xl bg-midnight-950 px-4 py-2 text-xs font-semibold text-gold-300 transition-colors hover:bg-midnight-800 cursor-pointer"
        >
          Actualiser
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-24 animate-pulse rounded-2xl border border-line bg-surface" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <DashboardCard>
              <EmptyState
                icon="wallet"
                title="Aucune demande trouvée"
                description="Aucune demande de retrait ne correspond aux filtres actifs."
              />
            </DashboardCard>
          ) : (
            rows.map((row) => (
              <DashboardCard key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-ink-950">{row.boutiqueName}</span>
                    <span className={cn("rounded-full border px-2.5 py-0.5 text-[10px] font-semibold", STATUS_BADGE[row.status] ?? "")}>
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                  </div>
                  <p className="text-xs text-ink-500">
                    {row.sellerName} ({row.sellerEmail})
                  </p>
                  <p className="text-[11px] text-ink-500">
                    {new Date(row.createdAt).toLocaleString("fr-FR")} ·{" "}
                    {row.externalExecutionConfirmed
                      ? "Exécution externe confirmée"
                      : EXECUTION_LABEL[row.executionStatus] ?? row.executionStatus}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-bold text-ink-950">{formatCurrency(row.amount)}</span>
                  <button
                    type="button"
                    onClick={() => void inspect(row.id)}
                    className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-800 transition-colors hover:border-gold-mid hover:text-gold-strong cursor-pointer"
                  >
                    Examiner
                  </button>
                </div>
              </DashboardCard>
            ))
          )}
        </div>

        <DashboardCard className="space-y-4 p-5 lg:self-start">
          {!selected ? (
            <p className="text-xs text-ink-500">
              Sélectionnez une demande dans la liste pour vérifier les soldes réels de la boutique et statuer.
            </p>
          ) : (
            <>
              <div>
                <h2 className="font-display text-base font-bold text-ink-950">{selected.boutiqueName}</h2>
                <p className="mt-0.5 text-xs text-ink-500">
                  {selected.seller.name ?? selected.seller.email} · {selected.paymentInfo ?? "—"}
                </p>
              </div>
              <div className="space-y-1.5 rounded-xl border border-line bg-ink-50/50 p-3.5 text-xs">
                <p>Montant demandé : <strong>{formatCurrency(selected.amount)}</strong></p>
                <p>Solde interne : <strong>{formatCurrency(selected.wallet.balance)}</strong></p>
                <p>Fonds bloqués (48 h / litiges) : <strong>{formatCurrency(selected.wallet.heldAmount)}</strong></p>
                <p>Disponible au retrait : <strong>{formatCurrency(selected.wallet.availableToWithdraw)}</strong></p>
                <p>
                  Rapprochement journal :{" "}
                  <strong className={selected.wallet.journalReconciled ? "text-emerald-700" : "text-red-700"}>
                    {selected.wallet.journalReconciled ? "OK" : "Écart détecté"}
                  </strong>
                </p>
              </div>
              {selected.status === "PENDING" ? (
                <div className="space-y-3">
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Justification obligatoire (min. 3 caractères)…"
                    rows={3}
                    aria-label="Justification de la décision"
                    className="zenn-focus-ring w-full rounded-xl border border-line bg-surface p-2.5 text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || reason.trim().length < 3 || !selected.wallet.journalReconciled}
                      onClick={() => setConfirmDecision("APPROVE")}
                      className="flex-1 rounded-xl bg-midnight-950 px-3 py-2 text-xs font-semibold text-gold-300 disabled:opacity-50 cursor-pointer"
                    >
                      Approuver (interne)
                    </button>
                    <button
                      type="button"
                      disabled={busy || reason.trim().length < 3}
                      onClick={() => setConfirmDecision("REJECT")}
                      className="flex-1 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50 cursor-pointer"
                    >
                      Rejeter &amp; libérer
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="rounded-xl border border-line bg-ink-50/40 p-3 text-xs text-ink-700">
                    {selected.externalExecutionConfirmed
                      ? "Exécution externe confirmée"
                      : EXECUTION_LABEL[selected.executionStatus] ?? selected.executionStatus}
                  </p>
                  {selected.status === "APPROVED" && (
                    <VoucherButton
                      kind="withdrawal"
                      targetId={selected.id}
                      label="Télécharger le justificatif PDF"
                    />
                  )}
                </div>
              )}
              {selected.decisions.length > 0 && (
                <div className="space-y-2 border-t border-line pt-3">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                    Historique des décisions
                  </p>
                  {selected.decisions.map((d) => (
                    <div key={d.id} className="text-xs text-ink-600">
                      <strong>{d.action}</strong> par {d.admin?.name ?? d.admin?.email ?? "Admin"} — {d.details?.reason ?? "—"}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </DashboardCard>
      </div>

      {/* Confirmation explicite avant décision financière */}
      <Modal
        open={Boolean(confirmDecision && selected)}
        onClose={() => setConfirmDecision(null)}
        title={confirmDecision === "APPROVE" ? "Confirmer l'approbation interne" : "Confirmer le rejet du retrait"}
        subtitle={selected ? `${selected.boutiqueName} · ${formatCurrency(selected.amount)}` : undefined}
        size="md"
      >
        {selected && confirmDecision && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-ink-700">
              {confirmDecision === "APPROVE"
                ? "Cette action approuve l'éligibilité interne de la demande. Elle ne confirme pas l'exécution du virement externe chez le prestataire."
                : "Cette action rejette la demande et libère le montant réservé vers le solde interne de la boutique."}
            </p>
            <div className="rounded-xl border border-line bg-ink-50/60 p-3 text-xs text-ink-800">
              <strong>Justification :</strong> {reason.trim()}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDecision(null)}
                className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink-700 hover:bg-ink-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void decide(confirmDecision)}
                className={cn(
                  "rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50",
                  confirmDecision === "APPROVE"
                    ? "bg-midnight-950 text-gold-300"
                    : "bg-red-600 text-white"
                )}
              >
                Confirmer
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
