"use client";

import { useEffect, useState } from "react";
import { metadataApi } from "@/lib/api";
import type { ApiFacet } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/**
 * Facettes de filtrage du catalogue — les attributs « filtrables » que la
 * plateforme a déclarés pour la catégorie consultée.
 *
 * Chaque valeur cochée devient un filtre `clé:valeur` transmis au backend,
 * qui le traduit en contrainte SQL sur les valeurs d'attributs. Le compteur
 * affiché vient du même calcul : il ne peut pas Mentir sur le résultat.
 */
export default function MarketplaceFacets({
  category,
  selected,
  onChange,
}: {
  category: string | null;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [facets, setFacets] = useState<ApiFacet[] | null>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setFacets(null);
    metadataApi
      .facets(category ?? undefined)
      .then((res) => {
        if (!cancelled) setFacets(res.facets ?? []);
      })
      .catch(() => {
        if (!cancelled) setFacets([]);
      });
    return () => {
      cancelled = true;
    };
  }, [category]);

  if (!facets || facets.length === 0) return null;

  const isSelected = (key: string, value: string) =>
    selected.includes(`${key}:${value}`);

  const toggle = (key: string, value: string) => {
    const token = `${key}:${value}`;
    onChange(
      selected.includes(token)
        ? selected.filter((s) => s !== token)
        : [...selected, token],
    );
  };

  const setBound = (key: string, bound: "min" | "max", raw: string) => {
    const prefix = bound === "min" ? ">=" : "<=";
    const token = `${key}:${prefix}${raw}`;
    const others = selected.filter(
      (s) => !(s.startsWith(`${key}:>=`) || s.startsWith(`${key}:<=`)),
    );
    onChange(raw.trim() ? [...others, token] : others);
  };

  const boundValue = (key: string, bound: "min" | "max") => {
    const prefix = bound === "min" ? ">=" : "<=";
    const found = selected.find((s) => s.startsWith(`${key}:${prefix}`));
    return found ? found.slice(`${key}:${prefix}`.length) : "";
  };

  return (
    <div className="mt-4 rounded-2xl border border-midnight-950/10 bg-white/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="font-display text-sm font-bold text-midnight-950">
          Filtrer par caractéristiques
          {selected.length > 0 && (
            <span className="ml-2 rounded-full bg-midnight-950 px-2 py-0.5 font-mono text-[10px] font-bold text-gold-300">
              {selected.length}
            </span>
          )}
        </span>
        <span className="font-mono text-xs text-midnight-950/50">
          {open ? "Masquer" : "Afficher"}
        </span>
      </button>

      {open && (
        <div className="grid gap-5 border-t border-midnight-950/8 px-4 py-4 sm:grid-cols-2 lg:grid-cols-3">
          {facets.map((facet) => (
            <fieldset key={facet.id}>
              <legend className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-midnight-950/55">
                {facet.label}
                {facet.unit ? ` (${facet.unit})` : ""}
              </legend>

              {facet.type === "range" ? (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    value={boundValue(facet.key, "min")}
                    onChange={(e) => setBound(facet.key, "min", e.target.value)}
                    placeholder={facet.min !== null ? String(facet.min) : "min"}
                    aria-label={`${facet.label} minimum`}
                    className="w-24 rounded-lg border border-midnight-950/12 bg-white px-2.5 py-1.5 text-xs text-midnight-950"
                  />
                  <span className="text-xs text-midnight-950/40">–</span>
                  <input
                    type="number"
                    value={boundValue(facet.key, "max")}
                    onChange={(e) => setBound(facet.key, "max", e.target.value)}
                    placeholder={facet.max !== null ? String(facet.max) : "max"}
                    aria-label={`${facet.label} maximum`}
                    className="w-24 rounded-lg border border-midnight-950/12 bg-white px-2.5 py-1.5 text-xs text-midnight-950"
                  />
                </div>
              ) : (
                <div className="mt-2 flex flex-col gap-1">
                  {(facet.values ?? [])
                    .filter((v) => v.count > 0 || isSelected(facet.key, v.value))
                    .slice(0, 12)
                    .map((value) => (
                      <label
                        key={value.value}
                        className="flex cursor-pointer items-center gap-2 py-0.5 text-sm text-midnight-950/75"
                      >
                        <input
                          type="checkbox"
                          checked={isSelected(facet.key, value.value)}
                          onChange={() => toggle(facet.key, value.value)}
                          className="h-3.5 w-3.5 cursor-pointer accent-[var(--color-midnight-950)]"
                        />
                        <span className="flex-1 truncate">{value.label}</span>
                        <span
                          className={cn(
                            "font-mono text-[11px]",
                            value.count > 0 ? "text-midnight-950/45" : "text-midnight-950/25",
                          )}
                        >
                          {value.count}
                        </span>
                      </label>
                    ))}
                  {(facet.values ?? []).length === 0 && (
                    <p className="text-xs text-midnight-950/40">
                      Aucune valeur disponible pour le moment.
                    </p>
                  )}
                </div>
              )}
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}
