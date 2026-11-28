"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ordersApi, usersApi, type ApiAffiliationDetails } from "@/lib/api";
import type { ApiOrder } from "@/lib/api/types";
import { getSessionUser } from "@/lib/api/session";
import { cn, formatCurrency } from "@/lib/utils";
import {
  IconBag,
  IconChat,
  IconChevronRight,
  IconClock,
  IconGift,
  IconPackage,
  IconShield,
  IconUser,
} from "@/components/client/icons";
import { EmptyState } from "@/components/client/ui/EmptyState";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

function statusMeta(status: ApiOrder["status"]) {
  switch (status) {
    case "pending":
      return { label: "Paiement en attente", cls: "border-amber-200 bg-amber-50 text-amber-800" };
    case "paid":
      return { label: "Payée · Préparation", cls: "border-blue-200 bg-blue-50 text-blue-800" };
    case "shipping":
      return { label: "En livraison", cls: "border-indigo-200 bg-indigo-50 text-indigo-800" };
    case "delivered":
      return { label: "Livrée", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" };
    default:
      return { label: "Annulée", cls: "border-red-200 bg-red-50 text-red-700" };
  }
}

export default function EspaceClientHome() {
  const [greet, setGreet] = useState("Bonjour");
  const [firstName, setFirstName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [affiliation, setAffiliation] = useState<ApiAffiliationDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [cartState, setCartState] = useState<{ boutiqueSlug: string; count: number } | null>(null);

  useEffect(() => {
    const user = getSessionUser();
    const name = user?.name?.trim() ?? "";
    setGreet(greeting());
    setFirstName(name.split(" ")[0] ?? "");
    setAccountEmail(user?.email ?? "");

    try {
      const saved = localStorage.getItem("zennshop_cart");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.boutiqueSlug && Array.isArray(parsed.lines) && parsed.lines.length > 0) {
          const totalQty = parsed.lines.reduce((acc: number, line: { qty: number }) => acc + line.qty, 0);
          setCartState({ boutiqueSlug: parsed.boutiqueSlug, count: totalQty });
        }
      }
    } catch {
      // Ignore invalid localStorage
    }

    let cancelled = false;
    Promise.allSettled([ordersApi.me(), usersApi.affiliation()])
      .then(([ordersRes, affRes]) => {
        if (cancelled) return;
        if (ordersRes.status === "fulfilled") setOrders(ordersRes.value);
        if (affRes.status === "fulfilled") setAffiliation(affRes.value);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled"),
    [orders]
  );
  const inDeliveryOrders = useMemo(
    () => orders.filter((o) => o.status === "shipping"),
    [orders]
  );
  const pendingPaymentOrders = useMemo(
    () => orders.filter((o) => o.status === "pending"),
    [orders]
  );
  const recentOrders = useMemo(() => orders.slice(0, 4), [orders]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. En-tête client */}
      <section
        aria-label="Bienvenue dans votre espace client"
        className="relative overflow-hidden rounded-3xl border border-midnight-800 bg-midnight-950 p-6 text-ivory-50 shadow-lg sm:p-8"
      >
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gold-400/15 blur-[80px]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-300">
              Espace Client ZennShop
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-ivory-50 sm:text-4xl">
              <span suppressHydrationWarning>{greet}</span>
              {firstName ? (
                <>
                  , <span className="text-gold-300">{firstName}</span>
                </>
              ) : null}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-ivory-50/75 sm:text-base">
              Retrouvez vos commandes récentes, suivez vos livraisons en cours et gérez vos points de fidélité.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/marketplace"
                className="zenn-focus-ring inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gold-400 px-5 py-2.5 text-sm font-bold text-midnight-950 transition-colors hover:bg-gold-300"
              >
                <span>Explorer la marketplace</span>
                <IconChevronRight className="h-4 w-4" />
              </Link>
              <Link
                href="/espace-client/commandes"
                className="zenn-focus-ring inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-ivory-50 transition-colors hover:border-gold-400/50 hover:bg-white/10"
              >
                <IconPackage className="h-4 w-4 text-gold-300" />
                <span>Mes commandes</span>
              </Link>
            </div>
          </div>

          {cartState && (
            <div className="w-full shrink-0 rounded-2xl border border-gold-400/30 bg-white/5 p-4 backdrop-blur-sm lg:w-72">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/20 text-gold-300">
                  <IconBag className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ivory-50">Panier en attente</p>
                  <p className="truncate text-[11px] text-ivory-50/70">
                    {cartState.count} article{cartState.count > 1 ? "s" : ""} ·{" "}
                    <span className="capitalize">{cartState.boutiqueSlug.replace(/-/g, " ")}</span>
                  </p>
                </div>
              </div>
              <Link
                href={`/b/${cartState.boutiqueSlug}?checkout=1`}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gold-400/90 px-3 py-2 text-xs font-bold text-midnight-950 transition-colors hover:bg-gold-300"
              >
                <span>Reprendre ma commande</span>
                <IconChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 2. Indicateurs réels du compte */}
      <section aria-label="Synthèse du compte" className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/espace-client/commandes"
          className="group rounded-2xl border border-midnight-950/10 bg-white p-5 shadow-xs transition-all hover:border-gold-400/60 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-midnight-950/55">
              Commandes en cours
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-wash text-gold-700">
              <IconPackage className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-midnight-950">
            {loading ? "…" : activeOrders.length}
          </p>
          <p className="mt-1 text-xs text-midnight-950/55">
            Sur {orders.length} commande{orders.length > 1 ? "s" : ""} au total
          </p>
        </Link>

        <Link
          href="/espace-client/commandes"
          className="group rounded-2xl border border-midnight-950/10 bg-white p-5 shadow-xs transition-all hover:border-gold-400/60 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-midnight-950/55">
              Livraisons actives
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <IconClock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-midnight-950">
            {loading ? "…" : inDeliveryOrders.length}
          </p>
          <p className="mt-1 text-xs text-midnight-950/55">
            {inDeliveryOrders.length > 0 ? "Colis en cours d'acheminement" : "Aucune livraison en transit"}
          </p>
        </Link>

        <Link
          href="/espace-client/affiliation"
          className="group rounded-2xl border border-midnight-950/10 bg-white p-5 shadow-xs transition-all hover:border-gold-400/60 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-midnight-950/55">
              Points de fidélité
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <IconGift className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold text-midnight-950">
            {loading ? "…" : `${(affiliation?.pointsBalance ?? 0).toLocaleString("fr-FR")} pts`}
          </p>
          <p className="mt-1 text-xs text-midnight-950/55">
            Utilisables lors de vos prochains achats
          </p>
        </Link>
      </section>

      {/* 3. Grille principale : Commandes récentes + Actions & Compte */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Commandes récentes */}
        <section
          aria-label="Commandes récentes"
          className="rounded-2xl border border-midnight-950/10 bg-white p-5 shadow-xs sm:p-6 lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-3 border-b border-midnight-950/8 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-midnight-950">
                Commandes récentes &amp; suivi
              </h2>
              <p className="text-xs text-midnight-950/55">
                Vos dernières commandes et leur avancement en temps réel
              </p>
            </div>
            <Link
              href="/espace-client/commandes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-gold-700 hover:text-midnight-950"
            >
              <span>Tout voir</span>
              <IconChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="mt-4 space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-20 animate-pulse rounded-xl bg-midnight-950/5" />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <div className="py-4">
              <EmptyState
                icon={<IconBag className="h-6 w-6" />}
                title="Aucune commande enregistrée"
                description="Explorez les boutiques de ZennShop pour passer votre première commande."
                action={
                  <Link
                    href="/marketplace"
                    className="inline-flex items-center gap-2 rounded-full bg-midnight-950 px-5 py-2.5 text-xs font-bold text-gold-300 hover:bg-midnight-800"
                  >
                    <span>Explorer la marketplace</span>
                    <IconChevronRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-midnight-950/8">
              {recentOrders.map((order) => {
                const meta = statusMeta(order.status);
                return (
                  <li key={order.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-midnight-950">
                          {order.orderNumber}
                        </span>
                        <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold", meta.cls)}>
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-midnight-950">
                        {order.productName || "Commande"}
                        {order.boutique?.name ? (
                          <span className="text-midnight-950/55"> · {order.boutique.name}</span>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <span className="font-mono text-sm font-bold text-midnight-950">
                        {formatCurrency(order.totalPriceFcfa)}
                      </span>
                      <Link
                        href="/espace-client/commandes"
                        className="rounded-xl border border-midnight-950/15 px-3 py-1.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-400 hover:bg-gold-wash/40"
                      >
                        Suivre
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Actions importantes & infos compte */}
        <aside className="flex flex-col gap-5">
          {/* Alertes pertinentes */}
          {(pendingPaymentOrders.length > 0 || inDeliveryOrders.length > 0) && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-900">
                À surveiller
              </p>
              <div className="mt-2 space-y-2 text-xs text-amber-950">
                {pendingPaymentOrders.length > 0 && (
                  <p>
                    • <strong>{pendingPaymentOrders.length}</strong> commande{pendingPaymentOrders.length > 1 ? "s" : ""} en attente de paiement.
                  </p>
                )}
                {inDeliveryOrders.length > 0 && (
                  <p>
                    • <strong>{inDeliveryOrders.length}</strong> livraison{inDeliveryOrders.length > 1 ? "s" : ""} en cours d&apos;acheminement.
                  </p>
                )}
              </div>
              <Link
                href="/espace-client/commandes"
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-amber-900 underline-offset-2 hover:underline"
              >
                <span>Gérer mes commandes</span>
                <IconChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {/* Raccourcis compte */}
          <div className="rounded-2xl border border-midnight-950/10 bg-white p-5 shadow-xs">
            <h2 className="font-display text-base font-bold text-midnight-950">
              Accès rapides
            </h2>
            <div className="mt-3 flex flex-col gap-2">
              <Link
                href="/espace-client/discussions"
                className="flex items-center justify-between rounded-xl border border-midnight-950/10 px-3.5 py-2.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-400/60 hover:bg-gold-wash/25"
              >
                <span className="flex items-center gap-2.5">
                  <IconChat className="h-4 w-4 text-gold-700" />
                  <span>Discussions avec les vendeurs</span>
                </span>
                <IconChevronRight className="h-3.5 w-3.5 text-midnight-950/40" />
              </Link>
              <Link
                href="/espace-client/affiliation"
                className="flex items-center justify-between rounded-xl border border-midnight-950/10 px-3.5 py-2.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-400/60 hover:bg-gold-wash/25"
              >
                <span className="flex items-center gap-2.5">
                  <IconGift className="h-4 w-4 text-gold-700" />
                  <span>Parrainage &amp; fidélité</span>
                </span>
                <IconChevronRight className="h-3.5 w-3.5 text-midnight-950/40" />
              </Link>
              <Link
                href="/espace-client/compte"
                className="flex items-center justify-between rounded-xl border border-midnight-950/10 px-3.5 py-2.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-400/60 hover:bg-gold-wash/25"
              >
                <span className="flex items-center gap-2.5">
                  <IconShield className="h-4 w-4 text-gold-700" />
                  <span>Sécurité &amp; informations du compte</span>
                </span>
                <IconChevronRight className="h-3.5 w-3.5 text-midnight-950/40" />
              </Link>
            </div>

            {accountEmail && (
              <div className="mt-4 flex items-center gap-2.5 border-t border-midnight-950/8 pt-3.5 text-xs text-midnight-950/60">
                <IconUser className="h-4 w-4 shrink-0 text-midnight-950/45" />
                <span className="truncate">{accountEmail}</span>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
