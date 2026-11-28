"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api/http";
import { getBoutiqueId, getSessionUser } from "@/lib/api/session";
import { uploadPrivateDocument } from "@/lib/storageUpload";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { Icon } from "@/components/dashboard/icons";
import { Toast } from "@/components/dashboard/ui/Toast";
import { ShopCertificationBadge } from "@/components/shared/ShopCertificationBadge";
import { cn } from "@/lib/utils";

interface Criterion {
  key: string;
  label: string;
  satisfied: boolean;
  detail: string;
}

interface CertDoc {
  id: string;
  type: string;
  label: string;
  status: string;
  mimeType?: string | null;
  rejectionReason?: string | null;
}

interface SellerCertificationResponse {
  boutiqueId: string;
  boutiqueName: string;
  certificationStatus: string;
  sellerKycApproved: boolean;
  progressive?: {
    policy: {
      revenueThresholdXof: number;
      ordersThreshold: number;
      gracePeriodDays: number;
      autoBlockEnabled: boolean;
    };
    metrics: {
      cumulativeRevenueXof: number;
      completedOrdersCount: number;
      currency: string;
    };
    progress: {
      revenuePercent: number;
      ordersPercent: number;
    };
    mandatory: boolean;
    mandatoryReason: string | null;
    requiredAt: string | null;
    graceDeadlineAt: string | null;
    daysRemaining: number | null;
    salesBlockedByExpiredGrace: boolean;
  };
  dossier: {
    id: string;
    status: string;
    businessSummary: string | null;
    submittedAt: string | null;
    lastReviewedAt: string | null;
    decisionReason: string | null;
    revocationReason: string | null;
  };
  criteria: Criterion[];
  documents: CertDoc[];
}

