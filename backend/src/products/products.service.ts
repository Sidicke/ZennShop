import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { AttributeDataType, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SellerEligibilityService } from '../common/services/seller-eligibility.service';
import {
  AttributeFilter,
  ChangeEntry,
  MetadataService,
  ProductAttributeView,
} from '../metadata/metadata.service';
import { CreateProductDto } from './dto/create-product.dto';
import { CreateReviewDto } from './dto/create-review.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { TrackingService } from '../tracking/tracking.service';

/** Projection des valeurs d'attributs d'un produit */
const productAttributeSelect = {
  id: true,
  textValue: true,
  numberValue: true,
  booleanValue: true,
  attributeDefinition: {
    select: {
      id: true,
      key: true,
      label: true,
      dataType: true,
      unit: true,
      displayOrder: true,
    },
  },
  option: { select: { id: true, value: true, label: true } },
} as const;

/** Ligne brute d'attribut produit (avant projection publique) */
type ProductAttributeRow = {
  textValue: string | null;
  numberValue: Prisma.Decimal | null;
  booleanValue: boolean | null;
  attributeDefinition: {
    id: string;
    key: string;
    label: string;
    dataType: AttributeDataType;
    unit: string | null;
  };
  option: { value: string; label: string } | null;
};

/**
 * Projette les valeurs brutes d'attributs dans le contrat public unique
 * `{ key, label, dataType, unit, value, displayValue }` — identique pour le
 * catalogue, la fiche produit, l'espace vendeur et l'administration.
 */
export function mapProductAttributes(
  rows: ProductAttributeRow[],
): ProductAttributeView[] {
  return rows.map((row) => {
    const def = row.attributeDefinition;
    let value: string | number | boolean | null = null;
    let displayValue = '';

    if (row.option) {
      value = row.option.value;
      displayValue = row.option.label;
    } else if (row.numberValue !== null) {
      value = row.numberValue.toNumber();
      displayValue = def.unit ? `${value} ${def.unit}` : String(value);
    } else if (row.booleanValue !== null) {
      value = row.booleanValue;
      displayValue = row.booleanValue ? 'Oui' : 'Non';
    } else if (row.textValue !== null) {
      value = row.textValue;
      displayValue = row.textValue;
    }

    return {
      id: def.id,
      key: def.key,
      label: def.label,
      dataType: def.dataType,
      unit: def.unit,
      value,
      displayValue,
    };
  });
}

