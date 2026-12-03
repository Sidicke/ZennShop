"use client";

import type { ApiProductAttribute } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/**
 * Fiche technique du produit — les métadonnées gouvernées.
 * ---------------------------------------------------------------------------
 * Deux sources, volontairement distinctes :
 *  - les ATTRIBUTS : décrits par la plateforme, validés par le serveur,
 *    affichés ici tels que le vendeur les a renseignés ;
 *  - les NOTES LIBRES : ce que le vendeur a saisi sans attribut déclaré
 *    (elles n'ont pas le même statut de gouvernance).
 *
 * Le composant ne s'affiche pas si le produit n'a aucune métadonnée : pas
 * de bloc vide, pas de « Aucune caractéristique ».
 */
export default function TechnicalSheet({
  attributes,
  extraMetadata,
  className,
  title = "Fiche technique",
}: {
  attributes?: ApiProductAttribute[] | null;
  extraMetadata?: Record<string, string | number | boolean> | null;
  className?: string;
  title?: string;
}) {
  const rows = (attributes ?? []).filter(
    (a) => a.value !== null && a.value !== undefined && String(a.value).trim() !== "",
  );
  const extras = Object.entries(extraMetadata ?? {}).filter(
    ([, value]) => value !== null && value !== undefined && String(value).trim() !== "",
  );

  if (!rows.length && !extras.length) return null;

  return (
    <section
      className={cn(
        "rounded-3xl border border-midnight-950/8 bg-white p-5 shadow-sm sm:p-6",
        className,
      )}
    >
      <h2 className="font-display text-lg font-bold text-midnight-950">{title}</h2>

      {rows.length > 0 && (
        <dl className="mt-4 divide-y divide-midnight-950/8">
          {rows.map((attribute) => (
            <div
              key={attribute.key}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5"
            >
              <dt className="text-sm font-medium text-midnight-950/60">{attribute.label}</dt>
              <dd className="text-sm font-semibold text-midnight-950">
                {attribute.displayValue || "—"}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {extras.length > 0 && (
        <dl className="mt-4 divide-y divide-midnight-950/8 border-t border-midnight-950/8 pt-1">
          {extras.map(([key, value]) => (
            <div
              key={key}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5"
            >
              <dt className="text-sm font-medium text-midnight-950/60">{key}</dt>
              <dd className="text-sm font-semibold text-midnight-950">{String(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
