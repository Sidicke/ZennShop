"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Modal } from "@/components/dashboard/ui/Modal";
import { cn } from "@/lib/utils";

interface CertificationRow {
  id: string;
  boutiqueId: string;
  status: string;
  submittedAt: string | null;
  boutique: {
    id: string;
    name: string;
    slug: string;
    city: string | null;
    certificationStatus: string;
    owner: { name: string | null; email: string };
    kycDossier: { status: string } | null;
  };
}

interface CertificationDetail {
  boutique: {
    id: string;
    name: string;
    city: string | null;
    description: string | null;
    certificationStatus: string;
    owner: { name: string | null; email: string; phone: string | null };
    kycDossier: { status: string } | null;
    certificationDossier: { businessSummary: string | null; decisionReason: string | null; revocationReason: string | null } | null;
    certificationDocs: Array<{ id: string; label: string; mimeType: string | null; status: string; storedObjectId: string | null }>;
  };
  criteria: Array<{ key: string; label: string; satisfied: boolean; detail: string }>;
}

export default function AdminCertificationPage() {
  const [rows, setRows] = useState<CertificationRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<CertificationDetail | null>(null);
  const [reason, setReason] = useState("");
  const [confirmAction, setConfirmAction] = useState<"APPROVED" | "REJECTED" | "NEEDS_MORE_INFO" | "REVOKED" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      setRows(await apiFetch<CertificationRow[]>(`/certification/admin/dossiers${qs}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const inspect = async (boutiqueId: string) => {
    setError("");
    try {
      setDetail(await apiFetch<CertificationDetail>(`/certification/admin/boutiques/${encodeURIComponent(boutiqueId)}`));
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger le dossier.");
    }
  };

  const openDoc = async (boutiqueId: string, docId: string) => {
    try {
      const res = await apiFetch<{ url: string }>(
        `/certification/boutiques/${encodeURIComponent(boutiqueId)}/documents/${encodeURIComponent(docId)}/read-url`,
      );
      window.open(res.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Document inaccessible.");
    }
  };

  const decide = async () => {
    if (!detail || !confirmAction || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/certification/admin/boutiques/${encodeURIComponent(detail.boutique.id)}/decision`, {
        method: "PATCH",
        body: JSON.stringify({ decision: confirmAction, reason: reason.trim() || undefined }),
      });
      setConfirmAction(null);
      await load();
      await inspect(detail.boutique.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Décision refusée.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Utilisateurs & Boutiques"
        title="Certifications de boutiques"
        description="File distincte du KYC vendeur : attribue ou révoque le badge public facultatif « Boutique vérifiée ✓ »."
        actions={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrer par statut"
            className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold"
          >
            <option value="">Tous les statuts</option>
            <option value="SUBMITTED">Soumises</option>
            <option value="APPROVED">Certifiées</option>
            <option value="NEEDS_MORE_INFO">Compléments demandés</option>
            <option value="REJECTED">Rejetées</option>
            <option value="REVOKED">Révoquées</option>
          </select>
        }
      />

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {loading ? (
            <p className="text-sm text-ink-500">Chargement…</p>
          ) : rows.length === 0 ? (
            <DashboardCard>
              <EmptyState icon="store" title="Aucune demande" description="Aucun dossier de certification trouvé." />
            </DashboardCard>
          ) : (
            rows.map((r) => (
              <DashboardCard key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-display text-sm font-bold text-ink-950">{r.boutique.name}</p>
                  <p className="text-xs text-ink-500">
                    {r.boutique.owner.name || r.boutique.owner.email} · KYC : {r.boutique.kycDossier?.status ?? "NONE"}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="rounded-full border border-line px-2.5 py-0.5 font-mono text-[10px] font-semibold">
                    {r.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => void inspect(r.boutiqueId)}
                    className="rounded-xl border border-line px-3 py-1.5 text-xs font-semibold hover:border-gold-mid cursor-pointer"
                  >
                    Examiner
                  </button>
                </div>
              </DashboardCard>
            ))
          )}
        </div>

        <DashboardCard className="space-y-4 p-5 lg:self-start">
          {!detail ? (
            <p className="text-xs text-ink-500">Sélectionnez une boutique pour examiner ses critères et justificatifs.</p>
          ) : (
            <>
              <div>
                <h2 className="font-display text-base font-bold text-ink-950">{detail.boutique.name}</h2>
                <p className="text-xs text-ink-500">
                  Statut : <strong>{detail.boutique.certificationStatus}</strong> · KYC :{" "}
                  <strong>{detail.boutique.kycDossier?.status ?? "NONE"}</strong>
                </p>
              </div>

              {detail.boutique.certificationDossier?.businessSummary && (
                <p className="rounded-xl border border-line bg-ink-50/40 p-3 text-xs text-ink-700">
                  {detail.boutique.certificationDossier.businessSummary}
                </p>
              )}

              <div className="space-y-1.5">
                <p className="font-mono text-[10px] font-semibold uppercase text-ink-500">Critères</p>
                {detail.criteria.map((c) => (
                  <div key={c.key} className="flex items-center justify-between text-xs">
                    <span className="text-ink-700">{c.label}</span>
                    <span className={cn("font-mono text-[10px] font-bold", c.satisfied ? "text-emerald-700" : "text-amber-700")}>
                      {c.satisfied ? "OK" : "Manquant"}
                    </span>
                  </div>
                ))}
              </div>

              {detail.boutique.certificationDocs.length > 0 && (
                <div className="space-y-1.5 border-t border-line pt-3">
                  <p className="font-mono text-[10px] font-semibold uppercase text-ink-500">Justificatifs privés</p>
                  {detail.boutique.certificationDocs.map((d) => (
                    <div key={d.id} className="flex items-center justify-between text-xs">
                      <span className="truncate">{d.label}</span>
                      {d.storedObjectId && (
                        <button
                          type="button"
                          onClick={() => void openDoc(detail.boutique.id, d.id)}
                          className="text-xs font-semibold text-gold-strong hover:underline cursor-pointer"
                        >
                          Consulter
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 border-t border-line pt-3">
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Motif (obligatoire pour refus, complément ou révocation)…"
                  className="w-full rounded-xl border border-line p-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction("APPROVED")}
                    className="rounded-xl bg-midnight-950 px-3 py-2 text-xs font-semibold text-gold-300 cursor-pointer"
                  >
                    Certifier
                  </button>
                  <button
                    type="button"
                    disabled={reason.trim().length < 5}
                    onClick={() => setConfirmAction("NEEDS_MORE_INFO")}
                    className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-50 cursor-pointer"
                  >
                    Compléments
                  </button>
                  <button
                    type="button"
                    disabled={reason.trim().length < 5}
                    onClick={() => setConfirmAction("REJECTED")}
                    className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50 cursor-pointer"
                  >
                    Rejeter
                  </button>
                  <button
                    type="button"
                    disabled={reason.trim().length < 5}
                    onClick={() => setConfirmAction("REVOKED")}
                    className="rounded-xl border border-red-400 bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    Révoquer
                  </button>
                </div>
              </div>
            </>
          )}
        </DashboardCard>
      </div>

      <Modal
        open={Boolean(confirmAction && detail)}
        onClose={() => setConfirmAction(null)}
        title={`Confirmer la décision (${confirmAction ?? ""})`}
        subtitle={detail?.boutique.name}
        size="md"
      >
        <p className="text-xs text-ink-700">
          {confirmAction === "REVOKED"
            ? "La révocation retire immédiatement le badge public « Boutique vérifiée ✓ »."
            : confirmAction === "APPROVED"
              ? "La boutique affichera le badge public « Boutique vérifiée ✓ »."
              : `Motif enregistré : ${reason.trim()}`}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmAction(null)}
            className="rounded-xl border border-line px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void decide()}
            className="rounded-xl bg-midnight-950 px-4 py-2 text-xs font-semibold text-gold-300 cursor-pointer disabled:opacity-50"
          >
            Confirmer
          </button>
        </div>
      </Modal>
    </div>
  );
}
