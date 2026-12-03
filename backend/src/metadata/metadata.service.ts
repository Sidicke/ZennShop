import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttributeDataType, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateAttributeDto,
  CreateAttributeOptionDto,
  UpdateAttributeDto,
  UpdateAttributeOptionDto,
} from './dto/attribute.dto';
import { SetCategoryAttributesDto } from './dto/platform-category.dto';
import { ProductAttributeInputDto } from './dto/product-attribute.dto';

/**
 * Attribut résolu pour une catégorie : la définition du registre, enrichie
 * des options et des contraintes propres à la catégorie.
 */
export interface ResolvedAttribute {
  id: string;
  key: string;
  label: string;
  description: string | null;
  dataType: AttributeDataType;
  unit: string | null;
  isRequired: boolean;
  isFilterable: boolean;
  isSearchable: boolean;
  isVariantAxis: boolean;
  displayOrder: number;
  options: { id: string; value: string; label: string }[];
}

/** Valeur d'attribut normalisée, prête à être persistée */
export interface NormalizedAttributeValue {
  definitionId: string;
  key: string;
  label: string;
  optionId: string | null;
  textValue: string | null;
  numberValue: Prisma.Decimal | null;
  booleanValue: boolean | null;
  /** Valeur prête à être affichée (libellé d'option, nombre + unité, oui/non…) */
  displayValue: string;
}

/** Entrée du journal des modifications */
export interface ChangeEntry {
  field: string;
  oldValue: string | null;
  newValue: string | null;
  attributeDefinitionId?: string | null;
}

/** Filtre d'attribut issu de la query string (`attr=key:value`) */
export interface AttributeFilter {
  key: string;
  values: string[];
}

const MAX_EXTRA_METADATA_KEYS = 20;
const MAX_EXTRA_METADATA_VALUE_LENGTH = 500;

/**
 * MetadataService — cœur du système de gestion des métadonnées.
 * ---------------------------------------------------------------------------
 * Trois responsabilités, volontairement séparées :
 *
 *  1. LE REGISTRE — la plateforme décrit une fois les attributs métier
 *     (clé, type, options, contraintes). Le registre est la source de
 *     vérité : aucun attribut n'existe en base sans y être déclaré.
 *
 *  2. LE SCHÉMA — chaque catégorie de BOUTIQUE dit quels attributs elle
 *     attend, et lesquels sont obligatoires. C'est ce schéma qui pilote le
 *     formulaire du vendeur ET la fiche technique publique.
 *
 *  3. LES VALEURS ET LE JOURNAL — les valeurs portées par les produits
 *     sont validées contre le schéma, et chaque modification est tracée
 *     (qui, quoi, quand, ancienne valeur → nouvelle valeur).
 *
 * ZennShop est un marché de boutiques : chaque boutique organise ses produits
 * et ses catégories comme elle l'entend. La plateforme n'impose AUCUNE
 * taxonomie — elle décrit les informations gouvernées qu'elle attend sur les
 * fiches d'une catégorie, et le registre d'attributs est le vocabulaire
 * commun que toutes les boutiques partagent.
 */
@Injectable()
export class MetadataService {
  constructor(private readonly prisma: PrismaService) {}

  // =========================================================================
  // 1. LE REGISTRE — attributs de la plateforme
  // =========================================================================

  /** Registre complet : définitions, options, catégories et volume d'usage */
  async listAttributes() {
    const attributes = await this.prisma.attributeDefinition.findMany({
      include: {
        options: { orderBy: { displayOrder: 'asc' } },
        categories: {
          include: {
            category: {
              select: {
                id: true,
                name: true,
                slug: true,
                boutiqueId: true,
                boutique: { select: { name: true, slug: true } },
              },
            },
          },
        },
        _count: { select: { values: true } },
      },
      orderBy: [{ displayOrder: 'asc' }, { label: 'asc' }],
    });

    return attributes.map((a) => ({
      id: a.id,
      key: a.key,
      label: a.label,
      description: a.description,
      dataType: a.dataType,
      unit: a.unit,
      isRequired: a.isRequired,
      isFilterable: a.isFilterable,
      isSearchable: a.isSearchable,
      isVariantAxis: a.isVariantAxis,
      isActive: a.isActive,
      displayOrder: a.displayOrder,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      usageCount: a._count.values,
      options: a.options.map((o) => ({
        id: o.id,
        value: o.value,
        label: o.label,
        displayOrder: o.displayOrder,
      })),
      categories: a.categories.map((c) => ({
        id: c.id,
        categoryId: c.categoryId,
        name: c.category.name,
        slug: c.category.slug,
        boutiqueId: c.category.boutiqueId,
        boutiqueName: c.category.boutique.name,
        isRequired: c.isRequired,
        displayOrder: c.displayOrder,
      })),
    }));
  }

  /** Une définition d'attribut isolée */
  async getAttribute(id: string) {
    const attribute = await this.prisma.attributeDefinition.findUnique({
      where: { id },
      include: {
        options: { orderBy: { displayOrder: 'asc' } },
        _count: { select: { values: true } },
      },
    });
    if (!attribute) throw new NotFoundException('Attribut introuvable');
    return attribute;
  }

