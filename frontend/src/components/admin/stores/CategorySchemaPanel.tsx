"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Icon } from "@/components/dashboard/icons";
import { adminApi, metadataApi } from "@/lib/api";
import type { ApiAttribute } from "@/lib/api";
import type { AdminStoreCategory } from "@/types/admin";
import { cn } from "@/lib/utils";

/**
 * Catégories d'une boutique & qualité de leurs fiches.
 * ---------------------------------------------------------------------------
 * Chaque boutique organise ses catégories comme elle l'entend : la
 * plateforme n'impose aucune taxonomie. En revanche, elle décrit les
 * INFORMATIONS GOUVERNÉES attendues sur les fiches produits ("un tissu a une
 * composition et un grammage"), et elle mesure l'écart entre ce qui est
 * attendu et ce qui est réellement renseigné.
 *
 * C'est ce panneau qui remplace l'ancien écran « Métadonnées » : on ne
 * liste pas des métadonnées, on agit sur la qualité des fiches du vendeur.
 */
export default function CategorySchemaPanel({ boutiqueId }: { boutiqueId: string }) {
  const [categories, setCategories] = useState<AdminStoreCategory[] | null>(null);
  const [attributes, setAttributes] = useState<ApiAttribute[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<
    Record<string, { attached: boolean; isRequired: boolean }>
  >({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "ko"; text: string } | null>(null);

  const flash = useCallback((tone: "ok" | "ko", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, attrs] = await Promise.all([
        adminApi.storeCategories(boutiqueId),
        metadataApi.listAttributes(),
      ]);
      setCategories(cats.categories);
      setAttributes(attrs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setLoading(false);
    }
  }, [boutiqueId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => categories?.find((c) => c.id === selectedId) ?? null,
    [categories, selectedId],
  );

  const select = useCallback(
    (category: AdminStoreCategory) => {
      setSelectedId(category.id);
      const next: Record<string, { attached: boolean; isRequired: boolean }> = {};
      for (const attribute of attributes ?? []) {
        const link = category.attributes.find(
          (a) => a.attributeDefinitionId === attribute.id,
        );
        next[attribute.id] = {
          attached: Boolean(link),
          isRequired: link?.isRequired ?? false,
        };
      }
      setDraft(next);
    },
    [attributes],
  );

  const toggle = (attributeId: string, attached: boolean) => {
    setDraft((prev) => ({
      ...prev,
      [attributeId]: {
        attached,
        isRequired: attached ? prev[attributeId]?.isRequired ?? false : false,
      },
    }));
  };

  const toggleRequired = (attributeId: string) => {
    setDraft((prev) => ({
      ...prev,
      [attributeId]: {
        attached: true,
        isRequired: !(prev[attributeId]?.isRequired ?? false),
      },
    }));
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const payload = Object.entries(draft)
        .filter(([, v]) => v.attached)
        .map(([attributeDefinitionId, v], index) => ({
          attributeDefinitionId,
          isRequired: v.isRequired,
          displayOrder: index,
        }));
      await metadataApi.setCategoryAttributes(selected.id, payload);
      flash("ok", `Schéma de « ${selected.name} » enregistré.`);
      await load();
    } catch (e) {
      flash("ko", e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !categories) {
    return <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />;
  }

  return (
    <DashboardCard className="overflow-hidden">
      <CardHeader
        title="Catégories & qualité des fiches"
        subtitle="Ce que la plateforme attend comme information gouvernée sur les fiches produits de chaque catégorie — et l'écart avec ce qui est réellement renseigné."
      />

      <div className="border-t border-line/70 p-5">
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            <Icon name="alert" size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div
            className={cn(
              "mb-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium",
              notice.tone === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-red-200 bg-red-50 text-red-700",
            )}
          >
            <Icon
              name={notice.tone === "ok" ? "checkCircle" : "alert"}
              size={16}
              className="shrink-0"
            />
            <span>{notice.text}</span>
          </div>
        )}

        {!categories?.length ? (
          <EmptyState
            icon="store"
            title="Cette boutique n'a pas encore de catégorie"
            description="Chaque boutique organise son catalogue comme elle l'entend. Dès qu'elle crée ses catégories, vous pouvez y décrire les informations attendues sur ses fiches."
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
            {/* Catégories de la boutique */}
            <div className="flex flex-col gap-2">
              {categories.map((category) => {
                const isSelected = category.id === selectedId;
                const coverage =
                  category.requiredCount > 0 && category.activeProducts > 0
                    ? Math.round(
                        (category.completeProducts / category.activeProducts) * 100,
                      )
                    : null;
                return (
                  <button
                    key={category.id}
                    onClick={() => select(category)}
                    className={cn(
                      "rounded-xl border px-3.5 py-3 text-left transition-colors",
                      isSelected
                        ? "border-blue-700 bg-blue-50/70"
                        : "border-line bg-surface hover:border-gold-mid",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-ink-950">{category.name}</p>
                      <span className="font-mono text-[11px] text-ink-400">
                        {category.productsCount} produits
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-400">
                      {category.slug}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="font-mono text-[11px] text-ink-500">
                        {category.attributesCount} attribut
                        {category.attributesCount > 1 ? "s" : ""}
                        {category.requiredCount > 0
                          ? ` · ${category.requiredCount} obligatoire${category.requiredCount > 1 ? "s" : ""}`
                          : ""}
                      </span>
                      {coverage !== null && (
                        <span
                          className={cn(
                            "ml-auto rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                            coverage >= 80
                              ? "bg-emerald-50 text-emerald-700"
                              : coverage >= 40
                                ? "bg-amber-50 text-amber-700"
                                : "bg-red-50 text-red-700",
                          )}
                        >
                          {coverage}% conformes
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Schéma de la catégorie sélectionnée */}
            {selected ? (
              <div className="rounded-2xl border border-line bg-ivory-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink-950">
                      Schéma attendu — {selected.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-500">
                      Le vendeur verra ces champs dans son formulaire produit, et
                      ils alimenteront la fiche technique publique et la
                      recherche à facettes.
                    </p>
                  </div>
                  <button
                    onClick={save}
                    disabled={saving}
                    className="rounded-xl bg-midnight-950 px-4 py-2 text-xs font-semibold text-gold-300 transition hover:bg-midnight-800 disabled:opacity-60"
                  >
                    {saving ? "Enregistrement…" : "Enregistrer le schéma"}
                  </button>
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {(attributes ?? []).map((attribute) => {
                    const state = draft[attribute.id] ?? {
                      attached: false,
                      isRequired: false,
                    };
                    return (
                      <div
                        key={attribute.id}
                        className={cn(
                          "rounded-xl border px-3 py-2.5",
                          state.attached
                            ? "border-blue-200 bg-white"
                            : "border-line bg-white/60",
                        )}
                      >
                        <label className="flex cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={state.attached}
                            onChange={(e) => toggle(attribute.id, e.target.checked)}
                            className="h-4 w-4 rounded border-line text-blue-700 focus:ring-blue-200"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-ink-900">
                              {attribute.label}
                            </span>
                            <span className="block font-mono text-[11px] text-ink-400">
                              {attribute.key} · {attribute.dataType}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleRequired(attribute.id)}
                            disabled={!state.attached}
                            className={cn(
                              "shrink-0 rounded-lg px-2 py-1 font-mono text-[10px] font-semibold transition",
                              state.attached
                                ? state.isRequired
                                  ? "bg-terracotta/10 text-terracotta"
                                  : "bg-ink-50 text-ink-500 hover:text-ink-800"
                                : "cursor-not-allowed bg-ink-50 text-ink-300",
                            )}
                          >
                            {state.isRequired ? "obligatoire" : "facultatif"}
                          </button>
                        </label>
                      </div>
                    );
                  })}
                </div>

                {selected.requiredCount > 0 && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
                    <span>
                      {selected.completeProducts} produit
                      {selected.completeProducts > 1 ? "s" : ""} sur{" "}
                      {selected.activeProducts} renseignent tous les attributs
                      obligatoires de cette catégorie.
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-line bg-white/50 p-8 text-center text-sm text-ink-400">
                Choisissez une catégorie pour décrire les informations attendues
                sur ses fiches.
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardCard>
  );
}
