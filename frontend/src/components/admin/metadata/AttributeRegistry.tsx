"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { EmptyState } from "@/components/dashboard/ui/EmptyState";
import { Field, TextInput, TextArea, SelectInput } from "@/components/dashboard/ui/Field";
import { Toggle } from "@/components/dashboard/ui/Toggle";
import { Icon } from "@/components/dashboard/icons";
import { cn } from "@/lib/utils";
import { metadataApi } from "@/lib/api";
import type {
  ApiAttribute,
  ApiAttributeDataType,
} from "@/lib/api";

const DATA_TYPES: Array<{ value: ApiAttributeDataType; label: string }> = [
  { value: "TEXT", label: "Texte" },
  { value: "NUMBER", label: "Nombre" },
  { value: "BOOLEAN", label: "Oui / Non" },
  { value: "ENUM", label: "Liste fermée" },
  { value: "DATE", label: "Date" },
];

const TYPE_LABEL: Record<ApiAttributeDataType, string> = {
  TEXT: "Texte",
  NUMBER: "Nombre",
  BOOLEAN: "Oui / Non",
  ENUM: "Liste fermée",
  DATE: "Date",
};

/**
 * Regroupe les catégories de boutique par univers (slug) : plusieurs
 * boutiques portent la même catégorie, on n'affiche donc pas le même slug
 * vingt-quatre fois — on affiche l'univers et combien de boutiques
 * l'appliquent.
 */