  /** Crée un attribut dans le registre (avec ses options éventuelles) */
  async createAttribute(dto: CreateAttributeDto) {
    const key = this.normalizeKey(dto.key);
    const existing = await this.prisma.attributeDefinition.findUnique({
      where: { key },
    });
    if (existing) {
      throw new ConflictException(`Un attribut avec la clé « ${key} » existe déjà`);
    }
    if (dto.dataType === AttributeDataType.ENUM && !dto.options?.length) {
      throw new BadRequestException(
        'Un attribut de type ENUM doit déclarer au moins une valeur possible',
      );
    }

    return this.prisma.attributeDefinition.create({
      data: {
        key,
        label: dto.label.trim(),
        description: dto.description?.trim() || null,
        dataType: dto.dataType,
        unit: dto.unit?.trim() || null,
        isRequired: dto.isRequired ?? false,
        isFilterable: dto.isFilterable ?? false,
        isSearchable: dto.isSearchable ?? false,
        isVariantAxis: dto.isVariantAxis ?? false,
        isActive: dto.isActive ?? true,
        displayOrder: dto.displayOrder ?? 0,
        options: dto.options?.length
          ? {
              create: dto.options.map((o, index) => ({
                value: o.value.trim(),
                label: o.label?.trim() || o.value.trim(),
                displayOrder: o.displayOrder ?? index,
              })),
            }
          : undefined,
      },
      include: { options: true },
    });
  }

  /** Met à jour un attribut du registre */
  async updateAttribute(id: string, dto: UpdateAttributeDto) {
    const attribute = await this.getAttribute(id);

    const data: Prisma.AttributeDefinitionUpdateInput = {};
    if (dto.key !== undefined) {
      const key = this.normalizeKey(dto.key);
      const clash = await this.prisma.attributeDefinition.findFirst({
        where: { key, NOT: { id } },
      });
      if (clash) {
        throw new ConflictException(`Un attribut avec la clé « ${key} » existe déjà`);
      }
      data.key = key;
    }
    if (dto.label !== undefined) data.label = dto.label.trim();
    if (dto.description !== undefined) {
      data.description = dto.description?.trim() || null;
    }
    if (dto.unit !== undefined) data.unit = dto.unit?.trim() || null;
    if (dto.dataType !== undefined) {
      if (dto.dataType !== attribute.dataType) {
        const usedValues = await this.prisma.productAttribute.count({
          where: { attributeDefinitionId: id },
        });
        if (usedValues > 0) {
          throw new BadRequestException(
            `Le type de « ${attribute.label} » ne peut plus changer : ${usedValues} produit(s) portent déjà une valeur`,
          );
        }
      }
      data.dataType = dto.dataType;
    }
    if (dto.isRequired !== undefined) data.isRequired = dto.isRequired;
    if (dto.isFilterable !== undefined) data.isFilterable = dto.isFilterable;
    if (dto.isSearchable !== undefined) data.isSearchable = dto.isSearchable;
    if (dto.isVariantAxis !== undefined) data.isVariantAxis = dto.isVariantAxis;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.displayOrder !== undefined) data.displayOrder = dto.displayOrder;

