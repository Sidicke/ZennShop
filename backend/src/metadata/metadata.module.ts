import { Module } from '@nestjs/common';
import { BoutiqueOwnerGuard } from '../boutiques/guards/boutique-owner.guard';
import { DataDictionaryService } from './data-dictionary.service';
import {
  MetadataAdminController,
  MetadataPublicController,
  MetadataSellerController,
} from './metadata.controller';
import { MetadataService } from './metadata.service';

/**
 * Module de gestion des métadonnées.
 * - `MetadataService` : registre, schémas, valeurs, journal, facettes.
 * - `DataDictionaryService` : dictionnaire de données généré depuis le code.
 *
 * Le module est importé par `ProductsModule` : la création et la
 * modification d'un produit passent par la validation du schéma
 * d'attributs de sa catégorie.
 */
@Module({
  controllers: [
    MetadataAdminController,
    MetadataSellerController,
    MetadataPublicController,
  ],
  providers: [MetadataService, DataDictionaryService, BoutiqueOwnerGuard],
  exports: [MetadataService, DataDictionaryService],
})
export class MetadataModule {}
