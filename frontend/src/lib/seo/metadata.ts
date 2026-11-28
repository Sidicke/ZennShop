import type { Metadata } from "next";
import { absoluteUrl, SEO_CONFIG } from "./config";
import type { ApiProductDetail, ApiPublicShop } from "@/lib/api/types";

function formatFcfa(amount: number | string): string {
  const n = Math.round(Number(amount) || 0);
  return `${n.toLocaleString("fr-FR")} FCFA`;
}

function cleanText(input: string | null | undefined, maxLen = 155): string {
  const txt = (input ?? "").replace(/\s+/g, " ").trim();
  if (txt.length <= maxLen) return txt;
  return `${txt.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Génère les métadonnées SEO programmatiques d'un produit réel.
 * N'invente jamais de prix, localisation, marque ou disponibilité fictive.
 */
export function buildProductMetadata(
  product: ApiProductDetail,
  canonicalPath?: string,
): Metadata {
  const city = (product.boutique as { city?: string | null }).city?.trim();
  const countrySuffix = city ? `à ${city}` : "au Bénin";
  const title = `${product.name} ${countrySuffix} | ${SEO_CONFIG.siteName}`;
  const priceText = formatFcfa(product.price);
  const availability = product.stock > 0 ? "En stock" : "Temporairement épuisé";
  const descBase = product.description?.trim()
    ? `${cleanText(product.description, 100)} Prix : ${priceText} (${availability}) chez ${product.boutique.name}.`
    : `Découvrez ${product.name} proposé par ${product.boutique.name} sur ${SEO_CONFIG.siteName}. Prix : ${priceText} (${availability}).`;
  const description = cleanText(descBase, 160);
  const url = absoluteUrl(canonicalPath || `/produit/${product.slug}`);
  const firstImage = product.images?.[0]
    ? product.images[0].startsWith("http")
      ? product.images[0]
      : absoluteUrl(product.images[0])
    : undefined;

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      locale: SEO_CONFIG.defaultLocale,
      siteName: SEO_CONFIG.siteName,
      ...(firstImage ? { images: [{ url: firstImage, alt: product.name }] } : {}),
    },
    twitter: {
      card: firstImage ? "summary_large_image" : "summary",
      title,
      description,
      ...(firstImage ? { images: [firstImage] } : {}),
    },
  };
}

/**
 * Métadonnées programmatiques pour une boutique publique.
 */
export function buildBoutiqueMetadata(
  boutique: ApiPublicShop,
  canonicalPath?: string,
): Metadata {
  const cityLabel = boutique.city ? ` à ${boutique.city}` : "";
  const title = `${boutique.name}${cityLabel} | Boutique ${SEO_CONFIG.siteName}`;
  const description = cleanText(
    boutique.description ||
      `Découvrez le catalogue de ${boutique.name}${cityLabel} sur ${SEO_CONFIG.siteName} : produits authentiques, prix en FCFA et commande directe.`,
    160,
  );
  const url = absoluteUrl(canonicalPath || `/boutique/${boutique.slug}`);
  const cover = boutique.coverImage || boutique.logoImage;
  const imageUrl = cover
    ? cover.startsWith("http")
      ? cover
      : absoluteUrl(cover)
    : undefined;

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      locale: SEO_CONFIG.defaultLocale,
      siteName: SEO_CONFIG.siteName,
      ...(imageUrl ? { images: [{ url: imageUrl, alt: boutique.name }] } : {}),
    },
  };
}

/**
 * Métadonnées programmatiques pour une page catégorie indexable.
 */
export function buildCategoryMetadata(params: {
  name: string;
  slug: string;
  count: number;
  page?: number;
}): Metadata {
  const pageSuffix = params.page && params.page > 1 ? ` (Page ${params.page})` : "";
  const title = `${params.name} au Bénin${pageSuffix} | ${SEO_CONFIG.siteName}`;
  const description = cleanText(
    `Explorez ${params.count} produit${params.count > 1 ? "s" : ""} dans la catégorie ${params.name} sur ${SEO_CONFIG.siteName}. Prix en FCFA, vendeurs vérifiés au Bénin et livraison.`,
    160,
  );
  const canonical = absoluteUrl(
    params.page && params.page > 1
      ? `/categorie/${params.slug}?page=${params.page}`
      : `/categorie/${params.slug}`,
  );

  return {
    title,
    description,
    alternates: { canonical },
    robots: {
      index: params.count > 0,
      follow: true,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
      locale: SEO_CONFIG.defaultLocale,
      siteName: SEO_CONFIG.siteName,
    },
  };
}
