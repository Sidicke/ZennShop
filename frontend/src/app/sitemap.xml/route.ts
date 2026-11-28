import { absoluteUrl, SEO_CONFIG } from "@/lib/seo/config";
import { fetchPublicProducts } from "@/lib/seo/server-api";

export const revalidate = 300;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const firstPage = await fetchPublicProducts({ page: 1, limit: 1 });
  const totalProducts = firstPage.pagination.total ?? 0;
  const chunkSize = SEO_CONFIG.maxSitemapUrlsPerFile;
  const productChunks = Math.max(1, Math.ceil(totalProducts / chunkSize));

  const sitemaps = [
    absoluteUrl("/sitemaps/static.xml"),
    absoluteUrl("/sitemaps/categories.xml"),
    absoluteUrl("/sitemaps/boutiques.xml"),
    ...Array.from({ length: productChunks }, (_, idx) =>
      absoluteUrl(`/sitemaps/products-${idx}.xml`),
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemaps
  .map(
    (loc) => `  <sitemap>
    <loc>${escapeXml(loc)}</loc>
  </sitemap>`,
  )
  .join("\n")}
</sitemapindex>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