export default function SellerCertificationPage() {
  const boutiqueId = getBoutiqueId() || getSessionUser()?.boutiqueId || "";
  const [data, setData] = useState<SellerCertificationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!boutiqueId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const res = await apiFetch<SellerCertificationResponse>(
        `/certification/boutiques/${encodeURIComponent(boutiqueId)}`,
      );
      setData(res);
      setSummary(res.dossier.businessSummary ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger la certification.");
    } finally {
      setLoading(false);
    }
  }, [boutiqueId]);

  useEffect(() => {
    void load();
  }, [load]);

  const canEdit =
    data &&
    ["NOT_REQUESTED", "REJECTED", "NEEDS_MORE_INFO", "REVOKED"].includes(data.dossier.status);

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boutiqueId) return;
    try {
      await apiFetch(`/certification/boutiques/${encodeURIComponent(boutiqueId)}/summary`, {
        method: "PATCH",
        body: JSON.stringify({ businessSummary: summary }),
      });
      setToast("Présentation commerciale enregistrée.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur d'enregistrement.");
    }
  };

  const handleUploadProof = async (file: File) => {
    if (!boutiqueId) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadPrivateDocument(file, "SHOP_CERTIFICATION_DOC", boutiqueId);
      await apiFetch(`/certification/boutiques/${encodeURIComponent(boutiqueId)}/documents`, {
        method: "POST",
        body: JSON.stringify({
          type: "BUSINESS_PROOF",
          label: file.name.slice(0, 80),
          storedObjectId: uploaded.objectId,
        }),
      });
      setToast("Justificatif commercial ajouté au dossier privé.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'envoi du justificatif.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!boutiqueId || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/certification/boutiques/${encodeURIComponent(boutiqueId)}/submit`, {
        method: "POST",
      });
      setToast("Demande de certification envoyée pour examen.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de soumettre la demande.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-ink-500">Chargement…</div>;
  }

  if (!data) {
    return (
      <DashboardCard className="p-6 text-center text-sm text-ink-600">
        {error || "Aucune boutique active."}
      </DashboardCard>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <DashboardCard className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-gold-strong">
              Certification Facultative
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-950">
              Certification de ma boutique · {data.boutiqueName}
            </h2>
            <p className="mt-1 text-xs text-ink-500">
              La certification est facultative : vous pouvez vendre librement dès que votre identité (KYC) est approuvée. Elle permet d&apos;obtenir le badge public « Boutique vérifiée ✓ ».
            </p>
          </div>
          <ShopCertificationBadge
            certificationStatus={data.certificationStatus}
            sellerKycVerified={data.sellerKycApproved}
          />
        </div>

        {!data.sellerKycApproved && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <span>Votre identité vendeur (KYC) doit d&apos;abord être vérifiée avant de demander la certification.</span>
            <Link
              href="/espace-vendeur/parametres/verification"
              className="rounded-lg bg-midnight-950 px-3 py-1.5 font-semibold text-gold-300"
            >
              Vérifier mon identité
            </Link>
          </div>
        )}

        {(data.dossier.decisionReason || data.dossier.revocationReason) && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <strong>Note administrative :</strong> {data.dossier.revocationReason || data.dossier.decisionReason}
          </div>
        )}
      </DashboardCard>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {/* Progression vers les seuils de certification progressive */}
      {data.progressive && (
        <DashboardCard className="p-5 sm:p-6">
          <CardHeader
            title="Seuils de certification progressive"
            subtitle="Facultative au démarrage, la certification devient requise lorsque votre activité atteint un seuil commercial."
          />

          {data.progressive.mandatory && (
            <div
              className={cn(
                "mt-4 rounded-xl border p-3.5 text-xs",
                data.progressive.salesBlockedByExpiredGrace
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-amber-200 bg-amber-50 text-amber-900",
              )}
            >
              {data.progressive.salesBlockedByExpiredGrace ? (
                <>
                  <strong>Délai de régularisation expiré :</strong> les nouvelles ventes sont temporairement suspendues. Vos commandes existantes et votre solde restent intacts. Soumettez votre certification pour réactiver les ventes.
                </>
              ) : (
                <>
                  <strong>Certification requise :</strong> votre boutique a atteint un seuil d&apos;activité.
                  {data.progressive.daysRemaining !== null && (
                    <> Délai de régularisation restant : <strong>{Math.max(0, data.progressive.daysRemaining)} jour(s)</strong>.</>
                  )}
                </>
              )}
            </div>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-ink-50/30 p-3.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-ink-950">
                <span>Chiffre d&apos;affaires cumulé</span>
                <span>
                  {data.progressive.metrics.cumulativeRevenueXof.toLocaleString("fr-FR")} /{" "}
                  {data.progressive.policy.revenueThresholdXof.toLocaleString("fr-FR")} XOF
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-100">
                <div
                  className="h-full bg-gold-strong transition-all"
                  style={{ width: `${data.progressive.progress.revenuePercent}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-ink-500">
                {data.progressive.progress.revenuePercent}% du seuil (hors commandes annulées et remboursements)
              </p>
            </div>

            <div className="rounded-xl border border-line bg-ink-50/30 p-3.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-ink-950">
                <span>Commandes finalisées</span>
                <span>
                  {data.progressive.metrics.completedOrdersCount} / {data.progressive.policy.ordersThreshold}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-100">
                <div
                  className="h-full bg-midnight-950 transition-all"
                  style={{ width: `${data.progressive.progress.ordersPercent}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-ink-500">
                {data.progressive.progress.ordersPercent}% du seuil · Délai de régularisation : {data.progressive.policy.gracePeriodDays} jours
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-line bg-surface p-3.5 text-xs text-ink-700">
            <strong className="text-ink-950">Avantages du badge « Boutique vérifiée » :</strong> confiance acheteur renforcée, affichage du badge officiel sur vos fiches produits et priorité dans les résultats de recherche.
          </div>
        </DashboardCard>
      )}

      {/* Critères */}
      <DashboardCard className="p-5 sm:p-6">
        <CardHeader
          title="Critères de certification"
          subtitle="Les nouvelles boutiques légitimes peuvent être certifiées sans historique de ventes élevé"
        />
        <ul className="mt-4 space-y-2.5">
          {data.criteria.map((c) => (
            <li key={c.key} className="flex items-start justify-between gap-3 rounded-xl border border-line/80 bg-ink-50/30 p-3 text-xs">
              <div>
                <p className="font-semibold text-ink-950">{c.label}</p>
                <p className="text-ink-500">{c.detail}</p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold",
                  c.satisfied ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                )}
              >
                {c.satisfied ? "Conforme" : "À compléter"}
              </span>
            </li>
          ))}
        </ul>
      </DashboardCard>

      {/* Justificatifs & soumission */}
      <DashboardCard className="p-5 sm:p-6">
        <CardHeader
          title="Justificatifs commerciaux & demande"
          subtitle="Stockage privé sécurisé (JPEG, PNG, WebP ou PDF)"
        />
        <form onSubmit={handleSaveSummary} className="mt-4 space-y-3">
          <textarea
            rows={3}
            disabled={!canEdit}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Décrivez brièvement votre activité commerciale, vos points de vente ou fournisseurs…"
            className="zenn-focus-ring w-full rounded-xl border border-line bg-surface p-3 text-xs"
          />
          {canEdit && (
            <button
              type="submit"
              className="rounded-xl border border-line px-3.5 py-2 text-xs font-semibold text-ink-800 hover:border-gold-mid cursor-pointer"
            >
              Enregistrer la présentation
            </button>
          )}
        </form>

        <div className="mt-5 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-ink-950">Pièces jointes ({data.documents.length})</p>
            {canEdit && data.sellerKycApproved && (
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-midnight-950 px-3.5 py-2 text-xs font-semibold text-gold-300">
                <Icon name="plus" size={14} />
                <span>{uploading ? "Envoi…" : "Ajouter un justificatif"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void handleUploadProof(file);
                  }}
                />
              </label>
            )}
          </div>

          {data.documents.length > 0 && (
            <ul className="mt-3 space-y-2">
              {data.documents.map((d) => (
                <li key={d.id} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-xs">
                  <span>{d.label} ({d.mimeType || "Document"})</span>
                  <span className="font-mono text-[10px] uppercase text-ink-500">{d.status}</span>
                </li>
              ))}
            </ul>
          )}

          {canEdit && data.sellerKycApproved && (
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="rounded-xl bg-midnight-950 px-5 py-2.5 text-sm font-semibold text-gold-300 hover:bg-midnight-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Envoi…" : "Demander la certification"}
              </button>
            </div>
          )}
        </div>
      </DashboardCard>

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
