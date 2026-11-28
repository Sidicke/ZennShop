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

/**
 * Flux Google Merchant Center (RSS 2.0 + namespace g:).
 * Contient uniquement les produits publics publiés par des boutiques actives,
 * avec prix en XOF et disponibilité strictement alignés sur la fiche produit.
 */
export async function GET() {
  const items: string[] = [];
  let page = 1;
  while (page <= 20) {
    const res = await fetchPublicProducts({ page, limit: 50 });
    if (!res.items.length) break;

    for (const p of res.items) {
      const link = absoluteUrl(`/produit/${encodeURIComponent(p.slug)}`);
      const rawImg = p.images?.[0];
      const imageLink = rawImg
        ? rawImg.startsWith("http")
          ? rawImg
          : absoluteUrl(rawImg)
        : absoluteUrl("/images/placeholder-product.svg");
      const price = `${Math.round(Number(p.price) || 0)} ${SEO_CONFIG.currency}`;
      const availability = p.stock > 0 ? "in_stock" : "out_of_stock";
      const description = (p.description || p.name).replace(/\s+/g, " ").trim();

      items.push(`    <item>
      <g:id>${escapeXml(p.id)}</g:id>
      <g:title>${escapeXml(p.name)}</g:title>
      <g:description>${escapeXml(description)}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(imageLink)}</g:image_link>
      <g:price>${escapeXml(price)}</g:price>
      <g:availability>${availability}</g:availability>
      <g:condition>new</g:condition>${p.brand?.name || p.boutique?.name ? `\n      <g:brand>${escapeXml(p.brand?.name ?? p.boutique?.name ?? "")}</g:brand>` : ""}${p.category?.name ? `\n      <g:product_type>${escapeXml(p.category.name)}</g:product_type>` : ""}
    </item>`);
    }

    if (page >= res.pagination.totalPages) break;
    page += 1;
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(SEO_CONFIG.siteName)} — Catalogue Produits</title>
    <link>${escapeXml(SEO_CONFIG.siteUrl)}</link>
    <description>Flux produits public ${escapeXml(SEO_CONFIG.siteName)} (Bénin, devise XOF).</description>
${items.join("\n")}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