function groupBySlug(
  categories: ApiAttribute["categories"],
): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const category of categories) {
    counts.set(category.slug, (counts.get(category.slug) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

interface OptionDraft {
  id?: string;
  value: string;
  label: string;
}

interface AttributeDraft {
  id?: string;
  key: string;
  label: string;
  description: string;
  dataType: ApiAttributeDataType;
  unit: string;
  isRequired: boolean;
  isFilterable: boolean;
  isSearchable: boolean;
  isVariantAxis: boolean;
  isActive: boolean;
}

const EMPTY_DRAFT: AttributeDraft = {
  key: "",
  label: "",
  description: "",
  dataType: "TEXT",
  unit: "",
  isRequired: false,
  isFilterable: false,
  isSearchable: false,
  isVariantAxis: false,
  isActive: true,
};

/**
 * Le REGISTRE des attributs — le vocabulaire commun de la plateforme.
 * ---------------------------------------------------------------------------
 * Chaque attribut y est décrit une seule fois (clé, type, options,_units,
 * contraintes). Les boutiques l'appliquent ensuite à LEURS catégories :
 * la plateforme n'impose aucune taxonomie.
 *
 * Ce composant est intégré aux Paramètres de la plateforme : il n'est pas un
 * écran « voici les métadonnées », c'est l'outil qui permet de définir ce que
 * la plateforme attend comme information gouvernée sur les fiches produits.
 */
export default function AttributeRegistry() {
  const [attributes, setAttributes] = useState<ApiAttribute[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "ko"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAttributes(await metadataApi.listAttributes());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const flash = useCallback((tone: "ok" | "ko", text: string) => {
    setNotice({ tone, text });
    window.setTimeout(() => setNotice(null), 4000);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <Icon name="alert" size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium",
            notice.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700",
          )}
        >
          <Icon name={notice.tone === "ok" ? "checkCircle" : "alert"} size={16} className="shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      <RegistryTab
        attributes={attributes}
        loading={loading}
        onChanged={load}
        flash={flash}
      />
    </div>
  );
}

/* ===========================================================================
 * Onglet 1 — le registre
 * ========================================================================= */

function RegistryTab({
  attributes,
  loading,
  onChanged,
  flash,
}: {
  attributes: ApiAttribute[] | null;
  loading: boolean;
  onChanged: () => Promise<void>;
  flash: (tone: "ok" | "ko", text: string) => void;
}) {
  const [draft, setDraft] = useState<AttributeDraft | null>(null);
  const [options, setOptions] = useState<OptionDraft[]>([]);
  const [saving, setSaving] = useState(false);

  const startCreate = () => {
    setDraft({ ...EMPTY_DRAFT });
    setOptions([]);
  };

  const startEdit = (attribute: ApiAttribute) => {
    setDraft({
      id: attribute.id,
      key: attribute.key,
      label: attribute.label,
      description: attribute.description ?? "",
      dataType: attribute.dataType,
      unit: attribute.unit ?? "",
      isRequired: attribute.isRequired,
      isFilterable: attribute.isFilterable,
      isSearchable: attribute.isSearchable,
      isVariantAxis: attribute.isVariantAxis,
      isActive: attribute.isActive,
    });
    setOptions(
      attribute.options.map((o) => ({ id: o.id, value: o.value, label: o.label })),
    );
  };

  const submit = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const payload = {
        key: draft.key,
        label: draft.label,
        description: draft.description || undefined,
        dataType: draft.dataType,
        unit: draft.unit || undefined,
        isRequired: draft.isRequired,
        isFilterable: draft.isFilterable,
        isSearchable: draft.isSearchable,
        isVariantAxis: draft.isVariantAxis,
        isActive: draft.isActive,
      };

      if (draft.id) {
        await metadataApi.updateAttribute(draft.id, payload);
        // Les options sont gérées à part (une route par option)
        const existing = attributes?.find((a) => a.id === draft.id);
        const existingIds = new Set(existing?.options.map((o) => o.id) ?? []);
        for (const option of options) {
          if (!option.id) {
            await metadataApi.addOption(draft.id, {
              value: option.value,
              label: option.label || option.value,
            });
          }
        }
        for (const previous of existing?.options ?? []) {
          if (!options.some((o) => o.id === previous.id)) {
            await metadataApi.deleteOption(draft.id, previous.id);
          }
        }
        void existingIds;
        flash("ok", `Attribut « ${draft.label} » mis à jour.`);
      } else {
        await metadataApi.createAttribute({
          ...payload,
          options:
            draft.dataType === "ENUM"
              ? options
                  .filter((o) => o.value.trim())
                  .map((o) => ({ value: o.value.trim(), label: o.label.trim() || o.value.trim() }))
              : undefined,
        });
        flash("ok", `Attribut « ${draft.label} » créé.`);
      }
      setDraft(null);
      setOptions([]);
      await onChanged();
    } catch (e) {
      flash("ko", e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (attribute: ApiAttribute) => {
    try {
      await metadataApi.deleteAttribute(attribute.id);
      flash("ok", `Attribut « ${attribute.label} » supprimé.`);
      if (draft?.id === attribute.id) {
        setDraft(null);
        setOptions([]);
      }
      await onChanged();
    } catch (e) {
      flash(
        "ko",
        e instanceof Error
          ? e.message
          : "Suppression impossible (l’attribut porte encore des valeurs)",
      );
    }
  };

  if (loading && !attributes) {
    return <div className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />;
  }

  return (
    <div
      className={cn(
        "grid gap-6",
        draft ? "lg:grid-cols-[minmax(0,1fr)_400px]" : "grid-cols-1",
      )}
    >
      {/* Liste du registre */}
      <DashboardCard className="overflow-hidden">
        <CardHeader
          title="Attributs de la plateforme"
          subtitle={
            attributes
              ? `${attributes.length} attribut(s) déclaré(s) — chaque attribut existe une seule fois, déclaré par la plateforme.`
              : undefined
          }
          action={
            <button
              onClick={startCreate}
              className="flex items-center gap-1.5 rounded-lg bg-midnight-950 px-3 py-1.5 text-xs font-semibold text-gold-300 transition-transform hover:scale-[1.02] active:scale-95"
            >
              <Icon name="plus" size={13} /> Nouvel attribut
            </button>
          }
        />

        {attributes && attributes.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-y border-line bg-ink-50/60">
                  <th className="px-4 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-500">
                    Attribut
                  </th>
                  <th className="px-4 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-500">
                    Type
                  </th>
                  <th className="px-4 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-500">
                    Catégories
                  </th>
                  <th className="px-4 py-2.5 text-right font-mono text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-500">
                    Usage
                  </th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {attributes.map((attribute) => (
                  <tr
                    key={attribute.id}
                    className={cn(
                      "border-b border-line/70 transition-colors hover:bg-ink-50/50",
                      draft?.id === attribute.id && "bg-gold-wash/40",
                    )}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Icon name="tag" size={14} className="text-ink-400" />
                        <div>
                          <p className="text-sm font-semibold text-ink-950">
                            {attribute.label}
                          </p>
                          <p className="font-mono text-[11px] text-ink-400">
                            {attribute.key}
                            {attribute.unit ? ` · ${attribute.unit}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-ink-100 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-600">
                        {TYPE_LABEL[attribute.dataType]}
                      </span>
                      {!attribute.isActive && (
                        <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                          inactif
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-500">
                      {attribute.categories.length ? (
                        <div className="flex flex-wrap gap-1">
                          {groupBySlug(attribute.categories).map(([slug, n]) => (
                            <span
                              key={slug}
                              title={`${n} catégorie(s) de boutique « ${slug} »`}
                              className="rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-600"
                            >
                              {slug}
                              <span className="text-ink-400"> ×{n}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-ink-600">
                      {attribute.usageCount}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => startEdit(attribute)}
                          aria-label={`Modifier ${attribute.label}`}
                          className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-950"
                        >
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          onClick={() => void remove(attribute)}
                          aria-label={`Supprimer ${attribute.label}`}
                          className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon="tag"
            title="Aucun attribut déclaré"
            description="Déclarez les attributs métier de la marketplace : couleur, matière, garantie… Ils alimenteront les schémas de catégorie."
            action={
              <button
                onClick={startCreate}
                className="flex items-center gap-1.5 rounded-lg bg-midnight-950 px-3.5 py-2 text-xs font-semibold text-gold-300"
              >
                <Icon name="plus" size={13} /> Créer le premier attribut
              </button>
            }
          />
        )}
      </DashboardCard>

      {/* Éditeur */}
      {draft && (
        <DashboardCard className="h-fit p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink-950">
              {draft.id ? "Modifier l’attribut" : "Nouvel attribut"}
            </h2>
            <button
              onClick={() => {
                setDraft(null);
                setOptions([]);
              }}
              aria-label="Fermer"
              className="rounded-lg p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-950"
            >
              <Icon name="x" size={16} />
            </button>
          </div>

          <div className="flex flex-col gap-4">
            <Field label="Clé technique" hint="Identifiant stable utilisé par l'API et les filtres">
              <TextInput
                value={draft.key}
                onChange={(e) => setDraft({ ...draft, key: e.target.value })}
                placeholder="couleur"
              />
            </Field>

            <Field label="Libellé affiché">
              <TextInput
                value={draft.label}
                onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                placeholder="Couleur"
              />
            </Field>

            <Field label="Type de donnée">
              <SelectInput
                value={draft.dataType}
                onChange={(e) =>
                  setDraft({ ...draft, dataType: e.target.value as ApiAttributeDataType })
                }
              >
                {DATA_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </SelectInput>
            </Field>

            <Field label="Unité" hint="Affichée après la valeur (g, cm, mois…)">
              <TextInput
                value={draft.unit}
                onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                placeholder="g"
              />
            </Field>

            <Field label="Description">
              <TextArea
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Ce que décrit cet attribut…"
                className="min-h-16"
              />
            </Field>

            {draft.dataType === "ENUM" && (
              <div>
                <span className="mb-1.5 block font-mono text-xs font-semibold uppercase tracking-[0.15em] text-ink-600">
                  Valeurs possibles
                </span>
                <div className="flex flex-col gap-2">
                  {options.map((option, index) => (
                    <div key={option.id ?? `new-${index}`} className="flex gap-2">
                      <TextInput
                        value={option.value}
                        onChange={(e) => {
                          const next = [...options];
                          next[index] = { ...option, value: e.target.value };
                          setOptions(next);
                        }}
                        placeholder="noir"
                        className="w-1/3"
                      />
                      <TextInput
                        value={option.label}
                        onChange={(e) => {
                          const next = [...options];
                          next[index] = { ...option, label: e.target.value };
                          setOptions(next);
                        }}
                        placeholder="Noir"
                        className="flex-1"
                      />
                      <button
                        onClick={() => setOptions(options.filter((_, i) => i !== index))}
                        aria-label="Retirer la valeur"
                        className="rounded-lg px-2 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      >
                        <Icon name="x" size={14} />
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => setOptions([...options, { value: "", label: "" }])}
                    className="flex w-fit items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-1.5 text-xs font-semibold text-ink-500 transition-colors hover:border-gold-mid hover:text-gold-strong"
                  >
                    <Icon name="plus" size={13} /> Ajouter une valeur
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 rounded-xl border border-line bg-ink-50/40 p-4">
              <Toggle
                checked={draft.isFilterable}
                onChange={(v) => setDraft({ ...draft, isFilterable: v })}
                label="Filtrable"
                description="Génère une facette de recherche dans le catalogue."
              />
              <Toggle
                checked={draft.isSearchable}
                onChange={(v) => setDraft({ ...draft, isSearchable: v })}
                label="Indexé dans la recherche"
                description="Le contenu de l'attribut participe à la recherche plein texte."
              />
              <Toggle
                checked={draft.isVariantAxis}
                onChange={(v) => setDraft({ ...draft, isVariantAxis: v })}
                label="Axe de variation"
                description="Taille, couleur… alimente la construction des variantes."
              />
              <Toggle
                checked={draft.isRequired}
                onChange={(v) => setDraft({ ...draft, isRequired: v })}
                label="Obligatoire par défaut"
                description="Surchargeable catégorie par catégorie."
              />
              <Toggle
                checked={draft.isActive}
                onChange={(v) => setDraft({ ...draft, isActive: v })}
                label="Actif"
                description="Un attribut inactif disparaît des schémas et des formulaires."
              />
            </div>

            <button
              onClick={() => void submit()}
              disabled={saving || !draft.key || !draft.label}
              className="flex items-center justify-center gap-2 rounded-xl bg-midnight-950 px-4 py-2.5 text-sm font-semibold text-gold-300 transition-all hover:bg-midnight-900 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? "Enregistrement…" : draft.id ? "Enregistrer" : "Créer l’attribut"}
            </button>
          </div>
        </DashboardCard>
      )}
    </div>
  );
}