/** Projection produit pour le dashboard vendeur */
const adminProductSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  oldPrice: true,
  currency: true,
  stock: true,
  sku: true,
  isFeatured: true,
  isActive: true,
  images: true,
  categoryId: true,
  category: { select: { id: true, name: true, slug: true } },
  brandId: true,
  brand: { select: { id: true, name: true, slug: true } },
  variants: { select: { id: true, name: true, value: true, priceDelta: true, stock: true } },
  boutique: { select: { id: true, name: true, slug: true } },
  extraMetadata: true,
  attributes: {
    select: productAttributeSelect,
    orderBy: { attributeDefinition: { displayOrder: 'asc' } },
  },
  createdAt: true,
  updatedAt: true,
  _count: { select: { orderItems: true } },
} as const;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metadata: MetadataService,
    private readonly tracking: TrackingService,
    @Optional() private readonly eligibility?: SellerEligibilityService,
  ) {}

  // ===== Admin (scopé boutique) =====

  async create(
    boutiqueId: string,
    dto: CreateProductDto,
    actor?: { id: string; role: Role },
  ) {
    // 0. Contrôle KYC obligatoire avant publication (les brouillons isActive=false restent autorisés)
    if (dto.isActive !== false) {
      await this.eligibility?.assertCanPublishProduct(boutiqueId);
    }
    // 1. Contrôle des limites de plan (au niveau du compte vendeur total)
    const boutique = await this.prisma.boutique.findUnique({
      where: { id: boutiqueId },
      select: { ownerId: true }
    });
    
    if (boutique) {
      const userBoutiques = await this.prisma.boutique.findMany({
        where: { ownerId: boutique.ownerId },
        select: { plan: true, _count: { select: { products: true } } }
      });

      let userPlan = 'starter';
      if (userBoutiques.some(b => b.plan === 'enterprise')) userPlan = 'enterprise';
      else if (userBoutiques.some(b => b.plan === 'business')) userPlan = 'business';

      const totalProducts = userBoutiques.reduce((sum, b) => sum + b._count.products, 0);
      
      if (userPlan === 'starter' && totalProducts >= 20) {
        throw new ForbiddenException("Vous avez atteint la limite totale de 20 produits de votre plan Starter. Passez à Business pour en gérer jusqu'à 150.");
      }
      if (userPlan === 'business' && totalProducts >= 150) {
        throw new ForbiddenException("Vous avez atteint la limite totale de 150 produits de votre plan Business. Contactez-nous pour l'offre Enterprise.");
      }
    }

    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, boutiqueId },
      });
      if (!category) {
        throw new BadRequestException('Catégorie invalide pour cette boutique');
      }
    }
    if (dto.brandId) {
      const brand = await this.prisma.brand.findFirst({
        where: { id: dto.brandId, boutiqueId },
      });
      if (!brand) {
        throw new BadRequestException('Marque invalide pour cette boutique');
      }
    }

    const { variants, attributes, extraMetadata, ...data } = dto;
    const slug = await this.uniqueSlug(boutiqueId, this.slugify(dto.name));

    // La categorie de BOUTIQUE porte le schema d'attributs attendu par le
    // produit : c'est elle qui dit quelles informations gouvernees la
    // plateforme attend sur la fiche.
    const normalized = await this.metadata.normalizeAttributeInputs(
      dto.categoryId ?? null,
      attributes ?? [],
    );
    const cleanExtra = this.metadata.sanitizeExtraMetadata(extraMetadata);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          ...data,
          boutiqueId,
          slug,
          extraMetadata: cleanExtra,
          price: new Prisma.Decimal(dto.price),
          oldPrice: dto.oldPrice !== undefined ? new Prisma.Decimal(dto.oldPrice) : undefined,
          variants: variants?.length
            ? {
                create: variants.map((v) => ({
                  name: v.name,
                  value: v.value,
                  priceDelta: v.priceDelta !== undefined ? new Prisma.Decimal(v.priceDelta) : undefined,
                  stock: v.stock ?? 0,
                })),
              }
            : undefined,
        },
      });

      const kept = await this.metadata.replaceProductAttributes(tx, created.id, normalized);

      // Journal de création : champs essential + valeurs d'attributs
      const entries: ChangeEntry[] = [
        { field: 'name', oldValue: null, newValue: dto.name },
        { field: 'price', oldValue: null, newValue: String(dto.price) },
        { field: 'stock', oldValue: null, newValue: String(dto.stock ?? 0) },
        ...(dto.sku ? [{ field: 'sku', oldValue: null, newValue: dto.sku }] : []),
        ...kept.map((v) => ({
          field: `attr:${v.key}`,
          oldValue: null,
          newValue: v.displayValue,
          attributeDefinitionId: v.definitionId,
        })),
        ...this.diffExtraMetadata({}, cleanExtra ?? {}),
      ];
      await this.metadata.logChanges(
        tx,
        created.id,
        actor ?? null,
        'CREATE',
        entries,
        this.changeSource(actor),
      );

      const product = await tx.product.findUnique({
        where: { id: created.id },
        select: adminProductSelect,
      });
      return this.mapAdminProduct(product!);
    }).then(async (product) => {
      // Trace du traitement : la publication d'un produit est un événement
      // suivi (le journal des modifications, lui, dit QUOI a changé).
      await this.tracking.record({
        kind: 'product.published',
        label: `Produit « ${product.name} » publié`,
        actorId: actor?.id ?? null,
        actorRole: actor?.role ?? 'SYSTEM',
        boutiqueId,
        targetType: 'product',
        targetId: product.id,
        context: {
          categoryId: dto.categoryId ?? null,
          price: Number(dto.price),
          stock: dto.stock ?? 0,
          attributes: normalized.length,
        },
      });
      return product;
    });
  }

  /** Projette les attributs bruts d'un produit dans le contrat public */
  private mapAdminProduct<T extends { attributes: ProductAttributeRow[] }>(product: T) {
    return {
      ...product,
      attributes: mapProductAttributes(product.attributes),
    } as Omit<T, 'attributes'> & { attributes: ProductAttributeView[] };
  }

  async findAllForAdmin(boutiqueId: string) {
    const products = await this.prisma.product.findMany({
      where: { boutiqueId },
      select: adminProductSelect,
      orderBy: { createdAt: 'desc' },
    });
    return products.map((p) => this.mapAdminProduct(p));
  }

  async findAllForOwner(userId: string) {
    const boutiques = await this.prisma.boutique.findMany({
      where: { ownerId: userId },
      select: { id: true },
    });
    const boutiqueIds = boutiques.map((b) => b.id);
    if (boutiqueIds.length === 0) return [];

    const products = await this.prisma.product.findMany({
      where: { boutiqueId: { in: boutiqueIds } },
      select: adminProductSelect,
      orderBy: { createdAt: 'desc' },
    });
    return products.map((p) => this.mapAdminProduct(p));
  }

  async findOneForAdmin(boutiqueId: string, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, boutiqueId },
      select: adminProductSelect,
    });
    if (!product) throw new NotFoundException('Produit introuvable');
    return this.mapAdminProduct(product);
  }

  async update(
    boutiqueId: string,
    id: string,
    dto: UpdateProductDto,
    actor?: { id: string; role: Role },
  ) {
    const previous = await this.findOneForAdmin(boutiqueId, id);
    if (dto.isActive === true) {
      await this.eligibility?.assertCanPublishProduct(boutiqueId);
    }
    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, boutiqueId },
      });
      if (!category) {
        throw new BadRequestException('Catégorie invalide pour cette boutique');
      }
    }
    if (dto.brandId) {
      const brand = await this.prisma.brand.findFirst({
        where: { id: dto.brandId, boutiqueId },
      });
      if (!brand) {
        throw new BadRequestException('Marque invalide pour cette boutique');
      }
    }

    const { variants, attributes, extraMetadata, ...data } = dto;

    const updateData: Prisma.ProductUpdateInput = {
      ...data,
      price: data.price !== undefined ? new Prisma.Decimal(data.price) : undefined,
      oldPrice:
        data.oldPrice !== undefined ? new Prisma.Decimal(data.oldPrice) : undefined,
    };
    if (data.name) updateData.slug = await this.uniqueSlug(boutiqueId, this.slugify(data.name));

    // La categorie de boutique determine le schema d'attributs applicable :
    // elle fait partie des donnees de la fiche, pas d'une taxonomie imposee.
    if (extraMetadata !== undefined) {
      const clean = this.metadata.sanitizeExtraMetadata(extraMetadata);
      // Un sac vide efface les métadonnées libres (SQL NULL).
      updateData.extraMetadata = clean ?? Prisma.DbNull;
    }

    // Attributs : si le corps ne les mentionne pas, on les laisse intacts
    // (mise à jour partielle) ; sinon on remplace l'ensemble.
    const touchesAttributes = attributes !== undefined;
    const schemaCategoryId = dto.categoryId !== undefined
      ? dto.categoryId
      : previous.categoryId;
    const normalized = touchesAttributes
      ? await this.metadata.normalizeAttributeInputs(schemaCategoryId, attributes ?? [])
      : null;

    return this.prisma.$transaction(async (tx) => {
      if (variants) {
        // Réécriture des variantes atomique (deleteMany + createMany)
        await tx.variant.deleteMany({ where: { productId: id } });
        if (variants.length > 0) {
          await tx.variant.createMany({
            data: variants.map((v) => ({
              productId: id,
              name: v.name,
              value: v.value,
              priceDelta: v.priceDelta !== undefined ? new Prisma.Decimal(v.priceDelta) : undefined,
              stock: v.stock ?? 0,
            })),
          });
        }
      }

      await tx.product.update({
        where: { id },
        data: updateData,
      });

      const entries: ChangeEntry[] = [];

      // Champs essential : on ne journalise que ce qui change
      if (data.name !== undefined && data.name !== previous.name) {
        entries.push({ field: 'name', oldValue: previous.name, newValue: data.name });
      }
      if (data.price !== undefined && String(data.price) !== String(previous.price)) {
        entries.push({ field: 'price', oldValue: String(previous.price), newValue: String(data.price) });
      }
      if (data.stock !== undefined && data.stock !== previous.stock) {
        entries.push({ field: 'stock', oldValue: String(previous.stock), newValue: String(data.stock) });
      }
      if (data.sku !== undefined && data.sku !== previous.sku) {
        entries.push({ field: 'sku', oldValue: previous.sku, newValue: data.sku });
      }

      if (normalized) {
        const kept = await this.metadata.replaceProductAttributes(tx, id, normalized);
        const next = kept.map((v) => ({
          id: v.definitionId,
          key: v.key,
          label: v.label,
          displayValue: v.displayValue,
        }));
        entries.push(
          ...this.metadata.diffAttributes(
            previous.attributes.map((a) => ({
              id: a.id,
              key: a.key,
              label: a.label,
              displayValue: a.displayValue,
            })),
            next,
          ),
        );
      }

      if (extraMetadata !== undefined) {
        const previousExtra = (previous.extraMetadata ?? {}) as unknown as Record<
          string,
          string | number | boolean
        >;
        const nextExtra = (this.metadata.sanitizeExtraMetadata(extraMetadata) ??
          {}) as Record<string, string | number | boolean>;
        entries.push(...this.diffExtraMetadata(previousExtra, nextExtra));
      }

      await this.metadata.logChanges(
        tx,
        id,
        actor ?? null,
        'UPDATE',
        entries,
        this.changeSource(actor),
      );

      const product = await tx.product.findUnique({
        where: { id },
        select: adminProductSelect,
      });
      return this.mapAdminProduct(product!);
    });
  }

  async remove(boutiqueId: string, id: string) {
    await this.findOneForAdmin(boutiqueId, id);
    await this.prisma.product.delete({ where: { id } });
    return { success: true };
  }

  /**
   * Différence entre deux sacs de métadonnées libres — les notes libres du
   * vendeur sont journalisées comme les attributs gouvernés : une
   * métadonnée est une métadonnée, qu'elle soit typée ou non.
   */
  private diffExtraMetadata(
    previous: Record<string, string | number | boolean>,
    next: Record<string, string | number | boolean>,
  ): ChangeEntry[] {
    const entries: ChangeEntry[] = [];
    const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
    for (const key of keys) {
      const before = previous[key] === undefined ? null : String(previous[key]);
      const after = next[key] === undefined ? null : String(next[key]);
      if (before !== after) {
        entries.push({ field: `meta:${key}`, oldValue: before, newValue: after });
      }
    }
    return entries;
  }

  /** Origine de l'écriture : admin, vendeur ou système */
  private changeSource(actor?: { id: string; role: Role }): string {
    if (!actor) return 'system';
    return actor.role === 'ADMIN' ? 'admin' : 'seller';
  }

  // ===== Public (vitrine) =====

  /**
   * Projection produit publique UNIQUE — utilisée par le catalogue d'une
   * boutique, le catalogue global ET la recherche (search.service) : toute
   * évolution du format (champ, marque, vérification…) se fait ici, une
   * seule fois, sans risque de dérive entre les endpoints.
   */
  static readonly publicProductSelect = {
    id: true,
    name: true,
    slug: true,
    description: true,
    price: true,
    oldPrice: true,
    currency: true,
    stock: true,
    isFeatured: true,
    images: true,
    category: { select: { name: true, slug: true } },
    brand: { select: { id: true, name: true, slug: true } },
    variants: {
      select: { id: true, name: true, value: true, priceDelta: true, stock: true },
    },
    reviews: { select: { rating: true } },
    _count: { select: { orderItems: true } },
    // Boutique d'origine + statut de certification & KYC vendeur
    boutique: {
      select: {
        id: true,
        name: true,
        slug: true,
        verificationStatus: true,
        certificationStatus: true,
        kycDossier: { select: { status: true } },
      },
    },
  } as const;

  private static formatPublicBoutique<
    T extends {
      kycDossier?: { status: string } | null;
      certificationStatus?: string | null;
    },
  >(boutique: T) {
    const { kycDossier, ...rest } = boutique;
    return {
      ...rest,
      sellerKycVerified: kycDossier?.status === 'APPROVED',
    };
  }

  /**
   * Enrichit un produit public (rating + ventes) et convertit les Decimals
   * des variantes en chaînes — contrat identique pour catalogue et recherche.
   */
  static mapPublicProduct(this: void, p: {
    reviews: Array<{ rating: number }>;
    _count: { orderItems: number };
    variants: Array<{
      id: string;
      name: string;
      value: string;
      priceDelta: Prisma.Decimal | null;
      stock: number;
    }>;
    boutique?: {
      id: string;
      name: string;
      slug: string;
      verificationStatus: string;
      certificationStatus: string;
      kycDossier?: { status: string } | null;
    };
  }) {
    return {
      ...p,
      ...(p.boutique ? { boutique: ProductsService.formatPublicBoutique(p.boutique) } : {}),
      variants: p.variants.map((v) => ({
        ...v,
        priceDelta: v.priceDelta !== null ? String(v.priceDelta) : null,
      })),
      rating:
        p.reviews.length > 0
          ? p.reviews.reduce((sum, r) => sum + r.rating, 0) / p.reviews.length
          : null,
      salesCount: p._count.orderItems,
    };
  }

  /** Résout la boutique par slug public puis délègue au catalogue */
  async findPublicBySlug(slug: string, query: QueryProductsDto) {
    const boutique = await this.prisma.boutique.findFirst({
      where: {
        slug,
        ...(this.eligibility ? this.eligibility.sellableBoutiqueWhere() : { status: 'ACTIVE' }),
      },
      select: { id: true },
    });
    if (!boutique) throw new NotFoundException('Boutique introuvable');
    return this.findPublic(boutique.id, query);
  }

  /**
   * Catalogue public : produits actifs d'une boutique, filtres catégorie /
   * recherche / prix / métadonnées, tri (nouveauté, prix asc/desc,
   * popularité), pagination.
   */
  async findPublic(boutiqueId: string, query: QueryProductsDto) {
    const where = await this.applyAttributeFilters(
      {
        boutiqueId,
        isActive: true,
        ...(query.category ? { category: { slug: query.category } } : {}),
      ...(query.brand ? { brand: { slug: query.brand } } : {}),
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' as const } }
        : {}),
      ...(query.minPrice !== undefined
        ? { price: { gte: new Prisma.Decimal(query.minPrice) } }
        : {}),
      ...(query.maxPrice !== undefined
        ? { price: { lte: new Prisma.Decimal(query.maxPrice) } }
        : {}),
      },
      query,
    );

    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sort === 'price_asc'
        ? [{ price: 'asc' }]
        : query.sort === 'price_desc'
          ? [{ price: 'desc' }]
          : query.sort === 'popular'
            ? [{ isFeatured: 'desc' }, { createdAt: 'desc' }]
            : [{ createdAt: 'desc' }];

    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: ProductsService.publicProductSelect,
      }),
    ]);

    return {
      items: products.map(ProductsService.mapPublicProduct),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Applique les filtres de métadonnées (`?attr=couleur:noir`) à une
   * clause de recherche produit.
   */
  private async applyAttributeFilters(
    where: Prisma.ProductWhereInput,
    query: QueryProductsDto,
  ): Promise<Prisma.ProductWhereInput> {
    if (!query.attr?.length) return where;
    const filters = this.parseAttributeFilters(query.attr);
    const clauses = await this.metadata.buildAttributeWhere(filters);
    if (!clauses.length) return where;
    return { AND: [where, ...clauses] };
  }

  /**
   * Découpe les filtres `clé:valeur` en regroupant par clé : plusieurs
   * valeurs pour une même clé sont combinées en OU (par le service), des
   * clés différentes en ET.
   *
   * Le paramètre peut arriver en tableau (paramètre répété) ou en chaîne
   * simple (`?attr=couleur:noir`) : les deux formes sont acceptées.
   */
  private parseAttributeFilters(raw: string[] | string): AttributeFilter[] {
    const entries = Array.isArray(raw) ? raw : [raw];
    const grouped = new Map<string, string[]>();
    for (const entry of entries) {
      if (typeof entry !== "string") continue;
      const separator = entry.indexOf(':');
      if (separator <= 0) continue;
      const key = entry.slice(0, separator).trim().toLowerCase();
      const value = entry.slice(separator + 1).trim();
      if (!key || !value) continue;
      const values = grouped.get(key) ?? [];
      values.push(value);
      grouped.set(key, values);
    }
    return [...grouped.entries()].map(([key, values]) => ({ key, values }));
  }

  /**
   * Catégories du catalogue GLOBAL (Marketplace) : nom + slug + nombre de
   * produits actifs réels, toutes boutiques ACTIVE confondues. Alimente le
   * menu « Toutes les catégories » du hero ET la section « Explorer par
   * catégorie » — plus aucun compte codé en dur côté frontend.
   */
  async findPublicCategories() {
    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        boutique: { status: 'ACTIVE' },
        categoryId: { not: null },
      },
      select: { category: { select: { name: true, slug: true } } },
    });

    // Les catégories appartiennent à chaque boutique, mais le marketplace
    // global les présente par univers : on regroupe donc par slug (le filtre
    // `/categorie/[slug]` du catalogue global joue sur le slug) et on additionne
    // les produits. Sans cela, le menu affiche autant d'entrées que de
    // boutiques portant la même catégorie.
    const bySlug = new Map<string, { name: string; slug: string; count: number }>();
    for (const p of products) {
      const cat = p.category;
      if (!cat) continue;
      const entry = bySlug.get(cat.slug) ?? { name: cat.name, slug: cat.slug, count: 0 };
      entry.count += 1;
      bySlug.set(cat.slug, entry);
    }
    return [...bySlug.values()].sort((a, b) => b.count - a.count);
  }

  /**
   * Catalogue GLOBAL (accueil client / futur Marketplace) : produits actifs de
   * TOUTES les boutiques ACTIVE, avec la boutique d'origine dans chaque
   * résultat. Mêmes filtres/tri/pagination que le catalogue d'une boutique.
   */
  async findAllPublic(query: QueryProductsDto) {
    const where = await this.applyAttributeFilters(
      {
        isActive: true,
        boutique: this.eligibility ? this.eligibility.sellableBoutiqueWhere() : { status: 'ACTIVE' },
        ...(query.category ? { category: { slug: query.category } } : {}),
        ...(query.brand ? { brand: { slug: query.brand } } : {}),
        ...(query.search
          ? { name: { contains: query.search, mode: 'insensitive' as const } }
          : {}),
        ...(query.minPrice !== undefined
          ? { price: { gte: new Prisma.Decimal(query.minPrice) } }
          : {}),
        ...(query.maxPrice !== undefined
          ? { price: { lte: new Prisma.Decimal(query.maxPrice) } }
          : {}),
      },
      query,
    );

    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sort === 'price_asc'
        ? [{ price: 'asc' }]
        : query.sort === 'price_desc'
          ? [{ price: 'desc' }]
          : query.sort === 'popular'
            ? [{ isFeatured: 'desc' }, { createdAt: 'desc' }]
            : [{ createdAt: 'desc' }];

    const page = query.page ?? 1;
    const limit = query.limit ?? 12;

    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: ProductsService.publicProductSelect,
      }),
    ]);

    return {
      items: products.map(ProductsService.mapPublicProduct),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Projection détail publique UNIQUE (variantes + avis + boutique) — utilisée
   * par `findOnePublic` (par id) ET `findOnePublicBySlug` (lien direct
   * /produit/:slug) : un seul format, aucune dérive entre les deux routes.
   */
  private static readonly publicProductDetailSelect = {
    id: true,
    name: true,
    slug: true,
    description: true,
    price: true,
    oldPrice: true,
    currency: true,
    stock: true,
    sku: true,
    isFeatured: true,
    images: true,
    category: { select: { id: true, name: true, slug: true } },
    brand: { select: { id: true, name: true, slug: true } },
    variants: {
      select: { id: true, name: true, value: true, priceDelta: true, stock: true },
    },
    reviews: {
      select: {
        id: true,
        author: true,
        rating: true,
        comment: true,
        createdAt: true,
        // Distingue un avis d'acheteur d'un avis historique (sans achat).
        verifiedPurchase: true,
      },
      orderBy: { createdAt: 'desc' },
    },
    boutique: {
      select: {
        id: true,
        name: true,
        slug: true,
        verificationStatus: true,
        certificationStatus: true,
        kycDossier: { select: { status: true } },
      },
    },
    // Fiche technique : métadonnées gouvernées + notes libres du vendeur
    extraMetadata: true,
    attributes: {
      select: productAttributeSelect,
      orderBy: { attributeDefinition: { displayOrder: 'asc' } },
    },
  } as const;

  /** Détail produit public (variantes + avis + fiche technique) */
  async findOnePublic(boutiqueSlug: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        OR: [{ id: productId }, { slug: productId }],
        isActive: true,
        boutique: {
          slug: boutiqueSlug,
          ...(this.eligibility ? this.eligibility.sellableBoutiqueWhere() : { status: 'ACTIVE' }),
        },
      },
      select: ProductsService.publicProductDetailSelect,
    });
    if (!product) throw new NotFoundException('Produit introuvable');
    return {
      ...product,
      boutique: ProductsService.formatPublicBoutique(product.boutique),
      attributes: mapProductAttributes(product.attributes),
    };
  }

  /**
   * Détail produit public par SLUG (lien profond /produit/:slug du
   * Marketplace). Résout le produit dans TOUTES les boutiques ACTIVE — le
   * slug étant unique par boutique, le premier match (le plus récent) gagne.
   */
  async findOnePublicBySlug(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        slug,
        isActive: true,
        boutique: this.eligibility ? this.eligibility.sellableBoutiqueWhere() : { status: 'ACTIVE' },
      },
      orderBy: { createdAt: 'desc' },
      select: ProductsService.publicProductDetailSelect,
    });
    if (!product) throw new NotFoundException('Produit introuvable');
    return {
      ...product,
      boutique: ProductsService.formatPublicBoutique(product.boutique),
      attributes: mapProductAttributes(product.attributes),
    };
  }

  /**
   * Dépose un avis client.
   *
   * Trois règles, et elles ne se contournent pas :
   *
   *   1. le produit doit exister et être en vente ;
   *   2. l'avis doit porter sur un **achat vérifié** : une commande payée de
   *      ce client qui porte ce produit. Sans achat, pas d'avis — sinon la
   *      note devient un vote anonyme, et la boutique achète de la réputation
   *      au prix de l'avis ;
   *   3. un avis par client et par produit : un second avis **met à jour**
   *      le premier, il ne le duplique pas.
   */
  async createReview(
    productId: string,
    user: { id: string; email?: string | null; name?: string | null },
    dto: CreateReviewDto,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true, name: true, slug: true },
    });
    if (!product) throw new NotFoundException('Produit introuvable');

    const purchase = await this.prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId: user.id,
          status: { in: ['PAID', 'SHIPPING', 'DELIVERED'] },
        },
      },
      select: { orderId: true },
    });
    if (!purchase) {
      throw new ForbiddenException(
        "Vous ne pouvez laisser un avis que sur un produit que vous avez acheté.",
      );
    }

    const author =
      user.name?.trim() ||
      user.email?.split('@')[0]?.trim() ||
      'Client ZennShop';

    const review = await this.prisma.review.upsert({
      where: { productId_userId: { productId, userId: user.id } },
      create: {
        productId,
        userId: user.id,
        author,
        rating: dto.rating,
        comment: dto.comment?.trim() || null,
        verifiedPurchase: true,
      },
      update: {
        author,
        rating: dto.rating,
        comment: dto.comment?.trim() || null,
        verifiedPurchase: true,
      },
      select: { id: true, rating: true, comment: true, createdAt: true, verifiedPurchase: true },
    });

    await this.tracking.record({
      kind: 'review.created',
      label: `Avis ${dto.rating}/5 sur « ${product.name} »`,
      actorId: user.id,
      actorRole: 'CLIENT',
      targetType: 'product',
      targetId: productId,
      context: { rating: dto.rating, verified: true },
    });

    return review;
  }

  /** Lien WhatsApp « commander » pour un produit donné */
  async getWhatsappLink(boutiqueSlug: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        isActive: true,
        boutique: { slug: boutiqueSlug, status: 'ACTIVE' },
      },
      select: {
        name: true,
        price: true,
        currency: true,
        boutique: { select: { name: true, whatsappNumber: true } },
      },
    });
    if (!product) throw new NotFoundException('Produit introuvable');

    const number = product.boutique.whatsappNumber;
    if (!number) {
      throw new BadRequestException(
        'Cette boutique ne propose pas encore le paiement via WhatsApp',
      );
    }
    const message = `Bonjour ${product.boutique.name}, je suis intéressé(e) par "${product.name}" (${product.price} ${product.currency}).`;
    const url = `https://wa.me/${number.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(message)}`;
    return { url, productName: product.name, price: product.price };
  }

  // ===== Helpers =====

  private generateCode(length = 6): string {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let code = '';
    for (let i = 0; i < length; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  private slugify(value: string): string {
    return (
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'produit'
    );
  }

  private async uniqueSlug(boutiqueId: string, base: string): Promise<string> {
    while (true) {
      const code = this.generateCode(6);
      const slug = `${base}-${code}`;
      const existing = await this.prisma.product.findUnique({
        where: { boutiqueId_slug: { boutiqueId, slug } },
      });
      if (!existing) return slug;
    }
  }
}