    return this.prisma.attributeDefinition.update({
      where: { id },
      data,
      include: { options: { orderBy: { displayOrder: 'asc' } } },
    });
  }

  /**
   * Supprime un attribut du registre. Refusé si des produits le portent,
   * sauf `force=true` : on ne détruit pas silencieusement de la donnée
   * métier deja saisie.
   */
  async deleteAttribute(id: string, force = false) {
    const attribute = await this.getAttribute(id);
    const usage = await this.prisma.productAttribute.count({
      where: { attributeDefinitionId: id },
    });
    if (usage > 0 && !force) {
      throw new BadRequestException(
        `« ${attribute.label} » porte encore des valeurs sur ${usage} produit(s). Supprimez-les d'abord ou confirmez la suppression définitive.`,
      );
    }
    await this.prisma.attributeDefinition.delete({ where: { id } });
    return { success: true, deletedValues: usage };
  }

  // =========================================================================
  // 1 bis. LES OPTIONS d'un attribut
  // =========================================================================

  async addOption(attributeId: string, dto: CreateAttributeOptionDto) {
    const attribute = await this.getAttribute(attributeId);
    const value = dto.value.trim();
    const clash = await this.prisma.attributeOption.findUnique({
      where: {
        attributeDefinitionId_value: { attributeDefinitionId: attributeId, value },
      },
    });
    if (clash) {
      throw new ConflictException(`La valeur « ${value} » existe déjà pour cet attribut`);
    }
    const count = await this.prisma.attributeOption.count({
      where: { attributeDefinitionId: attributeId },
    });
    return this.prisma.attributeOption.create({
      data: {
        attributeDefinitionId: attributeId,
        value,
        label: dto.label?.trim() || value,
        displayOrder: dto.displayOrder ?? count,
      },
    });
  }

  async updateOption(
    attributeId: string,
    optionId: string,
    dto: UpdateAttributeOptionDto,
  ) {
    await this.getAttribute(attributeId);
    const option = await this.prisma.attributeOption.findFirst({
      where: { id: optionId, attributeDefinitionId: attributeId },
    });
    if (!option) throw new NotFoundException('Valeur introuvable pour cet attribut');

    const data: Prisma.AttributeOptionUpdateInput = {};
    if (dto.value !== undefined) {
      const value = dto.value.trim();
      const clash = await this.prisma.attributeOption.findFirst({
        where: {
          attributeDefinitionId: attributeId,
          value,
          NOT: { id: optionId },
        },
      });
      if (clash) {
        throw new ConflictException(`La valeur « ${value} » existe déjà pour cet attribut`);
      }
      data.value = value;
    }
    if (dto.label !== undefined) data.label = dto.label.trim();
    if (dto.displayOrder !== undefined) data.displayOrder = dto.displayOrder;

    return this.prisma.attributeOption.update({ where: { id: optionId }, data });
  }

  /**
   * Supprime une valeur possible. Les produits qui la portaient conservent
   * leur valeur sous forme de texte : on ne perd pas l'information déjà
   * saisie, on retire seulement la référence de l'option.
   */
  async deleteOption(attributeId: string, optionId: string) {
    const option = await this.prisma.attributeOption.findFirst({
      where: { id: optionId, attributeDefinitionId: attributeId },
    });
    if (!option) throw new NotFoundException('Valeur introuvable pour cet attribut');

    const affected = await this.prisma.productAttribute.findMany({
      where: { optionId },
      select: { id: true, productId: true },
    });
    for (const row of affected) {
      await this.prisma.productAttribute.update({
        where: { id: row.id },
        data: { optionId: null, textValue: option.label },
      });
    }
    await this.prisma.attributeOption.delete({ where: { id: optionId } });
    return { success: true, detachedProducts: affected.length };
  }

  // =========================================================================
  // 2. LA TAXONOMIE DE PLATEFORME
  // =========================================================================

  /**
   * Les categories de boutique et le schema d'attributs qu'elles portent.
   *
   * ZennShop est un marche de boutiques : chaque boutique organise ses
   * produits et ses categories comme elle l'entend. La plateforme n'impose
   * donc AUCUNE taxonomie - elle decrit seulement les informations
   * gouvernees qu'elle attend sur les fiches d'une categorie ("un tissu a une
   * composition et un grammage", un telephone a une memoire et un ecran).
   *
   * Cette liste sert a l'administrateur a voir, boutique par boutique, ou la
   * qualite des fiches peut etre amelioree : une categorie sans schema, un
   * attribut obligatoire qu'aucun produit ne renseigne, etc.
   */
  async listCategoriesWithSchema(
    opts: { boutiqueId?: string; q?: string } = {},
  ) {
    const search = opts.q?.trim();
    const categories = await this.prisma.category.findMany({
      where: {
        ...(opts.boutiqueId ? { boutiqueId: opts.boutiqueId } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' as const } },
                {
                  boutique: {
                    name: { contains: search, mode: 'insensitive' as const },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        boutique: { select: { id: true, name: true, slug: true, status: true } },
        attributes: {
          include: {
            attributeDefinition: {
              select: {
                id: true,
                key: true,
                label: true,
                dataType: true,
                isActive: true,
              },
            },
          },
          orderBy: { displayOrder: 'asc' },
        },
        _count: { select: { products: true } },
      },
      orderBy: [{ boutique: { name: 'asc' } }, { name: 'asc' }],
    });

    return categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      boutiqueId: c.boutiqueId,
      boutiqueName: c.boutique.name,
      boutiqueSlug: c.boutique.slug,
      boutiqueStatus: c.boutique.status,
      productsCount: c._count.products,
      requiredCount: c.attributes.filter((a) => a.isRequired).length,
      attributesCount: c.attributes.length,
      attributes: c.attributes.map((link) => ({
        id: link.id,
        attributeDefinitionId: link.attributeDefinitionId,
        key: link.attributeDefinition.key,
        label: link.attributeDefinition.label,
        dataType: link.attributeDefinition.dataType,
        isActive: link.attributeDefinition.isActive,
        isRequired: link.isRequired,
        displayOrder: link.displayOrder,
      })),
    }));
  }

  /**
   * Remplace le schema d'attributs d'une categorie de BOUTIQUE : la liste
   * recue fait foi (ce qui n'y est plus est detache, ce qui y est est ajoute
   * ou reconfigure). Un attribut declare mais inactif reste masque du schema.
   */
  async setCategoryAttributes(
    categoryId: string,
    dto: SetCategoryAttributesDto,
  ) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true, name: true, slug: true, boutiqueId: true },
    });
    if (!category) throw new NotFoundException('Categorie introuvable');

    const ids = dto.attributes.map((a) => a.attributeDefinitionId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Un attribut est liste plusieurs fois');
    }
    const known = await this.prisma.attributeDefinition.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    if (known.length !== ids.length) {
      throw new BadRequestException('Un attribut du schema est introuvable');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.categoryAttribute.deleteMany({ where: { categoryId } });
      if (ids.length) {
        await tx.categoryAttribute.createMany({
          data: dto.attributes.map((a, index) => ({
            categoryId,
            attributeDefinitionId: a.attributeDefinitionId,
            isRequired: a.isRequired ?? false,
            displayOrder: a.displayOrder ?? index,
          })),
        });
      }
    });

    return this.getSchema(categoryId);
  }

  // =========================================================================
  // 3. LE SCHÉMA — ce qu'une catégorie attend
  // =========================================================================

  /**
   * Schéma d'attributs d'une catégorie de plateforme : définitions, options
   * et contraintes. Seuls les attributs actifs sont retournés.
   */
  async getSchema(categoryId: string): Promise<ResolvedAttribute[]> {
    const links = await this.prisma.categoryAttribute.findMany({
      where: { categoryId },
      orderBy: { displayOrder: 'asc' },
      include: {
        attributeDefinition: {
          include: { options: { orderBy: { displayOrder: 'asc' } } },
        },
      },
    });

    return links
      .filter((l) => l.attributeDefinition.isActive)
      .map((l) => ({
        id: l.attributeDefinition.id,
        key: l.attributeDefinition.key,
        label: l.attributeDefinition.label,
        description: l.attributeDefinition.description,
        dataType: l.attributeDefinition.dataType,
        unit: l.attributeDefinition.unit,
        isRequired: l.isRequired || l.attributeDefinition.isRequired,
        isFilterable: l.attributeDefinition.isFilterable,
        isSearchable: l.attributeDefinition.isSearchable,
        isVariantAxis: l.attributeDefinition.isVariantAxis,
        displayOrder: l.displayOrder || l.attributeDefinition.displayOrder,
        options: l.attributeDefinition.options.map((o) => ({
          id: o.id,
          value: o.value,
          label: o.label,
        })),
      }));
  }

  /**
   * Schéma d'une catégorie BOUTIQUE : on retrouve la catégorie de plateforme
   * par le slug de la catégorie boutique (les deux taxonomies partagent les
   * mêmes slugs — cf. `ProductsService.findPublicCategories`).
   */
  async getSchemaForBoutiqueCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: {
        id: true,
        name: true,
        slug: true,
        boutiqueId: true,
        boutique: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!category) throw new NotFoundException('Categorie introuvable');

    return {
      category: {
        id: category.id,
        name: category.name,
        slug: category.slug,
        boutiqueId: category.boutiqueId,
        boutiqueName: category.boutique.name,
      },
      attributes: await this.getSchema(category.id),
    };
  }

  /** Schéma public d'une catégorie de plateforme, par slug */
  async getPublicSchema(slug: string) {
    const categories = await this.prisma.category.findMany({
      where: { slug },
      select: { id: true, name: true, slug: true },
    });
    if (!categories.length) throw new NotFoundException('Categorie introuvable');

    const seen = new Map<string, ResolvedAttribute>();
    for (const category of categories) {
      for (const attribute of await this.getSchema(category.id)) {
        if (!seen.has(attribute.id)) seen.set(attribute.id, attribute);
      }
    }

    return {
      category: { name: categories[0].name, slug: categories[0].slug },
      attributes: [...seen.values()].sort((a, b) => a.displayOrder - b.displayOrder),
    };
  }

  // =========================================================================
  // 4. LES VALEURS — validation, écriture, lecture
  // =========================================================================

  /**
   * Valide et normalise les valeurs d'attributs fournies pour un produit.
   *
   * Règles :
   *  - un attribut hors schéma de la catégorie est REFUSÉ (le schéma
   *    gouverne ; les notes libres du vendeur passent par `extraMetadata`) ;
   *  - la valeur doit respecter le `dataType` de l'attribut ;
   *  - un attribut obligatoire du schéma doit être renseigné.
   */
  async normalizeAttributeInputs(
    categoryId: string | null,
    inputs: ProductAttributeInputDto[],
  ): Promise<NormalizedAttributeValue[]> {
    if (!inputs.length) return [];
    if (!categoryId) {
      throw new BadRequestException(
        "Ce produit n'est rattache a aucune categorie : les attributs ne peuvent pas etre renseignes.",
      );
    }

    const schema = await this.getSchema(categoryId);
    const byKey = new Map(schema.map((a) => [a.key, a]));

    const seen = new Set<string>();
    const normalized: NormalizedAttributeValue[] = [];

    for (const input of inputs) {
      const key = input.key.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const definition = byKey.get(key);
      if (!definition) {
        throw new BadRequestException(
          `L'attribut « ${input.key} » ne fait pas partie du schéma de cette catégorie.`,
        );
      }

      const raw = input.value;
      const isEmpty =
        raw === undefined ||
        raw === null ||
        (typeof raw === 'string' && raw.trim() === '');

      if (isEmpty) {
        normalized.push({
          definitionId: definition.id,
          key: definition.key,
          label: definition.label,
          optionId: null,
          textValue: null,
          numberValue: null,
          booleanValue: null,
          displayValue: '',
        });
        continue;
      }

      switch (definition.dataType) {
        case AttributeDataType.ENUM: {
          const wanted = String(raw).trim();
          const option = definition.options.find((o) => o.value === wanted);
          if (!option) {
            throw new BadRequestException(
              `« ${wanted} » n'est pas une valeur possible pour l'attribut « ${definition.label} ».`,
            );
          }
          normalized.push({
            definitionId: definition.id,
            key: definition.key,
            label: definition.label,
            optionId: option.id,
            textValue: null,
            numberValue: null,
            booleanValue: null,
            displayValue: option.label,
          });
          break;
        }
        case AttributeDataType.NUMBER: {
          const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
          if (!Number.isFinite(num)) {
            throw new BadRequestException(
              `La valeur de « ${definition.label} » doit être un nombre.`,
            );
          }
          normalized.push({
            definitionId: definition.id,
            key: definition.key,
            label: definition.label,
            optionId: null,
            textValue: null,
            numberValue: new Prisma.Decimal(num),
            booleanValue: null,
            displayValue: definition.unit ? `${num} ${definition.unit}` : String(num),
          });
          break;
        }
        case AttributeDataType.BOOLEAN: {
          let bool: boolean;
          if (typeof raw === 'boolean') bool = raw;
          else if (raw === 'true' || raw === 1 || raw === '1') bool = true;
          else if (raw === 'false' || raw === 0 || raw === '0') bool = false;
          else {
            throw new BadRequestException(
              `La valeur de « ${definition.label} » doit être vrai ou faux.`,
            );
          }
          normalized.push({
            definitionId: definition.id,
            key: definition.key,
            label: definition.label,
            optionId: null,
            textValue: null,
            numberValue: null,
            booleanValue: bool,
            displayValue: bool ? 'Oui' : 'Non',
          });
          break;
        }
        case AttributeDataType.DATE: {
          const text = String(raw).trim();
          const parsed = new Date(text);
          if (Number.isNaN(parsed.getTime())) {
            throw new BadRequestException(
              `La valeur de « ${definition.label} » doit être une date valide (AAAA-MM-JJ).`,
            );
          }
          normalized.push({
            definitionId: definition.id,
            key: definition.key,
            label: definition.label,
            optionId: null,
            textValue: text,
            numberValue: null,
            booleanValue: null,
            displayValue: text,
          });
          break;
        }
        default: {
          const text = String(raw).trim();
          if (text.length > 500) {
            throw new BadRequestException(
              `La valeur de « ${definition.label} » ne peut pas dépasser 500 caractères.`,
            );
          }
          normalized.push({
            definitionId: definition.id,
            key: definition.key,
            label: definition.label,
            optionId: null,
            textValue: text,
            numberValue: null,
            booleanValue: null,
            displayValue: text,
          });
        }
      }
    }

    // Contrôle des obligatoires : on n'exige que les attributs réellement
    // renseignables (une valeur possible existe pour les ENUM).
    const missing = schema
      .filter((a) => a.isRequired)
      .filter(
        (a) =>
          !normalized.some(
            (n) => n.definitionId === a.id && this.hasValue(n),
          ),
      )
      .map((a) => a.label);

    if (missing.length) {
      throw new BadRequestException(
        `Attribut(s) obligatoire(s) manquant(s) : ${missing.join(', ')}`,
      );
    }

    return normalized;
  }

  /** Une valeur normalisée porte-t-elle quelque chose ? */
  private hasValue(value: NormalizedAttributeValue): boolean {
    return (
      value.optionId !== null ||
      value.textValue !== null ||
      value.numberValue !== null ||
      value.booleanValue !== null
    );
  }

  /**
   * Écrit les valeurs d'attributs d'un produit (remplacement atomique).
   * Seules les valeurs renseignées sont conservées : une case vide est
   * retirée plutôt que stockée vide.
   */
  async replaceProductAttributes(
    tx: Prisma.TransactionClient,
    productId: string,
    values: NormalizedAttributeValue[],
  ) {
    const kept = values.filter((v) => this.hasValue(v));
    await tx.productAttribute.deleteMany({ where: { productId } });
    if (kept.length) {
      await tx.productAttribute.createMany({
        data: kept.map((v) => ({
          productId,
          attributeDefinitionId: v.definitionId,
          optionId: v.optionId,
          textValue: v.textValue,
          numberValue: v.numberValue,
          booleanValue: v.booleanValue,
        })),
      });
    }
    return kept;
  }

  /** Valeurs d'attributs d'un produit, prêtes à l'affichage */
  async readProductAttributes(productId: string | string[]) {
    const ids = Array.isArray(productId) ? productId : [productId];
    const rows = await this.prisma.productAttribute.findMany({
      where: { productId: { in: ids } },
      include: {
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
        option: { select: { value: true, label: true } },
      },
      orderBy: { attributeDefinition: { displayOrder: 'asc' } },
    });

    const grouped = new Map<string, ProductAttributeView[]>();
    for (const row of rows) {
      const view: ProductAttributeView = {
        id: row.attributeDefinition.id,
        key: row.attributeDefinition.key,
        label: row.attributeDefinition.label,
        dataType: row.attributeDefinition.dataType,
        unit: row.attributeDefinition.unit,
        value: this.rawValue(row),
        displayValue: this.displayValue(row),
      };
      const list = grouped.get(row.productId) ?? [];
      list.push(view);
      grouped.set(row.productId, list);
    }
    return grouped;
  }

  /** Valeur brute, typée, d'une ligne d'attribut */
  private rawValue(row: {
    textValue: string | null;
    numberValue: Prisma.Decimal | null;
    booleanValue: boolean | null;
    option: { value: string; label: string } | null;
  }): string | number | boolean | null {
    if (row.option) return row.option.value;
    if (row.numberValue !== null) return row.numberValue.toNumber();
    if (row.booleanValue !== null) return row.booleanValue;
    if (row.textValue !== null) return row.textValue;
    return null;
  }

  /** Valeur formatée pour l'affichage (unité, libellé d'option, oui/non) */
  private displayValue(row: {
    textValue: string | null;
    numberValue: Prisma.Decimal | null;
    booleanValue: boolean | null;
    option: { value: string; label: string } | null;
    attributeDefinition: { dataType: AttributeDataType; unit: string | null };
  }): string {
    if (row.option) return row.option.label;
    if (row.numberValue !== null) {
      const num = row.numberValue.toNumber();
      const formatted = Number.isInteger(num) ? String(num) : String(num);
      return row.attributeDefinition.unit
        ? `${formatted} ${row.attributeDefinition.unit}`
        : formatted;
    }
    if (row.booleanValue !== null) return row.booleanValue ? 'Oui' : 'Non';
    return row.textValue ?? '';
  }

  // =========================================================================
  // 5. LE JOURNAL DES MODIFICATIONS
  // =========================================================================

  /**
   * Compare deux jeux de valeurs d'attributs et produit les entrées de
   * journal (ajout, suppression, changement de valeur).
   */
  diffAttributes(
    previous: Array<{ id: string; key: string; label: string; displayValue: string }>,
    next: Array<{ id: string; key: string; label: string; displayValue: string }>,
  ): ChangeEntry[] {
    const before = new Map(previous.map((v) => [v.key, v]));
    const after = new Map(next.map((v) => [v.key, v]));
    const entries: ChangeEntry[] = [];

    for (const [key, value] of after) {
      const old = before.get(key);
      if (!old) {
        entries.push({
          field: `attr:${key}`,
          oldValue: null,
          newValue: value.displayValue,
          attributeDefinitionId: value.id,
        });
      } else if (old.displayValue !== value.displayValue) {
        entries.push({
          field: `attr:${key}`,
          oldValue: old.displayValue,
          newValue: value.displayValue,
          attributeDefinitionId: value.id,
        });
      }
    }
    for (const [key, value] of before) {
      if (!after.has(key)) {
        entries.push({
          field: `attr:${key}`,
          oldValue: value.displayValue,
          newValue: null,
          attributeDefinitionId: value.id,
        });
      }
    }
    return entries;
  }

  /** Écrit les entrées de journal pour un produit */
  async logChanges(
    tx: Prisma.TransactionClient,
    productId: string,
    actor: { id: string; role: Role } | null,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    entries: ChangeEntry[],
    source = 'seller',
  ) {
    if (!entries.length) return;
    await tx.productChangeLog.createMany({
      data: entries.map((e) => ({
        productId,
        actorId: actor?.id ?? null,
        actorRole: actor?.role ?? 'SYSTEM',
        action,
        field: e.field,
        oldValue: e.oldValue,
        newValue: e.newValue,
        attributeDefinitionId: e.attributeDefinitionId ?? null,
        source,
      })),
    });
  }

  /** Historique des modifications d'un produit (plus récent d'abord) */
  async getProductHistory(productId: string, limit = 100) {
    return this.prisma.productChangeLog.findMany({
      where: { productId },
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  }

  /** Vérifie qu'un produit appartient bien à la boutique demandée */
  private async assertProductInBoutique(boutiqueId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, boutiqueId },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Produit introuvable');
    return product;
  }

  /**
   * Métadonnées complètes d'un produit pour son vendeur : le schéma que sa
   * catégorie attend, les valeurs déjà saisies et les notes libres.
   */
  async getProductMetadata(boutiqueId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, boutiqueId },
      select: {
        id: true,
        name: true,
        slug: true,
        categoryId: true,
        extraMetadata: true,
        category: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!product) throw new NotFoundException('Produit introuvable');

    const values = await this.readProductAttributes(product.id);
    const schema = product.categoryId
      ? await this.getSchema(product.categoryId)
      : [];

    return {
      product: {
        id: product.id,
        name: product.name,
        slug: product.slug,
        categoryId: product.categoryId,
        extraMetadata: product.extraMetadata,
        category: product.category,
      },
      schema,
      attributes: values.get(product.id) ?? [],
    };
  }

  /** Historique d'un produit, vérifié dans le périmètre de la boutique */
  async getProductHistoryForBoutique(boutiqueId: string, productId: string) {
    await this.assertProductInBoutique(boutiqueId, productId);
    return this.getProductHistory(productId, 100);
  }

  // =========================================================================
  // 6. LES FACETTES — filtres du catalogue
  // =========================================================================

  /**
   * Facettes d'une catégorie de plateforme : pour chaque attribut filtrable,
   * les valeurs disponibles et le nombre de produits qui les portent.
   *
   * L'agrégation se fait en mémoire sur les valeurs d'attributs des produits
   * actifs — volume attendu d'une marketplace de démonstration. Au-delà,
   * il faudra une table de compteurs maintenance.
   */
  async getFacets(slug?: string) {
    // La categorie demandee est une categorie de BOUTIQUE : le marketplace
    // regroupe les boutiques par slug, on englobe donc toutes les categories
    // de boutique qui portent ce slug.
    const categories = slug
      ? await this.prisma.category.findMany({
          where: { slug },
          select: { id: true, name: true, slug: true },
        })
      : [];
    const categoryIds = categories.map((c) => c.id);

    const filterable = await this.prisma.attributeDefinition.findMany({
      where: { isFilterable: true, isActive: true },
      include: { options: { orderBy: { displayOrder: 'asc' } } },
      orderBy: { displayOrder: 'asc' },
    });

    // Attributs effectivement rattaches aux categories demandees
    const links = categoryIds.length
      ? await this.prisma.categoryAttribute.findMany({
          where: { categoryId: { in: categoryIds } },
          select: { attributeDefinitionId: true },
        })
      : [];
    const inCategory = new Set(links.map((l) => l.attributeDefinitionId));

    const scoped = filterable.filter((a) =>
      categoryIds.length ? inCategory.has(a.id) : true,
    );

    const rows = await this.prisma.productAttribute.findMany({
      where: {
        attributeDefinitionId: { in: scoped.map((a) => a.id) },
        product: {
          isActive: true,
          boutique: { status: 'ACTIVE' },
          ...(categoryIds.length ? { categoryId: { in: categoryIds } } : {}),
        },
      },
      select: {
        attributeDefinitionId: true,
        optionId: true,
        textValue: true,
        numberValue: true,
        booleanValue: true,
      },
    });

    const facets = scoped.map((attribute) => {
      const own = rows.filter((r) => r.attributeDefinitionId === attribute.id);

      if (attribute.dataType === AttributeDataType.ENUM) {
        const counts = new Map<string, number>();
        for (const row of own) {
          if (!row.optionId) continue;
          counts.set(row.optionId, (counts.get(row.optionId) ?? 0) + 1);
        }
        return {
          id: attribute.id,
          key: attribute.key,
          label: attribute.label,
          dataType: attribute.dataType,
          unit: attribute.unit,
          type: 'enum' as const,
          values: attribute.options.map((o) => ({
            value: o.value,
            label: o.label,
            count: counts.get(o.id) ?? 0,
          })),
        };
      }

      if (attribute.dataType === AttributeDataType.NUMBER) {
        const numbers = own
          .map((r) => r.numberValue?.toNumber() ?? null)
          .filter((n): n is number => n !== null);
        return {
          id: attribute.id,
          key: attribute.key,
          label: attribute.label,
          dataType: attribute.dataType,
          unit: attribute.unit,
          type: 'range' as const,
          min: numbers.length ? Math.min(...numbers) : null,
          max: numbers.length ? Math.max(...numbers) : null,
          count: numbers.length,
        };
      }

      if (attribute.dataType === AttributeDataType.BOOLEAN) {
        const trues = own.filter((r) => r.booleanValue === true).length;
        const falses = own.filter((r) => r.booleanValue === false).length;
        return {
          id: attribute.id,
          key: attribute.key,
          label: attribute.label,
          dataType: attribute.dataType,
          unit: attribute.unit,
          type: 'boolean' as const,
          values: [
            { value: 'true', label: 'Oui', count: trues },
            { value: 'false', label: 'Non', count: falses },
          ],
        };
      }

      const counts = new Map<string, number>();
      for (const row of own) {
        if (!row.textValue) continue;
        counts.set(row.textValue, (counts.get(row.textValue) ?? 0) + 1);
      }
      return {
        id: attribute.id,
        key: attribute.key,
        label: attribute.label,
        dataType: attribute.dataType,
        unit: attribute.unit,
        type: 'text' as const,
        values: [...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20)
          .map(([value, count]) => ({ value, label: value, count })),
      };
    });

    return {
      category: categories[0] ?? null,
      facets,
    };
  }

  /**
   * Traduit des filtres `attr=clé:valeur` en contraintes Prisma.
   * Un même filtre peut être répété : les valeurs d'une même clé sont
   * combinées en OU, les clés différentes en ET.
   */
  async buildAttributeWhere(filters: AttributeFilter[]): Promise<Prisma.ProductWhereInput[]> {
    if (!filters.length) return [];

    const keys = [...new Set(filters.map((f) => f.key.trim().toLowerCase()))];
    const definitions = await this.prisma.attributeDefinition.findMany({
      where: { key: { in: keys }, isActive: true },
      include: { options: true },
    });
    const byKey = new Map(definitions.map((d) => [d.key, d]));

    const where: Prisma.ProductWhereInput[] = [];

    for (const filter of filters) {
      const key = filter.key.trim().toLowerCase();
      const definition = byKey.get(key);
      if (!definition) continue;

      const conditions: Prisma.ProductAttributeWhereInput[] = [];

      for (const raw of filter.values) {
        const value = raw.trim();
        if (!value) continue;

        // Plage numérique : `poids:100-500`
        const range = /^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/.exec(value);
        if (definition.dataType === AttributeDataType.NUMBER && range) {
          conditions.push({
            attributeDefinitionId: definition.id,
            numberValue: {
              gte: new Prisma.Decimal(range[1]),
              lte: new Prisma.Decimal(range[2]),
            },
          });
          continue;
        }

        // Comparaison numérique : `poids:>=100`, `poids:<=500`
        const comparison = /^(>=|<=|>|<)(.+)$/.exec(value);
        if (
          definition.dataType === AttributeDataType.NUMBER &&
          comparison
        ) {
          const bound = Number(comparison[2]);
          if (Number.isFinite(bound)) {
            const decimal = new Prisma.Decimal(bound);
            conditions.push({
              attributeDefinitionId: definition.id,
              numberValue:
                comparison[1] === '>='
                  ? { gte: decimal }
                  : comparison[1] === '>'
                    ? { gt: decimal }
                    : comparison[1] === '<='
                      ? { lte: decimal }
                      : { lt: decimal },
            });
            continue;
          }
        }

        switch (definition.dataType) {
          case AttributeDataType.ENUM: {
            const option = definition.options.find((o) => o.value === value);
            if (option) {
              conditions.push({
                attributeDefinitionId: definition.id,
                optionId: option.id,
              });
            }
            break;
          }
          case AttributeDataType.NUMBER: {
            const num = Number(value);
            if (Number.isFinite(num)) {
              conditions.push({
                attributeDefinitionId: definition.id,
                numberValue: new Prisma.Decimal(num),
              });
            }
            break;
          }
          case AttributeDataType.BOOLEAN: {
            if (value === 'true' || value === 'false') {
              conditions.push({
                attributeDefinitionId: definition.id,
                booleanValue: value === 'true',
              });
            }
            break;
          }
          default:
            conditions.push({
              attributeDefinitionId: definition.id,
              textValue: { equals: value, mode: 'insensitive' },
            });
        }
      }

      if (conditions.length) {
        where.push({
          attributes: {
            some: { OR: conditions },
          },
        });
      }
    }

    return where;
  }

  // =========================================================================
  // 7. LES MÉTADONNÉES LIBRES DU VENDEUR
  // =========================================================================

  /**
   * Valide le sac de métadonnées libres : uniquement des scalaires, peu de
   * clés, valeurs courtes. C'est le receptacle des informations qui n'ont
   * pas d'attribut déclaré (nuancier, délai de livraison, garantie
   * خاص…). Le champ reste non gouverné : il n'est ni filtrable ni indexé.
   */
  sanitizeExtraMetadata(
    extra: Record<string, unknown> | undefined | null,
  ): Record<string, string | number | boolean> | undefined {
    if (!extra) return undefined;
    const entries = Object.entries(extra);
    if (!entries.length) return undefined;
    if (entries.length > MAX_EXTRA_METADATA_KEYS) {
      throw new BadRequestException(
        `Maximum ${MAX_EXTRA_METADATA_KEYS} métadonnées libres par produit`,
      );
    }
    const clean: Record<string, string | number | boolean> = {};
    for (const [rawKey, rawValue] of entries) {
      const key = rawKey.trim().slice(0, 60);
      if (!key) continue;
      if (rawValue === null || rawValue === undefined) continue;
      if (typeof rawValue === 'number') {
        if (!Number.isFinite(rawValue)) {
          throw new BadRequestException(
            `La métadonnée « ${key} » doit être un nombre fini`,
          );
        }
        clean[key] = rawValue;
      } else if (typeof rawValue === 'boolean') {
        clean[key] = rawValue;
      } else if (typeof rawValue === 'string') {
        const text = rawValue.trim().slice(0, MAX_EXTRA_METADATA_VALUE_LENGTH);
        if (text) clean[key] = text;
      } else {
        throw new BadRequestException(
          `La métadonnée « ${key} » doit être un texte, un nombre ou un booléen`,
        );
      }
    }
    return Object.keys(clean).length ? clean : undefined;
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  /** Normalise une clé technique : minuscules, tirets, sans accent */
  private normalizeKey(value: string): string {
    return (
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'attribut'
    );
  }
}

/** Vue publique d'une valeur d'attribut produit */
export interface ProductAttributeView {
  id: string;
  key: string;
  label: string;
  dataType: AttributeDataType;
  unit: string | null;
  value: string | number | boolean | null;
  displayValue: string;
}
