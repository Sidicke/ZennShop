import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "@/components/sections/Navbar";
import Footer from "@/components/sections/Footer";
import Container from "@/components/ui/Container";
import ProductCard from "@/components/client/ProductCard";
import { DsBadge, DsEmptyState, DsPagination } from "@/components/design-system";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildCategoryMetadata } from "@/lib/seo/metadata";
import { buildBreadcrumbJsonLd, buildCollectionPageJsonLd } from "@/lib/seo/jsonld";
import { fetchPublicCategories, fetchPublicProducts } from "@/lib/seo/server-api";

export const revalidate = 60;

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const categories = await fetchPublicCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    return {
      title: "Catégorie introuvable | ZennShop",
      robots: { index: false, follow: false },
    };
  }
  return buildCategoryMetadata({
    name: category.name,
    slug: category.slug,
    count: category.count,
    page,
  });
}

export default async function CategoriePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const [categories, productsRes] = await Promise.all([
    fetchPublicCategories(),
    fetchPublicProducts({ category: slug, page, limit: 24 }),
  ]);

  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    notFound();
  }

  const otherCategories = categories.filter((c) => c.slug !== slug && c.count > 0).slice(0, 8);

  return (
    <>
      <JsonLdScript
        data={[
          buildCollectionPageJsonLd({
            name: `${category.name} au Bénin`,
            description: `Produits de la catégorie ${category.name} disponibles sur ZennShop.`,
            path: `/categorie/${category.slug}`,
            items: productsRes.items,
          }),
          buildBreadcrumbJsonLd([
            { name: "Accueil", path: "/" },
            { name: "Marketplace", path: "/marketplace" },
            { name: category.name, path: `/categorie/${category.slug}` },
          ]),
        ]}
      />
      <Navbar />
      <main id="main-content" className="min-h-screen bg-paper pt-24 pb-16">
        <Container size="wide">
          {/* Fil d'Ariane HTML indexable */}
          <nav aria-label="Fil d'Ariane" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-ink-600">
            <Link href="/" className="hover:text-ink-950">Accueil</Link>
            <span aria-hidden="true">/</span>
            <Link href="/marketplace" className="hover:text-ink-950">Marketplace</Link>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-ink-950">{category.name}</span>
          </nav>

          {/* En-tête éditorial sobre (60/30/10) */}
          <header className="mb-8 rounded-[14px] border border-line bg-surface p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <DsBadge tone="gold">Catégorie vérifiée</DsBadge>
                <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
                  {category.name}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600 sm:text-base">
                  Découvrez les articles disponibles dans la catégorie {category.name} proposés par des vendeurs actifs sur ZennShop. Prix affichés en FCFA.
                </p>
              </div>
              <div className="rounded-[10px] border border-line bg-paper px-4 py-3 text-right">
                <p className="text-xs text-ink-500">Articles disponibles</p>
                <p className="font-mono text-2xl font-semibold tabular-nums text-ink-950">
                  {productsRes.pagination.total}
                </p>
              </div>
            </div>

            {otherCategories.length > 0 ? (
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <span className="text-xs font-medium text-ink-500">Autres catégories :</span>
                {otherCategories.map((c) => (
                  <Link
                    key={c.slug}
                    href={`/categorie/${encodeURIComponent(c.slug)}`}
                    className="rounded-md border border-line bg-paper px-3 py-1 text-xs font-medium text-ink-800 transition-colors hover:border-gold-strong hover:text-ink-950"
                  >
                    {c.name} ({c.count})
                  </Link>
                ))}
              </div>
            ) : null}
          </header>

          {/* Grille produits SSR */}
          {productsRes.items.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {productsRes.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              <DsPagination
                page={productsRes.pagination.page}
                totalPages={productsRes.pagination.totalPages}
                buildHref={(p) =>
                  p === 1
                    ? `/categorie/${encodeURIComponent(category.slug)}`
                    : `/categorie/${encodeURIComponent(category.slug)}?page=${p}`
                }
              />
            </>
          ) : (
            <DsEmptyState
              title="Aucun produit disponible dans cette catégorie"
              description="Consultez le catalogue général du marketplace pour découvrir d'autres produits."
              action={
                <Link
                  href="/marketplace"
                  className="inline-flex min-h-[44px] items-center rounded-[10px] bg-midnight-950 px-5 text-sm font-semibold text-ivory-50"
                >
                  Explorer le marketplace
                </Link>
              }
            />
          )}
        </Container>
      </main>
      <Footer />
    </>
  );
}
