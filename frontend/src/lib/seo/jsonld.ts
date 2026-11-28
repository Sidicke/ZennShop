import { absoluteUrl, SEO_CONFIG } from "./config";
import type {
  ApiProductDetail,
  ApiPublicProduct,
  ApiPublicShop,
} from "@/lib/api/types";

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SEO_CONFIG.siteName,
    url: SEO_CONFIG.siteUrl,
    email: SEO_CONFIG.supportEmail,
    areaServed: {
      "@type": "Country",
      name: "Benin",
    },
  };
}

export function buildWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SEO_CONFIG.siteName,
    url: SEO_CONFIG.siteUrl,
    inLanguage: "fr",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SEO_CONFIG.siteUrl}/recherche?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/**
 * Construit un JSON-LD Schema.org Product valide et fidèle aux données visibles.
 * Identifie la boutique vendeuse comme entité `seller` indépendante.
 * N'émet AggregateRating / Review que si de vrais avis existent.
 */
export function buildProductJsonLd(
  product: ApiProductDetail,
  canonicalPath?: string,
) {
  const url = absoluteUrl(canonicalPath || `/produit/${product.slug}`);
  const images = (product.images ?? [])
    .filter(Boolean)
    .map((img) => (img.startsWith("http") ? img : absoluteUrl(img)));

  const reviews = product.reviews ?? [];
  const ratingCount = reviews.length;
  const ratingValue =
    ratingCount > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
            ratingCount
          ).toFixed(1),
        )
      : null;

  const boutiqueUrl = absoluteUrl(`/boutique/${product.boutique.slug}`);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description:
      product.description?.trim() ||
      `${product.name} proposé par ${product.boutique.name} sur ${SEO_CONFIG.siteName}.`,
    url,
    ...(images.length > 0 ? { image: images } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    ...(product.brand?.name
      ? { brand: { "@type": "Brand", name: product.brand.name } }
      : {}),
    ...(product.category?.name ? { category: product.category.name } : {}),
    offers: {
      "@type": "Offer",
      url,
      price: String(Math.round(Number(product.price) || 0)),
      priceCurrency: SEO_CONFIG.currency,
      availability:
        product.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        name: product.boutique.name,
        url: boutiqueUrl,
      },
    },
  };

  if (ratingCount > 0 && ratingValue !== null) {
    jsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue,
      reviewCount: ratingCount,
      bestRating: 5,
      worstRating: 1,
    };
    jsonLd.review = reviews.slice(0, 5).map((r) => ({
      "@type": "Review",
      author: {
        "@type": "Person",
        name: r.author || "Client ZennShop",
      },
      reviewRating: {
        "@type": "Rating",
        ratingValue: Number(r.rating),
        bestRating: 5,
        worstRating: 1,
      },
      ...(r.comment ? { reviewBody: r.comment } : {}),
      ...(r.createdAt ? { datePublished: r.createdAt } : {}),
    }));
  }

  return jsonLd;
}

export function buildBoutiqueJsonLd(boutique: ApiPublicShop) {
  const url = absoluteUrl(`/boutique/${boutique.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    name: boutique.name,
    url,
    description:
      boutique.description?.trim() ||
      `Boutique ${boutique.name} sur ${SEO_CONFIG.siteName}.`,
    ...(boutique.city || boutique.country
      ? {
          address: {
            "@type": "PostalAddress",
            ...(boutique.city ? { addressLocality: boutique.city } : {}),
            ...(boutique.country ? { addressCountry: boutique.country } : {}),
          },
        }
      : {}),
  };
}

export function buildCollectionPageJsonLd(params: {
  name: string;
  description: string;
  path: string;
  items: ApiPublicProduct[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: params.name,
    description: params.description,
    url: absoluteUrl(params.path),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: params.items.length,
      itemListElement: params.items.slice(0, 24).map((item, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: absoluteUrl(`/produit/${item.slug}`),
        name: item.name,
      })),
    },
  };
}
