"use client";

import { useEffect, useRef, useState } from "react";
import { cn, formatCurrency } from "@/lib/utils";
import { shopsApi } from "@/lib/api";
import { ApiError } from "@/lib/api/http";
import { getBoutiqueId, getSessionUser } from "@/lib/api/session";
import { clearWithdrawalAttemptKey, getWithdrawalAttemptKey } from "@/lib/withdrawalAttempt";
import { PageHeader } from "@/components/dashboard/ui/PageHeader";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Icon } from "@/components/dashboard/icons";
import { VoucherButton } from "@/components/receipts/VoucherButton";

interface WalletWithdrawal {
  id: string;
  amount: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | string;
  createdAt: string;
  paymentInfo?: string;
  rejectionReason?: string | null;
}

interface WalletState {
  balance: number;
  heldAmount: number;
  availableToWithdraw: number;
  pendingWithdrawals: number;
  journalReconciled: boolean;
  withdrawals: WalletWithdrawal[];
}

function withdrawalStatusMeta(status: string) {
  if (status === "PENDING") {
    return {
      label: "En attente de validation",
      badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    };
  }
  if (status === "APPROVED") {
    return {
      label: "Approuvé (exécution en cours)",
      badgeClass: "border-blue-200 bg-blue-50 text-blue-800",
    };
  }
  return {
    label: "Rejeté",
    badgeClass: "border-red-200 bg-red-50 text-red-700",
  };
}

