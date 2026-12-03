/**
 * Couche API — Métadonnées
 * ---------------------------------------------------------------------------
 * Le système de gestion des métadonnées a trois versants :
 *
 *  - ADMIN      : le registre des attributs (vocabulaire commun de la
 *                 plateforme) et le schéma que chaque catégorie de BOUTIQUE
 *                 attend. La plateforme n'impose aucune taxonomie : chaque
 *                 boutique organise ses catégories comme elle l'entend.
 *  - VENDEUR    : le schéma de sa catégorie (formulaire produit), les valeurs
 *                 saisies et l'historique des modifications.
 *  - PUBLIC     : le schéma public d'un univers de catalogue et les facettes
 *                 de filtrage du catalogue.
 *
 * Le dictionnaire de données, lui, n'est PAS un écran : c'est un document
 * d'équipe (`docs/dictionnaire-de-donnees.md`), généré depuis le code.
 */

import { apiFetch } from "./http";
import type {
  ApiAttribute,
  ApiAttributeDataType,
  ApiAttributeOption,
  ApiCategorySchema,
  ApiChangeLogEntry,
  ApiFacet,
  ApiProductAttribute,
  ApiShopCategorySchema,
} from "./types";

export interface AttributeOptionInput {
  value: string;
  label?: string;
  displayOrder?: number;
}

export interface AttributeInput {
  key: string;
  label: string;
  description?: string;
  dataType: ApiAttributeDataType;
  unit?: string;
  isRequired?: boolean;
  isFilterable?: boolean;
  isSearchable?: boolean;
  isVariantAxis?: boolean;
  isActive?: boolean;
  displayOrder?: number;
  options?: AttributeOptionInput[];
}

export const metadataApi = {
  /* ===== ADMIN — registre ===== */

  /** Registre complet des attributs */
  listAttributes() {
    return apiFetch<ApiAttribute[]>("/admin/metadata/attributes");
  },

  createAttribute(input: AttributeInput) {
    return apiFetch<ApiAttribute>("/admin/metadata/attributes", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  updateAttribute(id: string, input: Partial<AttributeInput>) {
    return apiFetch<ApiAttribute>(
      `/admin/metadata/attributes/${encodeURIComponent(id)}`,
      { method: "PATCH", body: JSON.stringify(input) },
    );
  },

  /** Supprime un attribut (refusé s'il porte encore des valeurs) */
  deleteAttribute(id: string, force = false) {
    return apiFetch<{ success: boolean; deletedValues: number }>(
      `/admin/metadata/attributes/${encodeURIComponent(id)}${force ? "?force=true" : ""}`,
      { method: "DELETE" },
    );
  },

  addOption(attributeId: string, input: AttributeOptionInput) {
    return apiFetch<ApiAttributeOption>(
      `/admin/metadata/attributes/${encodeURIComponent(attributeId)}/options`,
      { method: "POST", body: JSON.stringify(input) },
    );
  },

  updateOption(
    attributeId: string,
    optionId: string,
    input: Partial<AttributeOptionInput>,
  ) {
    return apiFetch<ApiAttributeOption>(
      `/admin/metadata/attributes/${encodeURIComponent(attributeId)}/options/${encodeURIComponent(optionId)}`,
      { method: "PATCH", body: JSON.stringify(input) },
    );
  },

  deleteOption(attributeId: string, optionId: string) {
    return apiFetch<{ success: boolean; detachedProducts: number }>(
      `/admin/metadata/attributes/${encodeURIComponent(attributeId)}/options/${encodeURIComponent(optionId)}`,
      { method: "DELETE" },
    );
  },

  /* ===== ADMIN — schémas par catégorie de boutique ===== */

  /**
   * Les catégories des boutiques et le schéma d'attributs qu'elles portent.
   * La taxonomie appartient à chaque boutique : la plateforme ne fait que
   * décrire les informations gouvernées attendues sur les fiches.
   */
  listCategories(params?: { boutiqueId?: string; q?: string }) {
    const query = new URLSearchParams();
    if (params?.boutiqueId) query.set("boutiqueId", params.boutiqueId);
    if (params?.q) query.set("q", params.q);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return apiFetch<ApiShopCategorySchema[]>(
      `/admin/metadata/categories${suffix}`,
    );
  },

  /** Remplace le schéma d'attributs d'une catégorie de boutique */
  setCategoryAttributes(
    id: string,
    attributes: Array<{
      attributeDefinitionId: string;
      isRequired?: boolean;
      displayOrder?: number;
    }>,
  ) {
    return apiFetch<ApiCategorySchema["attributes"]>(
      `/admin/metadata/categories/${encodeURIComponent(id)}/attributes`,
      { method: "PUT", body: JSON.stringify({ attributes }) },
    );
  },

  /* ===== ADMIN — traçabilité ===== */

  productHistory(productId: string) {
    return apiFetch<ApiChangeLogEntry[]>(
      `/admin/metadata/changelog/${encodeURIComponent(productId)}`,
    );
  },

  /* ===== VENDEUR ===== */

  /** Schéma attendu par une catégorie boutique (formulaire produit) */
  categorySchema(categoryId: string) {
    return apiFetch<ApiCategorySchema>(
      `/metadata/categories/${encodeURIComponent(categoryId)}/schema`,
    );
  },

  /** Schéma + valeurs d'attributs d'un produit */
  productMetadata(boutiqueId: string, productId: string) {
    return apiFetch<{
      product: {
        id: string;
        name: string;
        slug: string;
        categoryId: string | null;
        extraMetadata: Record<string, string | number | boolean> | null;
        category: { id: string; name: string; slug: string } | null;
      };
      schema: ApiCategorySchema["attributes"];
      attributes: ApiProductAttribute[];
    }>(
      `/metadata/boutique/${encodeURIComponent(boutiqueId)}/products/${encodeURIComponent(productId)}/attributes`,
    );
  },

  productHistoryForSeller(boutiqueId: string, productId: string) {
    return apiFetch<ApiChangeLogEntry[]>(
      `/metadata/boutique/${encodeURIComponent(boutiqueId)}/products/${encodeURIComponent(productId)}/history`,
    );
  },

  /* ===== PUBLIC ===== */

  publicSchema(slug: string) {
    return apiFetch<ApiCategorySchema>(
      `/metadata/public/categories/${encodeURIComponent(slug)}/schema`,
    );
  },

  facets(category?: string) {
    const suffix = category ? `?category=${encodeURIComponent(category)}` : "";
    return apiFetch<{
      category: { id: string; name: string; slug: string } | null;
      facets: ApiFacet[];
    }>(`/metadata/public/facets${suffix}`);
  },
};
