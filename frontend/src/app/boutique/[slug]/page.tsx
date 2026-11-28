import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import CartProvider from "@/components/store/CartProvider";
import ProductDetailProvider from "@/components/store/ProductDetail";
import { AutoOpenProduct } from "@/components/store/AutoOpenProduct";
import StoreHeader from "@/components/store/StoreHeader";
import StoreHero from "@/components/store/StoreHero";
import ProductGrid from "@/components/store/ProductGrid";
import MarquesSection from "@/components/store/MarquesSection";
import VideoSection from "@/components/store/VideoSection";
import FeaturedProduct from "@/components/store/FeaturedProduct";
import ExploreCategories from "@/components/store/ExploreCategories";
import { Newsletter } from "@/components/store/Newsletter";
import StoreFooter from "@/components/store/StoreFooter";
import CartDrawer from "@/components/store/CartDrawer";
import { PublicShopLoader } from "@/components/store/PublicShopLoader";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildBoutiqueMetadata } from "@/lib/seo/metadata";
import { buildBoutiqueJsonLd, buildBreadcrumbJsonLd } from "@/lib/seo/jsonld";
import { fetchPublicBoutiqueBySlug } from "@/lib/seo/server-api";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const boutique = await fetchPublicBoutiqueBySlug(slug);
  if (!boutique) {
    return {
      title: "Boutique introuvable | ZennShop",
      robots: { index: false, follow: false },
    };
  }
  return buildBoutiqueMetadata(boutique, `/boutique/${boutique.slug}`);
}

export default async function BoutiqueSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const boutique = await fetchPublicBoutiqueBySlug(slug);
  if (!boutique) {
    notFound();
  }

  return (
    <CartProvider>
      <ProductDetailProvider>
        <JsonLdScript
          data={[
            buildBoutiqueJsonLd(boutique),
            buildBreadcrumbJsonLd([
              { name: "Accueil", path: "/" },
              { name: "Marketplace", path: "/marketplace" },
              { name: boutique.name, path: `/boutique/${boutique.slug}` },
            ]),
          ]}
        />
        <PublicShopLoader slug={slug} />
        <Suspense fallback={null}>
          <AutoOpenProduct />
        </Suspense>
        <StoreHeader />
        <main id="main-content" className="min-h-screen bg-white">
          <StoreHero />
          <MarquesSection />
          <ProductGrid />
          <VideoSection />
          <FeaturedProduct />
          <ExploreCategories />
          <Newsletter />
        </main>
        <StoreFooter />
        <CartDrawer />
      </ProductDetailProvider>
    </CartProvider>
  );
}
