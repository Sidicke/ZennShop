import { Injectable, Optional } from '@nestjs/common';
import { BoutiqueStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from '../products/products.service';
import { SellerEligibilityService } from '../common/services/seller-eligibility.service';

/**
 * Un résultat « produit » de la recherche globale — MÊME format que le
 * catalogue public (`ProductsService.publicProductSelect` / `mapPublicProduct`).
 * Les cartes produits de la recherche (ProductCard côté frontend) consomment
 * exactement le même contrat que l'accueil : images, marque, avis, note,
 * ventes et boutique avec son statut de vérification.
 */
export type SearchProductHit = ReturnType<typeof ProductsService.mapPublicProduct>;

/** Un résultat « boutique » de la recherche globale (annuaire) */
export interface SearchBoutiqueHit {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  city: string | null;
  country: string | null;
  coverImage: string | null;
  logoImage: string | null;
  /** Vérification du compte vendeur — badge de confiance sur la carte */
  verificationStatus: string | null;
  certificationStatus?: string | null;
  sellerKycVerified?: boolean;
  category: string | null;
  productsCount: number;
}

/** Un résultat « catégorie » de la recherche globale */
export interface SearchCategoryHit {
  id: string;
  name: string;
  slug: string;
  productsCount: number;
}

/** Critères de tri des produits — appliqués par la base, pas dans le navigateur. */
export type SearchSort = 'relevance' | 'price_asc' | 'price_desc' | 'name_asc';

/** Pagination + tri demandés sur une recherche. */
export interface SearchOptions {
  /** Page demandée (1 = première page). */
  page?: number;
  /** Nombre de produits par page. */
  limit?: number;
  /** Critère de tri. */
  sort?: SearchSort;
}

/** Pagination renvoyée avec les résultats produits. */
export interface SearchPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Nombre de produits par page — borne haute pour ne jamais faire tomber la base. */
const MAX_LIMIT = 48;
/** Nombre de produits par page par défaut (historique : 12). */
const DEFAULT_LIMIT = 12;

/** Tri validés — toute valeur inconnue retombe sur « relevance ». */
const SORT_VALUES: SearchSort[] = ['relevance', 'price_asc', 'price_desc', 'name_asc'];

/**
 * Ordres de tri SQL — un par critère, tous avec un second critère stable
 * (`createdAt`) pour que deux produits au même prix ne changent pas de place
 * d'une page à l'autre.
 */
const PRODUCT_ORDER: Record<SearchSort, Prisma.ProductOrderByWithRelationInput[]> = {
  relevance: [{ createdAt: 'desc' }],
  price_asc: [{ price: 'asc' }, { createdAt: 'desc' }],
  price_desc: [{ price: 'desc' }, { createdAt: 'desc' }],
  name_asc: [{ name: 'asc' }, { createdAt: 'desc' }],
};

/**
 * Moteur de recherche globale (accueil client).
 * --------------------------------------------------------------------------
 * Recherche par sous-chaîne, insensible à la casse (PostgreSQL `contains` +
 * `mode: insensitive`) sur :
 *  - boutiques : nom, description, ville, pays, tagline
 *  - produits  : nom, description (+ le nom de la boutique et la catégorie)
 *  - catégories: nom
 */
@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly eligibility?: SellerEligibilityService,
  ) {}

  /**
   * Recherche globale : boutiques + produits + catégories (boutiques ACTIVE uniquement).
   *
   * `q` tronqué à 100 caractères ; les **produits** sont paginés et triés par
   * la base (avant : 12 résultats fixes, triés dans le navigateur — impossible
   * de voir la suite). Boutiques et catégories restent des listes d'annuaire
   * (8 et 6), par nature non paginées.
   */
  async search(q: string, options: SearchOptions = {}) {
    const query = q.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, 100);
    const page = Math.max(1, Math.floor(options.page ?? 1));
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, Math.floor(options.limit ?? DEFAULT_LIMIT)),
    );
    const sort: SearchSort = SORT_VALUES.includes(options.sort as SearchSort)
      ? (options.sort as SearchSort)
      : 'relevance';

    if (!query) {
      return {
        boutiques: [],
        produits: [],
        categories: [],
        pagination: { page: 1, limit, total: 0, totalPages: 0 } satisfies SearchPagination,
      };
    }

    const [boutiques, produits, categories] = await Promise.all([
      this.searchBoutiques(query),
      this.searchProduits(query, page, limit, sort),
      this.searchCategories(query),
    ]);

    const totalPages = Math.ceil(produits.total / limit);

    return {
      boutiques,
      produits: produits.items,
      categories,
      pagination: {
        page,
        limit,
        total: produits.total,
        totalPages,
      } satisfies SearchPagination,
    };
  }

  /** Boutiques ACTIVE dont nom / description / ville / pays / tagline matchent */
  private async searchBoutiques(query: string): Promise<SearchBoutiqueHit[]> {
    const tokens = query.split(/\s+/).filter((t) => t.length >= 3).slice(0, 5);
    const orConditions: any[] = [
      { name: { contains: query, mode: 'insensitive' } },
      { description: { contains: query, mode: 'insensitive' } },
      { tagline: { contains: query, mode: 'insensitive' } },
      { city: { contains: query, mode: 'insensitive' } },
      { country: { contains: query, mode: 'insensitive' } },
    ];

    for (const token of tokens) {
      if (token !== query) {
        orConditions.push(
          { name: { contains: token, mode: 'insensitive' } },
          { tagline: { contains: token, mode: 'insensitive' } },
          { description: { contains: token, mode: 'insensitive' } },
          { city: { contains: token, mode: 'insensitive' } },
        );
      }
    }

    const boutiques = await this.prisma.boutique.findMany({
      where: {
        ...(this.eligibility ? this.eligibility.sellableBoutiqueWhere() : { status: BoutiqueStatus.ACTIVE }),
        OR: orConditions,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        tagline: true,
        description: true,
        city: true,
        country: true,
        coverImage: true,
        logoImage: true,
        verificationStatus: true,
        certificationStatus: true,
        kycDossier: { select: { status: true } },
        _count: { select: { products: { where: { isActive: true } } } },
      },
      orderBy: { name: 'asc' },
      take: 8,
    });

    // Catégorie dominante (même calcul que l'annuaire — mutualisable plus tard)
    const ids = boutiques.map((b) => b.id);
    const groups = ids.length
      ? await this.prisma.product.groupBy({
          by: ['boutiqueId', 'categoryId'],
          where: { boutiqueId: { in: ids }, isActive: true, categoryId: { not: null } },
          _count: { _all: true },
        })
      : [];
    const categoryIds = [...new Set(
      groups.map((g) => g.categoryId).filter((id): id is string => Boolean(id)),
    )];
    const categories = categoryIds.length
      ? await this.prisma.category.findMany({
          where: { id: { in: categoryIds } },
          select: { id: true, name: true },
        })
      : [];
    const categoryName = new Map(categories.map((c) => [c.id, c.name]));
    const dominant = new Map<string, string>();
    const bestCount = new Map<string, number>();
    for (const g of groups) {
      if (!g.categoryId) continue;
      const current = bestCount.get(g.boutiqueId) ?? 0;
      if (g._count._all > current) {
        bestCount.set(g.boutiqueId, g._count._all);
        dominant.set(g.boutiqueId, categoryName.get(g.categoryId) ?? '');
      }
    }

    return boutiques.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      tagline: b.tagline,
      description: b.description,
      city: b.city,
      country: b.country,
      coverImage: b.coverImage,
      logoImage: b.logoImage,
      verificationStatus: b.verificationStatus,
      certificationStatus: b.certificationStatus,
      sellerKycVerified: b.kycDossier?.status === 'APPROVED',
      category: dominant.get(b.id) ?? null,
      productsCount: b._count.products,
    }));
  }

  /**
   * Produits actifs (boutique ACTIVE) dont nom / description matchent.
   *
   * Renvoie la page demandée **et** le nombre total de correspondances : sans
   * ce total, l'interface ne peut pas afficher « page 2 sur 5 ».
   */
  private async searchProduits(
    query: string,
    page: number,
    limit: number,
    sort: SearchSort,
  ): Promise<{ items: SearchProductHit[]; total: number }> {
    const tokens = query.split(/\s+/).filter((t) => t.length >= 3).slice(0, 5);
    const orConditions: any[] = [
      { name: { contains: query, mode: 'insensitive' } },
      { description: { contains: query, mode: 'insensitive' } },
      { brand: { name: { contains: query, mode: 'insensitive' } } },
      { boutique: { name: { contains: query, mode: 'insensitive' } } },
      { category: { name: { contains: query, mode: 'insensitive' } } },
    ];

    for (const token of tokens) {
      if (token !== query) {
        orConditions.push(
          { name: { contains: token, mode: 'insensitive' } },
          { description: { contains: token, mode: 'insensitive' } },
          { brand: { name: { contains: token, mode: 'insensitive' } } },
          { boutique: { name: { contains: token, mode: 'insensitive' } } },
        );
      }
    }

    const where: Prisma.ProductWhereInput = {
      isActive: true,
      boutique: this.eligibility ? this.eligibility.sellableBoutiqueWhere() : { status: BoutiqueStatus.ACTIVE },
      OR: orConditions,
    };

    const [produits, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        // Projection partagée avec le catalogue public : zéro dérive possible
        select: ProductsService.publicProductSelect,
        orderBy: PRODUCT_ORDER[sort],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items: produits.map(ProductsService.mapPublicProduct), total };
  }

  /** Catégories dont le nom matche */
  private async searchCategories(query: string): Promise<SearchCategoryHit[]> {
    const categories = await this.prisma.category.findMany({
      where: {
        name: { contains: query, mode: 'insensitive' },
        boutique: { status: BoutiqueStatus.ACTIVE },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        _count: { select: { products: { where: { isActive: true } } } },
      },
      take: 6,
    });

    return categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      productsCount: c._count.products,
    }));
  }
}
