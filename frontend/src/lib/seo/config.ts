/**
 * Configuration SEO centralisée de ZennShop.
 * Utilise NEXT_PUBLIC_SITE_URL ou fallback sûr pour le rendu local / SSR.
 */
export const SEO_CONFIG = {
  siteName: "ZennShop",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "https://zennshop.bj").replace(/\/$/, ""),
  apiUrl: (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3000/api/v1").replace(/\/$/, ""),
  defaultLocale: "fr_BJ",
  language: "fr",
  country: "BJ",
  currency: "XOF",
  currencyLabel: "FCFA",
  supportEmail: "contact@zennshop.com",
  maxSitemapUrlsPerFile: 45000,
} as const;

export function absoluteUrl(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${SEO_CONFIG.siteUrl}${clean}`;
}
