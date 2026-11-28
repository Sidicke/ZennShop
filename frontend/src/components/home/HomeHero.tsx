"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Container from "@/components/ui/Container";
import { catalogueApi, shopsApi } from "@/lib/api";
import type { ApiCategoryCount } from "@/lib/api/types";
import SearchAutocomplete from "@/components/search/SearchAutocomplete";
import { IconCheck } from "@/components/client/icons";
import { useTranslation } from "@/lib/i18n";

export default function HomeHero() {
  const { t } = useTranslation();
  const [categories, setCategories] = useState<ApiCategoryCount[]>([]);
  const [stats, setStats] = useState<{ shops: number; products: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    catalogueApi
      .categoriesGlobal()
      .then((cats) => { if (!cancelled) setCategories(cats.slice(0, 6)); })
      .catch(() => { if (!cancelled) setCategories([]); });
    Promise.all([shopsApi.publicList(), catalogueApi.allProducts({ limit: 1 })])
      .then(([shops, page]) => {
        if (!cancelled) setStats({ shops: shops.length, products: page.pagination.total });
      })
      .catch(() => { if (!cancelled) setStats(null); });
    return () => { cancelled = true; };
  }, []);

  return (
    <section
      id="hero"
      className="relative overflow-hidden bg-midnight-950 pb-12 pt-20 sm:pb-16 sm:pt-24"
    >
      <div className="gold-grid pointer-events-none absolute inset-0 opacity-20" aria-hidden="true" />

      <Container size="wide" className="relative z-10">
        <div className="mx-auto max-w-4xl text-center">
          {/* Headline principale */}
          <h1 className="font-display text-4xl min-[400px]:text-5xl sm:text-6xl lg:text-7xl font-semibold leading-[1.08] tracking-tight text-ivory-50">
            <span className="block">{t.hero.titleLine1}</span>
            <span className="mt-1 block text-gold-400">{t.hero.titleLine2}</span>
          </h1>

          {/* Sous-titre */}
          <p className="mx-auto mt-5 max-w-2xl px-2 text-base leading-relaxed text-ivory-50/80 sm:text-xl">
            {t.hero.subtitle}
          </p>

          {/* Barre de recherche centrale */}
          <div className="mx-auto mt-8 max-w-2xl">
            <SearchAutocomplete
              variant="hero"
              placeholder={t.hero.searchPlaceholder}
            />
          </div>

          {/* Catégories populaires réelles — liens directs indexables */}
          {categories.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {categories.map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/categorie/${encodeURIComponent(cat.slug)}`}
                  className="zenn-focus-ring inline-flex min-h-[38px] items-center rounded-[10px] border border-white/15 bg-white/5 px-4 py-1.5 text-xs sm:text-sm font-medium text-ivory-50/90 transition-colors duration-200 hover:border-gold-400/60 hover:bg-gold-400/10 hover:text-gold-300"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          )}

          {/* CTAs principaux hiérarchisés */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
            <Link
              href="/marketplace"
              className="zenn-focus-ring inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[10px] bg-gold-400 px-8 text-base font-semibold text-midnight-950 transition-colors duration-200 hover:bg-gold-300 sm:w-auto"
            >
              <span>{t.hero.ctaExplore}</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>

            <Link
              href="/inscription?role=seller"
              className="zenn-focus-ring inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[10px] border border-gold-400/40 bg-transparent px-8 text-base font-semibold text-ivory-50 transition-colors duration-200 hover:border-gold-400/75 hover:bg-white/5 sm:w-auto"
            >
              {t.hero.ctaOpenStore}
            </Link>
          </div>

          {/* Preuves & statistiques réelles synthétiques */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-ivory-50/65">
            <span className="inline-flex items-center gap-1.5">
              <IconCheck className="h-4 w-4 text-gold-400" />
              {t.hero.trust2}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <IconCheck className="h-4 w-4 text-gold-400" />
              {t.hero.trust1}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <IconCheck className="h-4 w-4 text-gold-400" />
              {t.hero.trust3}
            </span>
            {stats && (stats.shops > 0 || stats.products > 0) && (
              <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/20 bg-gold-400/10 px-3.5 py-1 font-mono text-xs text-gold-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                {stats.shops} {t.hero.activeShops} · {stats.products.toLocaleString()} {t.hero.products}
              </span>
            )}
          </div>
        </div>
      </Container>

      {/* Ligne de transition vers la marketplace claire */}
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold-400/30 to-transparent" />
    </section>
  );
}