export default function PortefeuillePage() {
  const [wallet, setWallet] = useState<WalletState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [paymentInfo, setPaymentInfo] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const withdrawalAttempt = useRef<string | null>(null);

  const user = getSessionUser();
  const boutiqueId = getBoutiqueId() || user?.boutiqueId;

  const load = async () => {
    if (!boutiqueId) {
      setLoading(false);
      return;
    }
    setLoadError(null);
    try {
      const res = await shopsApi.wallet(boutiqueId);
      setWallet(res as WalletState);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger votre portefeuille pour le moment."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [boutiqueId]);

  const parsedAmount = parseInt(amount, 10) || 0;
  const maxWithdrawable = wallet?.availableToWithdraw ?? 0;
  const canSubmit =
    Boolean(boutiqueId) &&
    Boolean(wallet?.journalReconciled) &&
    !requesting &&
    parsedAmount >= 100 &&
    parsedAmount <= maxWithdrawable &&
    paymentInfo.trim().length > 0;

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !boutiqueId) return;

    setRequesting(true);
    setWithdrawError(null);
    setWithdrawSuccess(null);
    try {
      // La clé d'idempotence seule est conservée : aucune coordonnée de paiement n'est stockée.
      const key = withdrawalAttempt.current ?? getWithdrawalAttemptKey(boutiqueId);
      withdrawalAttempt.current = key;
      await shopsApi.requestWithdrawal(boutiqueId, parsedAmount, paymentInfo.trim(), key);
      clearWithdrawalAttemptKey(boutiqueId);
      withdrawalAttempt.current = null;
      setAmount("");
      setPaymentInfo("");
      await load();
      setWithdrawSuccess(
        "Demande de retrait enregistrée. Elle reste soumise à validation administrative avant exécution."
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Impossible d'envoyer votre demande de retrait pour le moment.";
      setWithdrawError(msg);
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Finances Vendeur"
        title="Portefeuille & Retraits"
        description="Suivez vos soldes réels, les fonds protégés sous séquestre 48h et vos demandes de versement."
      />

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-2xl border border-line bg-surface" />
          ))}
        </div>
      ) : loadError ? (
        <DashboardCard className="flex flex-col items-center gap-3 p-8 text-center">
          <Icon name="alert" size={26} className="text-red-600" />
          <p className="text-sm font-medium text-ink-800">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink-800 hover:border-gold-mid"
          >
            Réessayer
          </button>
        </DashboardCard>
      ) : (
        <>
          {/* Règle de protection 48h et statut d'exécution */}
          <div className="rounded-2xl border border-gold-soft/80 bg-gold-wash/60 px-4 py-3 text-xs leading-relaxed text-ink-800">
            <strong className="font-semibold text-midnight-950">Protection acheteur 48 heures :</strong>{" "}
            les revenus d&apos;une commande restent bloqués pendant 48 heures après livraison vérifiée avant d&apos;être disponibles au retrait.
            Une approbation administrative valide la demande mais ne confirme pas le virement effectif par le prestataire.
          </div>

          {wallet && !wallet.journalReconciled && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800"
            >
              <Icon name="alert" size={18} className="mt-0.5 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">Solde en cours de vérification</p>
                <p className="mt-0.5">
                  Les demandes de retrait sont temporairement suspendues le temps de la réconciliation comptable.
                </p>
              </div>
            </div>
          )}

          {/* 4 cartes de soldes distincts */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DashboardCard className="border-emerald-200 bg-emerald-50/35 p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                Disponible au retrait
              </p>
              <p className="mt-2 font-display text-2xl font-bold text-emerald-700">
                {formatCurrency(wallet?.availableToWithdraw ?? 0)}
              </p>
              <p className="mt-1.5 text-[11px] text-ink-500">
                Fonds libérés et retirables maintenant
              </p>
            </DashboardCard>

            <DashboardCard className="p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                Solde total comptabilisé
              </p>
              <p className="mt-2 font-display text-2xl font-bold text-ink-950">
                {formatCurrency(wallet?.balance ?? 0)}
              </p>
              <p className="mt-1.5 text-[11px] text-ink-500">
                Total net enregistré sur votre boutique
              </p>
            </DashboardCard>

            <DashboardCard className="p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                Fonds bloqués (48h)
              </p>
              <p className="mt-2 font-display text-2xl font-bold text-amber-700">
                {formatCurrency(wallet?.heldAmount ?? 0)}
              </p>
              <p className="mt-1.5 text-[11px] text-ink-500">
                En attente de fin de délai ou de litige
              </p>
            </DashboardCard>

            <DashboardCard className="p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                Retraits en attente
              </p>
              <p className="mt-2 font-display text-2xl font-bold text-ink-950">
                {formatCurrency(wallet?.pendingWithdrawals ?? 0)}
              </p>
              <p className="mt-1.5 text-[11px] text-ink-500">
                Réservés pour validation administrative
              </p>
            </DashboardCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            {/* Formulaire de demande de retrait */}
            <DashboardCard className="p-5 sm:p-6 lg:col-span-2">
              <CardHeader
                title="Demander un retrait"
                subtitle={`Maximum retirable : ${formatCurrency(maxWithdrawable)}`}
              />

              <form onSubmit={handleWithdraw} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="withdraw-amount" className="mb-1.5 block text-xs font-semibold text-ink-800">
                    Montant (FCFA)
                  </label>
                  <input
                    id="withdraw-amount"
                    type="number"
                    min={100}
                    max={maxWithdrawable}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Ex. 25000"
                    className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-950"
                  />
                  {parsedAmount > maxWithdrawable && (
                    <p className="mt-1 text-[11px] text-red-700">
                      Ce montant dépasse votre solde disponible ({formatCurrency(maxWithdrawable)}).
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="withdraw-payment" className="mb-1.5 block text-xs font-semibold text-ink-800">
                    Coordonnées de versement
                  </label>
                  <input
                    id="withdraw-payment"
                    type="text"
                    required
                    value={paymentInfo}
                    onChange={(e) => setPaymentInfo(e.target.value)}
                    placeholder="Ex. MTN MoMo +229 01 00 00 00"
                    className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-950"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="zenn-focus-ring inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-midnight-950 px-4 py-2.5 text-sm font-semibold text-gold-300 transition-colors hover:bg-midnight-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Icon name="wallet" size={16} />
                  <span>{requesting ? "Envoi en cours…" : "Soumettre la demande"}</span>
                </button>

                {withdrawError && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {withdrawError}
                  </p>
                )}
                {withdrawSuccess && (
                  <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                    {withdrawSuccess}
                  </p>
                )}
              </form>
            </DashboardCard>

            {/* Historique des demandes */}
            <DashboardCard className="p-5 sm:p-6 lg:col-span-3">
              <CardHeader
                title="Historique des retraits"
                subtitle="Suivi des validations administratives"
              />

              {!wallet?.withdrawals || wallet.withdrawals.length === 0 ? (
                <EmptyState
                  icon="wallet"
                  title="Aucune demande de retrait"
                  description="Vos demandes de versement apparaîtront ici avec leur statut de validation."
                />
              ) : (
                <>
                  {/* Vue mobile en cartes */}
                  <div className="mt-4 space-y-3 md:hidden">
                    {wallet.withdrawals.map((w) => {
                      const meta = withdrawalStatusMeta(w.status);
                      return (
                        <div key={w.id} className="rounded-xl border border-line bg-surface p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-bold text-ink-950">
                              {formatCurrency(w.amount)}
                            </span>
                            <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.badgeClass)}>
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-ink-500">
                            {new Date(w.createdAt).toLocaleDateString("fr-FR", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                          {w.rejectionReason && (
                            <p className="mt-1.5 text-xs text-red-700">Motif : {w.rejectionReason}</p>
                          )}
                          {w.status === "APPROVED" && (
                            <div className="mt-2.5">
                              <VoucherButton
                                kind="withdrawal"
                                targetId={w.id}
                                label="Télécharger l’attestation PDF"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Vue tableau desktop */}
                  <div className="mt-4 hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-line font-mono text-[10px] uppercase tracking-wider text-ink-500">
                        <tr>
                          <th className="py-2.5 pr-4">Date</th>
                          <th className="py-2.5 pr-4">Montant</th>
                          <th className="py-2.5 pr-4">Statut</th>
                          <th className="py-2.5 text-right">Justificatif</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/70">
                        {wallet.withdrawals.map((w) => {
                          const meta = withdrawalStatusMeta(w.status);
                          return (
                            <tr key={w.id}>
                              <td className="py-3 pr-4 text-ink-600">
                                {new Date(w.createdAt).toLocaleDateString("fr-FR", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}
                              </td>
                              <td className="py-3 pr-4 font-mono font-bold text-ink-950">
                                {formatCurrency(w.amount)}
                              </td>
                              <td className="py-3 pr-4">
                                <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", meta.badgeClass)}>
                                  {meta.label}
                                </span>
                                {w.rejectionReason && (
                                  <p className="mt-1 text-[11px] text-red-700">Motif : {w.rejectionReason}</p>
                                )}
                              </td>
                              <td className="py-3 text-right">
                                {w.status === "APPROVED" ? (
                                  <div className="inline-block">
                                    <VoucherButton
                                      kind="withdrawal"
                                      targetId={w.id}
                                      label="Attestation PDF"
                                    />
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-ink-400">—</span>
                                )}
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
        </>
      )}
    </div>
  );
}
