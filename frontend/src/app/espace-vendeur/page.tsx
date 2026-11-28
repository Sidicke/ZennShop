"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useDashboard } from "@/hooks/useDashboard";
import { Skeleton, KpiSkeleton, TableSkeleton } from "@/components/dashboard/ui/Skeleton";
import { DashboardCard } from "@/components/dashboard/ui/DashboardCard";
import { Icon } from "@/components/dashboard/icons";
import { merchantProfile } from "@/services/dashboardService";
import { shopsApi } from "@/lib/api";
import { apiFetch } from "@/lib/api/http";
import { getBoutiqueId, getSessionUser } from "@/lib/api/session";
import { formatCurrency } from "@/lib/utils";
import KPICardsGroup from "@/components/dashboard/overview/KPICardsGroup";
import { RecentOrdersCard } from "@/components/dashboard/overview/RecentOrdersCard";
import { WelcomeHeader } from "@/components/dashboard/overview/WelcomeHeader";
import { QuickActions } from "@/components/dashboard/overview/QuickActions";
import RevenueChart from "@/components/dashboard/overview/RevenueChart";
import BestSellersTable from "@/components/dashboard/overview/BestSellersTable";

interface WalletSummary {
  balance: number;
  heldAmount: number;
  availableToWithdraw: number;
  pendingWithdrawals: number;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

export default function DashboardPage() {
  const { data, loading, error, refreshData } = useDashboard();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [kycStatus, setKycStatus] = useState<string | null>(null);

  const firstName = merchantProfile.name.split(" ")[0];
  const [greet, setGreet] = useState("Bonjour");
  const [today, setToday] = useState("");

  useEffect(() => {
    const t = window.setTimeout(() => {
      setGreet(greeting());
      setToday(
        new Date().toLocaleDateString("fr-FR", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      );
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const boutiqueId = getBoutiqueId() || getSessionUser()?.boutiqueId;
    if (!boutiqueId) return;
    let cancelled = false;
    shopsApi
      .wallet(boutiqueId)
      .then((raw) => {
        if (!cancelled) {
          const res = (raw ?? {}) as Partial<WalletSummary>;
          setWallet({
            balance: res.balance ?? 0,
            heldAmount: res.heldAmount ?? 0,
            availableToWithdraw: res.availableToWithdraw ?? 0,
            pendingWithdrawals: res.pendingWithdrawals ?? 0,
          });
        }
      })
      .catch(() => {});
    apiFetch<{ status?: string }>(`/kyc/boutiques/${boutiqueId}`)
      .then((res) => {
        if (!cancelled && res?.status) setKycStatus(res.status);
      })
      .catch(() => {
        if (!cancelled) setKycStatus("DRAFT");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      {loading ? (
        <div className="flex flex-col gap-3">
          <div className="h-32 w-full animate-pulse rounded-2xl bg-ink-100/80" />
        </div>
      ) : data ? (
        <WelcomeHeader data={data} greet={greet} firstName={firstName} today={today} />
      ) : null}

      {loading ? (
        <OverviewSkeleton />
      ) : error || !data ? (
        <DashboardCard className="flex flex-col items-center gap-3 p-10 text-center">
          <Icon name="alert" size={28} className="text-red-600" />
          <p className="text-sm text-ink-700">{error}</p>
          <button
            onClick={refreshData}
            className="rounded-xl border border-gold-soft px-4 py-2 font-mono text-xs text-gold-strong hover:bg-gold-wash"
          >
            Réessayer
          </button>
        </DashboardCard>
      ) : (
        <>
          {/* Statut KYC vendeur (obligatoire avant toute mise en vente) */}
          {kycStatus && kycStatus !== "APPROVED" && (
            <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Icon name="alert" size={20} className="mt-0.5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-950">
                    {kycStatus === "SUBMITTED" || kycStatus === "UNDER_REVIEW" || kycStatus === "RESUBMITTED"
                      ? "Vérification d'identité en cours"
                      : "Identité vendeur non vérifiée"}
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900/80">
                    {kycStatus === "SUBMITTED" || kycStatus === "UNDER_REVIEW" || kycStatus === "RESUBMITTED"
                      ? "Votre dossier KYC est en cours d'examen. Vous pouvez préparer vos produits en brouillon ; la publication sera débloquée dès validation."
                      : "La vérification de votre identité est obligatoire avant de publier des produits, recevoir des commandes ou demander un retrait."}
                  </p>
                </div>
              </div>
              <Link
                href="/espace-vendeur/parametres/verification"
                className="inline-flex shrink-0 items-center justify-center rounded-xl bg-amber-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-amber-800"
              >
                {kycStatus === "SUBMITTED" || kycStatus === "UNDER_REVIEW" || kycStatus === "RESUBMITTED"
                  ? "Suivre mon dossier"
                  : "Vérifier mon identité"}
              </Link>
            </div>
          )}

          {/* Actions rapides */}
          <QuickActions />

          {/* Indicateurs commerciaux essentiels */}
          <KPICardsGroup
            kpis={[
              data.kpis.revenue,
              data.kpis.orders,
              data.kpis.visitors,
              data.kpis.conversionRate,
            ]}
          />

          {/* Synthèse financière réelle (sans jamais confondre fonds bloqués et disponibles) */}
          {wallet && (
            <DashboardCard className="p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="grid flex-1 gap-4 sm:grid-cols-3">
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                      Disponible au retrait
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-emerald-700">
                      {formatCurrency(wallet.availableToWithdraw)}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                      Fonds bloqués (protection 48h)
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-amber-700">
                      {formatCurrency(wallet.heldAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                      Retraits en attente
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-ink-950">
                      {formatCurrency(wallet.pendingWithdrawals)}
                    </p>
                  </div>
                </div>
                <Link
                  href="/espace-vendeur/portefeuille"
                  className="zenn-focus-ring inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink-950 transition-colors hover:border-gold-mid hover:text-gold-strong"
                >
                  <Icon name="wallet" size={14} />
                  <span>Gérer le portefeuille</span>
                </Link>
              </div>
            </DashboardCard>
          )}

          {/* Graphique revenus + Commandes récentes */}
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <RevenueChart dataPoints={data.revenueChart} />
            </div>
            <div className="lg:col-span-2">
              <RecentOrdersCard orders={data.recentOrders} />
            </div>
          </div>

          {/* Meilleures ventes */}
          {data.bestSellers.length > 0 && (
            <BestSellersTable products={data.bestSellers} />
          )}
        </>
      )}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
      <DashboardCard className="p-6">
        <Skeleton className="h-5 w-56" />
        <div className="mt-4">
          <TableSkeleton rows={4} cols={5} />
        </div>
      </DashboardCard>
    </div>
  );
}
