import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MetadataService } from './metadata.service';

/**
 * DataDictionaryService — le dictionnaire de données de la plateforme.
 * ---------------------------------------------------------------------------
 * Point clé : le dictionnaire n'est pas RÉDIGÉ à la main, il est GÉNÉRÉ
 * depuis le code. La structure de la base est lue dans le DMMF de Prisma
 * (la même source que le client généré), et le registre des métadonnées
 * vient de la base. Conséquence : le dictionnaire ne peut pas devenir
 * faux — il est produit par la même vérité que le schéma.
 *
 * Le rendu Markdown est fourni pour être copié dans un document de
 * référence ; le JSON sert aux écrans d'administration.
 */
@Injectable()
export class DataDictionaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly metadata: MetadataService,
  ) {}

  /** Dictionnaire complet : structure de la base + métadonnées gouvernées */
  async build() {
    const [attributes, categories] = await Promise.all([
      this.metadata.listAttributes(),
      this.metadata.listCategoriesWithSchema(),
    ]);

    const usage = await this.prisma.productAttribute.groupBy({
      by: ['attributeDefinitionId'],
      _count: { _all: true },
    });
    const usageByAttribute = new Map(
      usage.map((u) => [u.attributeDefinitionId, u._count._all]),
    );

    const dmmf = Prisma.dmmf.datamodel;

    return {
      generatedAt: new Date().toISOString(),
      source: 'schema.prisma (DMMF Prisma) + registre des métadonnées',
      database: {
        models: dmmf.models.map((model) => ({
          name: model.name,
          documentation: model.documentation ?? null,
          primaryKey: model.primaryKey?.fields ?? [],
          uniqueFields: model.uniqueFields.map((f) => [...f]),
          fields: model.fields.map((field) => ({
            name: field.name,
            type: field.type,
            kind: field.kind,
            isRequired: field.isRequired,
            isList: field.isList,
            isId: field.isId,
            isUnique: field.isUnique,
            hasDefaultValue: field.hasDefaultValue,
            relationName: field.relationName ?? null,
            documentation: field.documentation ?? null,
          })),
        })),
        enums: dmmf.enums.map((e) => ({
          name: e.name,
          values: e.values.map((v) => v.name),
        })),
      },
      metadata: {
        attributes: attributes.map((a) => ({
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
          usageCount: usageByAttribute.get(a.id) ?? 0,
          options: a.options.map((o) => ({ value: o.value, label: o.label })),
          categories: a.categories.map((c) => ({
            slug: c.slug,
            name: c.name,
            boutiqueName: c.boutiqueName,
            isRequired: c.isRequired,
          })),
        })),
        categories: categories.map((c) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          boutiqueName: c.boutiqueName,
          productsCount: c.productsCount,
          attributes: c.attributes.map((a) => ({
            key: a.key,
            label: a.label,
            dataType: a.dataType,
            isRequired: a.isRequired,
          })),
        })),
      },
    };
  }

  /** Rendu Markdown du dictionnaire (copiable dans un document) */
  async toMarkdown(): Promise<string> {
    const dictionary = await this.build();
    const lines: string[] = [];

    lines.push('# Dictionnaire de données — ZennShop');
    lines.push('');
    lines.push(
      `_Généré le ${dictionary.generatedAt} depuis ${dictionary.source}._`,
    );
    lines.push('');
    lines.push('## 1. Métadonnées gouvernées');
    lines.push('');
    lines.push('| Clé | Libellé | Type | Unité | Filtre | Usage | Catégories |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const a of dictionary.metadata.attributes) {
      lines.push(
        `| \`${a.key}\` | ${a.label} | ${a.dataType} | ${a.unit ?? '—'} | ${
          a.isFilterable ? 'oui' : 'non'
        } | ${a.usageCount} | ${a.categories.length} |`,
      );
    }
    lines.push('');
    lines.push('## 2. Schémas par catégorie de boutique');
    lines.push('');
    lines.push(
      'Chaque boutique organise ses propres catégories. La plateforme décrit, pour chaque catégorie, les informations gouvernées attendues sur les fiches produits.',
    );
    lines.push('');
    lines.push('| Boutique | Catégorie | Slug | Attributs | Produits |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const c of dictionary.metadata.categories) {
      lines.push(
        `| ${c.boutiqueName} | ${c.name} | \`${c.slug}\` | ${c.attributes
          .map((a) => a.key)
          .join(', ') || '—'} | ${c.productsCount} |`,
      );
    }
    lines.push('');
    lines.push('## 3. Structure de la base');
    lines.push('');
    for (const model of dictionary.database.models) {
      lines.push(`### ${model.name}`);
      lines.push('');
      lines.push('| Champ | Type | Requis | Liste |');
      lines.push('| --- | --- | --- | --- |');
      for (const f of model.fields) {
        lines.push(
          `| ${f.name} | ${String(f.kind) === 'relation' ? `→ ${f.type}` : f.type} | ${
            f.isRequired ? 'oui' : 'non'
          } | ${f.isList ? 'oui' : 'non'} |`,
        );
      }
      lines.push('');
    }
    lines.push('## 4. Énumérations');
    lines.push('');
    for (const e of dictionary.database.enums) {
      lines.push(`- **${e.name}** : ${e.values.join(', ')}`);
    }
    lines.push('');

    return lines.join('\n');
  }
}
