import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/sections/Navbar";
import Footer from "@/components/sections/Footer";
import { PublicVisibilityGuard } from "@/components/shared/PublicVisibilityGuard";
import ProductPage from "@/components/marketplace/ProductPage";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildProductMetadata } from "@/lib/seo/metadata";
import { buildBreadcrumbJsonLd, buildProductJsonLd } from "@/lib/seo/jsonld";
import { fetchPublicProductBySlug, fetchPublicProducts } from "@/lib/seo/server-api";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await fetchPublicProductBySlug(slug);
  if (!product) {
    return {
      title: "Produit introuvable | ZennShop",
      robots: { index: false, follow: false },
    };
  }
  return buildProductMetadata(product, `/produit/${product.slug}`);
}

/**
 * /produit/:slug — Server Component SSR/ISR complet :
 * Expose dès le HTML initial le H1, description, prix XOF, disponibilité,
 * boutique, catégorie, données structurées JSON-LD et maillage interne.
 */
export default async function ProduitPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await fetchPublicProductBySlug(slug);
  if (!product) {
    notFound();
  }

  const similarRes = product.category?.slug
    ? await fetchPublicProducts({ category: product.category.slug, limit: 5 })
    : { items: [], pagination: { page: 1, limit: 5, total: 0, totalPages: 0 } };
  const initialSimilar = similarRes.items
    .filter((item) => item.id !== product.id)
    .slice(0, 4);

  const breadcrumbItems = [
    { name: "Accueil", path: "/" },
    { name: "Marketplace", path: "/marketplace" },
    ...(product.category?.slug
      ? [{ name: product.category.name, path: `/categorie/${product.category.slug}` }]
      : []),
    { name: product.name, path: `/produit/${product.slug}` },
  ];

  return (
    <>
      <JsonLdScript
        data={[
          buildProductJsonLd(product, `/produit/${product.slug}`),
          buildBreadcrumbJsonLd(breadcrumbItems),
        ]}
      />
      <PublicVisibilityGuard hideForRole="CLIENT">
        <Navbar />
      </PublicVisibilityGuard>
      <main id="main-content" className="min-h-screen bg-paper">
        <ProductPage
          slug={slug}
          initialProduct={product}
          initialSimilar={initialSimilar}
        />
      </main>
      <PublicVisibilityGuard hideForRole="CLIENT">
        <Footer />
      </PublicVisibilityGuard>
    </>
  );
}
