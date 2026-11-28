"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { catalogueApi, shopsApi } from "@/lib/api";
import type { ApiBoutiqueCard, ApiCategoryCount, ApiPublicProduct } from "@/lib/api/types";
import Container from "@/components/ui/Container";
import ProductCard from "@/components/client/ProductCard";
import ShopCard from "@/components/client/ShopCard";
import { IconPackage, IconStore } from "@/components/client/icons";

function ArrowRight({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const MAX_FEATURED_CATEGORIES = 6;
const MAX_FEATURED_PRODUCTS = 8;
const MAX_FEATURED_SHOPS = 4;

/**
 * Vitrine éditoriale de la landing page `/`.
 * Présente uniquement un aperçu curaté (max 6 catégories populaires,
 * 4 à 8 produits réels et jusqu'à 4 boutiques actives) sans filtres avancés,
 * onglets de tri ni pagination — ceux-ci vivent sur `/marketplace`.
 */
export default function LiveMarketplace() {
  const [categories, setCategories] = useState<ApiCategoryCount[]>([]);
  const [products, setProducts] = useState<ApiPublicProduct[]>([]);
  const [shops, setShops] = useState<ApiBoutiqueCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      catalogueApi.categoriesGlobal(),
      catalogueApi.allProducts({ sort: "popular", limit: MAX_FEATURED_PRODUCTS, page: 1 }),
      shopsApi.publicList(),
    ])
      .then(([catRes, prodRes, shopRes]) => {
        if (cancelled) return;
        if (catRes.status === "fulfilled") {
          setCategories(catRes.value.slice(0, MAX_FEATURED_CATEGORIES));
        }
        if (prodRes.status === "fulfilled") {
          setProducts(prodRes.value.items.slice(0, MAX_FEATURED_PRODUCTS));
        }
        if (shopRes.status === "fulfilled") {
          setShops(shopRes.value.slice(0, MAX_FEATURED_SHOPS));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      id="marketplace-preview"
      className="relative overflow-hidden border-y border-stone-200/70 bg-paper py-14 sm:py-20"
    >
      <Container size="wide" className="relative z-10 flex flex-col gap-14">
        {/* 1. Catégories populaires (sélection limitée) */}
        {(loading || categories.length > 0) && (
          <div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-gold-strong">
                  Catégories populaires
                </span>
                <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-midnight-950 sm:text-4xl">
                  Explorez par univers
                </h2>
              </div>
              <Link
                href="/marketplace"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-midnight-950 transition-colors hover:text-gold-strong"
              >
                <span>Toutes les catégories</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {loading ? (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {Array.from({ length: MAX_FEATURED_CATEGORIES }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-xl border border-line bg-surface"
                  />
                ))}
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/marketplace?category=${encodeURIComponent(cat.slug)}`}
                    className="zenn-focus-ring group flex flex-col justify-between rounded-xl border border-line bg-surface p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-gold-400/60 hover:shadow-md"
                  >
                    <span className="line-clamp-1 font-display text-sm font-semibold text-midnight-950 transition-colors group-hover:text-gold-strong">
                      {cat.name}
                    </span>
                    <span className="mt-2 font-mono text-xs text-ink-500">
                      {cat.count} produit{cat.count > 1 ? "s" : ""}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. Sélection de 4 à 8 produits réels */}
        <div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-gold-strong">
                Sélection du moment
              </span>
              <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-midnight-950 sm:text-4xl">
                Des produits vérifiés, prêts à commander.
              </h2>
            </div>
            <Link
              href="/marketplace"
              className="zenn-focus-ring inline-flex h-11 w-fit items-center gap-2 rounded-xl bg-midnight-950 px-5 text-sm font-bold text-gold-300 transition-all duration-200 hover:bg-midnight-800 active:scale-[0.98]"
            >
              <span>Explorer la marketplace</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {loading ? (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-80 animate-pulse rounded-2xl border border-line bg-surface"
                />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
              <IconPackage className="h-9 w-9 text-ink-400" />
              <p className="mt-3 text-base font-medium text-midnight-950">
                Aucun produit publié pour le moment.
              </p>
              <Link
                href="/marketplace"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-strong hover:underline"
              >
                <span>Visiter la marketplace</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>

        {/* 3. Quelques boutiques mises en avant */}
        {(loading || shops.length > 0) && (
          <div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-gold-strong">
                  Boutiques en vedette
                </span>
                <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-midnight-950 sm:text-4xl">
                  Vendeurs actifs sur ZennShop
                </h2>
              </div>
              <Link
                href="/marketplace#boutiques"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-midnight-950 transition-colors hover:text-gold-strong"
              >
                <IconStore className="h-4 w-4 text-gold-strong" />
                <span>Voir toutes les boutiques</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {loading ? (
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: MAX_FEATURED_SHOPS }).map((_, i) => (
                  <div
                    key={i}
                    className="h-52 animate-pulse rounded-2xl border border-line bg-surface"
                  />
                ))}
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {shops.map((shop) => (
                  <ShopCard key={shop.id} shop={shop} />
                ))}
              </div>
            )}
          </div>
        )}
      </Container>
    </section>
  );
}
