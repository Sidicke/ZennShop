import { SEO_CONFIG } from "./config";
import type {
  ApiBoutiqueCard,
  ApiCataloguePage,
  ApiCategoryCount,
  ApiProductDetail,
  ApiPublicShop,
} from "@/lib/api/types";

/**
 * Fetcher serveur SSR / ISR sans état client.
 * N'expose jamais de tokens privés ou de données non publiques.
 */
async function fetchPublicJson<T>(
  path: string,
  revalidate = 60,
): Promise<T | null> {
  try {
    const res = await fetch(`${SEO_CONFIG.apiUrl}${path}`, {
      next: { revalidate },
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchPublicProductBySlug(
  slug: string,
): Promise<ApiProductDetail | null> {
  return fetchPublicJson<ApiProductDetail>(
    `/products/public/by-slug/${encodeURIComponent(slug)}`,
    60,
  );
}

export async function fetchPublicBoutiqueProduct(
  boutiqueSlug: string,
  productSlug: string,
): Promise<ApiProductDetail | null> {
  return fetchPublicJson<ApiProductDetail>(
    `/products/public/boutique/${encodeURIComponent(boutiqueSlug)}/${encodeURIComponent(productSlug)}`,
    60,
  );
}

export async function fetchPublicBoutiqueBySlug(
  slug: string,
): Promise<ApiPublicShop | null> {
  return fetchPublicJson<ApiPublicShop>(
    `/boutiques/public/${encodeURIComponent(slug)}`,
    60,
  );
}

export async function fetchPublicBoutiques(): Promise<ApiBoutiqueCard[]> {
  return (await fetchPublicJson<ApiBoutiqueCard[]>(`/boutiques/public`, 120)) ?? [];
}

export async function fetchPublicCategories(): Promise<ApiCategoryCount[]> {
  return (await fetchPublicJson<ApiCategoryCount[]>(`/products/public/categories`, 120)) ?? [];
}

export async function fetchPublicProducts(params: {
  page?: number;
  limit?: number;
  category?: string;
  search?: string;
  sort?: string;
} = {}): Promise<ApiCataloguePage> {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.category) qs.set("category", params.category);
  if (params.search) qs.set("search", params.search);
  if (params.sort) qs.set("sort", params.sort);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const data = await fetchPublicJson<ApiCataloguePage>(`/products/public${query}`, 60);
  return (
    data ?? {
      items: [],
      pagination: { page: params.page ?? 1, limit: params.limit ?? 20, total: 0, totalPages: 0 },
    }
  );
}
