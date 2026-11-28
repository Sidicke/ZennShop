import { absoluteUrl, SEO_CONFIG } from "@/lib/seo/config";
import {
  fetchPublicBoutiques,
  fetchPublicCategories,
  fetchPublicProducts,
} from "@/lib/seo/server-api";

export const revalidate = 300;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderUrlSet(
  entries: Array<{ loc: string; lastmod?: string; changefreq?: string; priority?: string }>,
): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (e) => `  <url>
    <loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `\n    <lastmod>${escapeXml(e.lastmod)}</lastmod>` : ""}${e.changefreq ? `\n    <changefreq>${e.changefreq}</changefreq>` : ""}${e.priority ? `\n    <priority>${e.priority}</priority>` : ""}
  </url>`,
  )
  .join("\n")}
</urlset>`;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ name: string }> },
) {
  const { name } = await context.params;
  const cleanName = name.replace(/\.xml$/i, "");

  let entries: Array<{ loc: string; lastmod?: string; changefreq?: string; priority?: string }> = [];

  if (cleanName === "static") {
    entries = [
      { loc: absoluteUrl("/"), changefreq: "daily", priority: "1.0" },
      { loc: absoluteUrl("/marketplace"), changefreq: "hourly", priority: "0.9" },
      { loc: absoluteUrl("/tarifs"), changefreq: "monthly", priority: "0.6" },
      { loc: absoluteUrl("/livraisons"), changefreq: "monthly", priority: "0.5" },
      { loc: absoluteUrl("/contact"), changefreq: "monthly", priority: "0.4" },
    ];
  } else if (cleanName === "categories") {
    const categories = await fetchPublicCategories();
    entries = categories
      .filter((c) => c.count > 0 && c.slug)
      .map((c) => ({
        loc: absoluteUrl(`/categorie/${encodeURIComponent(c.slug)}`),
        changefreq: "daily",
        priority: "0.8",
      }));
  } else if (cleanName === "boutiques") {
    const boutiques = await fetchPublicBoutiques();
    entries = boutiques
      .filter((b) => b.slug)
      .map((b) => ({
        loc: absoluteUrl(`/boutique/${encodeURIComponent(b.slug)}`),
        changefreq: "daily",
        priority: "0.8",
      }));
  } else if (cleanName.startsWith("products-")) {
    const chunkIdx = Number(cleanName.replace("products-", ""));
    if (!Number.isInteger(chunkIdx) || chunkIdx < 0) {
      return new Response("Not Found", { status: 404 });
    }
    const chunkSize = SEO_CONFIG.maxSitemapUrlsPerFile;
    const pageSize = 50;
    const pagesPerChunk = Math.ceil(chunkSize / pageSize);
    const startPage = chunkIdx * pagesPerChunk + 1;

    for (let p = startPage; p < startPage + pagesPerChunk; p++) {
      const res = await fetchPublicProducts({ page: p, limit: pageSize });
      if (!res.items.length) break;
      for (const item of res.items) {
        if (!item.slug) continue;
        const createdAt = (item as { createdAt?: string }).createdAt;
        entries.push({
          loc: absoluteUrl(`/produit/${encodeURIComponent(item.slug)}`),
          lastmod: createdAt ? new Date(createdAt).toISOString() : undefined,
          changefreq: "daily",
          priority: "0.7",
        });
      }
      if (p >= res.pagination.totalPages) break;
    }
  } else {
    return new Response("Not Found", { status: 404 });
  }

  return new Response(renderUrlSet(entries), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
