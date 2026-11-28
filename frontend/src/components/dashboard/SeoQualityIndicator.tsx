"use client";

import { useMemo } from "react";
import { DsBadge } from "@/components/design-system";

/**
 * Indicateur non bloquant de qualité SEO pour les fiches produits vendeur.
 * Encourage un titre clair, une description informative, une catégorie et des images
 * sans jamais bloquer la publication ni générer de contenu mensonger.
 */
export function SeoQualityIndicator({
  name,
  description,
  price,
  imagesCount,
  hasCategory,
  brandName,
}: {
  name: string;
  description: string;
  price: number;
  imagesCount: number;
  hasCategory: boolean;
  brandName?: string;
}) {
  const checks = useMemo(() => {
    const cleanName = name.trim();
    const cleanDesc = description.trim();
    return [
      {
        label: "Titre descriptif (15 à 70 caractères)",
        ok: cleanName.length >= 15 && cleanName.length <= 70,
      },
      {
        label: "Description détaillée (≥ 80 caractères)",
        ok: cleanDesc.length >= 80,
      },
      {
        label: "Au moins 1 image produit",
        ok: imagesCount >= 1,
      },
      {
        label: "Catégorie assignée",
        ok: hasCategory,
      },
      {
        label: "Prix FCFA renseigné",
        ok: price > 0,
      },
    ];
  }, [name, description, price, imagesCount, hasCategory]);

  const score = Math.round(
    (checks.filter((c) => c.ok).length / checks.length) * 100,
  );
  const previewTitle = `${name.trim() || "Nom du produit"} au Bénin | ZennShop`;
  const previewDesc =
    description.trim().slice(0, 150) ||
    "Ajoutez une description précise (modèle, état, capacité, garantie) pour améliorer votre visibilité sur Google.";

  return (
    <section
      aria-label="Qualité SEO de la fiche"
      className="rounded-[14px] border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink-950">
            Qualité de la fiche &amp; aperçu Google
          </h3>
          <p className="text-xs text-ink-500">
            Indicateur informatif pour le référencement naturel (n’empêche pas la publication).
          </p>
        </div>
        <DsBadge tone={score >= 80 ? "success" : score >= 60 ? "gold" : "neutral"}>
          <span className="font-mono tabular-nums">{score}%</span>
        </DsBadge>
      </div>

      {/* Aperçu SERP Google */}
      <div className="mt-4 rounded-[10px] border border-line bg-paper p-3.5">
        <p className="truncate font-mono text-[11px] text-ink-500">
          zennshop.bj › produit › {(name.trim() || "mon-produit").toLowerCase().replace(/[^a-z0-9]+/g, "-")}
        </p>
        <p className="mt-0.5 truncate text-sm font-semibold text-blue-700">
          {previewTitle}
        </p>
        <p className="mt-1 line-clamp-2 text-xs text-ink-600">
          {previewDesc}
          {brandName ? ` · Marque : ${brandName}` : ""}
        </p>
      </div>

      {/* Liste de repères */}
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {checks.map((c) => (
          <li
            key={c.label}
            className="flex items-center gap-2 text-xs text-ink-700"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${c.ok ? "bg-african-green" : "bg-ink-300"}`}
            />
            <span>{c.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
