"use client";

import Link from "next/link";
import { DashboardOverviewData, OrderStatus } from "@/types/dashboard";
import { Icon } from "@/components/dashboard/icons";
import { formatCurrency } from "@/lib/utils";
import { useSession } from "@/lib/useSession";
import { getBoutiqueName } from "@/lib/api/session";
import { merchantProfile } from "@/services/dashboardService";

interface WelcomeHeaderProps {
  data: DashboardOverviewData;
  greet: string;
  firstName: string;
  today: string;
}

/** Statuts qui demandent une action du vendeur (préparer, expédier) */
const ACTION_STATUSES: OrderStatus[] = ["pending", "paid", "shipping"];

export function WelcomeHeader({ data, greet, firstName, today }: WelcomeHeaderProps) {
  const session = useSession();
  const shopName =
    (session?.user as { boutiqueName?: string } | undefined)?.boutiqueName ||
    getBoutiqueName() ||
    merchantProfile.shopName;

  const toDoOrders = data.recentOrders.filter((o) =>
    ACTION_STATUSES.includes(o.status)
  ).length;
  const attentionProducts = data.bestSellers.filter(
    (p) => p.status === "low_stock" || p.status === "out_of_stock"
  ).length;
  const goal = data.monthlyGoalFcfa;
  const goalPercent = goal > 0 ? Math.round((data.kpis.revenue.rawNumber / goal) * 100) : 0;

  return (
    <section
      aria-label="En-tête boutique"
      className="relative overflow-hidden rounded-2xl border border-midnight-800 bg-midnight-950 p-5 text-ivory-50 shadow-lg sm:p-7"
    >
      <div
        className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gold-400/15 blur-[70px]"
        aria-hidden="true"
      />

      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/30 bg-gold-400/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-gold-300">
              <Icon name="store" size={12} />
              {shopName}
            </span>
            {today && (
              <span className="font-mono text-[11px] text-ivory-50/55">
                {today.charAt(0).toUpperCase() + today.slice(1)}
              </span>
            )}
          </div>

          <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-ivory-50 sm:text-3xl">
            <span suppressHydrationWarning>{greet}</span>,{" "}
            <span suppressHydrationWarning className="text-gold-300">{firstName}</span>
          </h1>

          {/* Alertes prioritaires */}
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {toDoOrders > 0 ? (
              <Link
                href="/espace-vendeur/commandes"
                className="zenn-focus-ring inline-flex items-center gap-2 rounded-xl bg-gold-400 px-3.5 py-2 text-xs font-bold text-midnight-950 transition-colors hover:bg-gold-300"
              >
                <Icon name="orders" size={14} />
                <span>
                  {toDoOrders} commande{toDoOrders > 1 ? "s" : ""} à traiter
                </span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-ivory-50/75">
                <Icon name="checkCircle" size={14} className="text-emerald-400" />
                Aucune commande en retard
              </span>
            )}

            {attentionProducts > 0 && (
              <Link
                href="/espace-vendeur/produits"
                className="zenn-focus-ring inline-flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/20"
              >
                <Icon name="alert" size={14} />
                <span>
                  {attentionProducts} produit{attentionProducts > 1 ? "s" : ""} en stock critique
                </span>
              </Link>
            )}
          </div>
        </div>

        {/* Objectif mensuel */}
        {!Number.isNaN(goalPercent) && goal > 0 && (
          <div className="w-full max-w-xs shrink-0 rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ivory-50/65">
                Objectif mensuel
              </span>
              <span className="font-mono text-sm font-bold text-gold-300">{goalPercent}%</span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-gold-400 to-gold-300 transition-all duration-700 motion-reduce:transition-none"
                style={{ width: `${Math.min(100, goalPercent)}%` }}
              />
            </div>
            <p className="mt-2 font-mono text-[11px] text-ivory-50/70">
              {formatCurrency(data.kpis.revenue.rawNumber)} / {formatCurrency(goal)}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
