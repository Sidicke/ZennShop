import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BoutiqueOwnerGuard } from '../boutiques/guards/boutique-owner.guard';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CreateAttributeDto,
  CreateAttributeOptionDto,
  UpdateAttributeDto,
  UpdateAttributeOptionDto,
} from './dto/attribute.dto';
import { SetCategoryAttributesDto } from './dto/platform-category.dto';
import { DataDictionaryService } from './data-dictionary.service';
import { MetadataService } from './metadata.service';

/**
 * Console d'administration des métadonnées — le registre, le schéma par
 * catégorie, le dictionnaire de données et l'historique des modifications.
 * Réservé à l'administrateur plateforme : c'est lui qui décide des attributs
 * et de ce que chaque catégorie attend.
 */
@ApiTags('metadata')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/metadata')
export class MetadataAdminController {
  constructor(
    private readonly metadata: MetadataService,
    private readonly dictionary: DataDictionaryService,
  ) {}

  /* ===== Registre des attributs ===== */

  @Get('attributes')
  @ApiOperation({ summary: 'Registre des attributs (définitions, options, catégories, usage)' })
  listAttributes() {
    return this.metadata.listAttributes();
  }

  @Get('attributes/:id')
  @ApiOperation({ summary: 'Détail d’un attribut' })
  getAttribute(@Param('id') id: string) {
    return this.metadata.getAttribute(id);
  }

  @Post('attributes')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer un attribut dans le registre' })
  createAttribute(@Body() dto: CreateAttributeDto) {
    return this.metadata.createAttribute(dto);
  }

  @Patch('attributes/:id')
  @ApiOperation({ summary: 'Modifier un attribut' })
  updateAttribute(@Param('id') id: string, @Body() dto: UpdateAttributeDto) {
    return this.metadata.updateAttribute(id, dto);
  }

  @Delete('attributes/:id')
  @ApiOperation({ summary: 'Supprimer un attribut (refusé s’il porte encore des valeurs)' })
  deleteAttribute(@Param('id') id: string, @Query('force') force?: string) {
    return this.metadata.deleteAttribute(id, force === 'true');
  }

  @Post('attributes/:id/options')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ajouter une valeur possible à un attribut ENUM' })
  addOption(@Param('id') id: string, @Body() dto: CreateAttributeOptionDto) {
    return this.metadata.addOption(id, dto);
  }

  @Patch('attributes/:id/options/:optionId')
  @ApiOperation({ summary: 'Modifier une valeur possible' })
  updateOption(
    @Param('id') id: string,
    @Param('optionId') optionId: string,
    @Body() dto: UpdateAttributeOptionDto,
  ) {
    return this.metadata.updateOption(id, optionId, dto);
  }

  @Delete('attributes/:id/options/:optionId')
  @ApiOperation({ summary: 'Supprimer une valeur possible (les produits conservent leur valeur en texte)' })
  deleteOption(@Param('id') id: string, @Param('optionId') optionId: string) {
    return this.metadata.deleteOption(id, optionId);
  }

  /* ===== Schémas par catégorie de boutique ===== */

  @Get('categories')
  @ApiOperation({
    summary:
      'Catégories de boutique et leur schéma d’attributs (la taxonomie appartient à chaque boutique)',
  })
  listCategories(
    @Query('boutiqueId') boutiqueId?: string,
    @Query('q') q?: string,
  ) {
    return this.metadata.listCategoriesWithSchema({ boutiqueId, q });
  }

  @Put('categories/:id/attributes')
  @ApiOperation({ summary: 'Remplacer le schéma d’attributs d’une catégorie de boutique' })
  setCategoryAttributes(
    @Param('id') id: string,
    @Body() dto: SetCategoryAttributesDto,
  ) {
    return this.metadata.setCategoryAttributes(id, dto);
  }

  /* ===== Dictionnaire et traçabilité ===== */

  @Get('dictionary')
  @ApiOperation({ summary: 'Dictionnaire de données généré depuis le schéma (structure + métadonnées)' })
  async dictionaryJson() {
    return this.dictionary.build();
  }

  @Get('dictionary/markdown')
  @ApiOperation({ summary: 'Dictionnaire de données au format Markdown' })
  async dictionaryMarkdown() {
    return this.dictionary.toMarkdown();
  }

  @Get('changelog/:productId')
  @ApiOperation({ summary: 'Historique des modifications d’un produit' })
  productHistory(
    @Param('productId') productId: string,
    @Query('limit') limit?: string,
  ) {
    return this.metadata.getProductHistory(
      productId,
      limit ? Number(limit) : 100,
    );
  }
}

/**
 * Côté vendeur : le schéma que sa catégorie attend (pour construire le
 * formulaire produit), les valeurs déjà saisies et l'historique.
 */
@ApiTags('metadata')
@ApiBearerAuth()
@Roles('VENDEUR', 'ADMIN')
@Controller('metadata')
export class MetadataSellerController {
  constructor(private readonly metadata: MetadataService) {}

  @Get('categories/:categoryId/schema')
  @ApiOperation({
    summary: 'Schéma d’attributs attendu par une catégorie (formulaire vendeur)',
  })
  categorySchema(@Param('categoryId') categoryId: string) {
    return this.metadata.getSchemaForBoutiqueCategory(categoryId);
  }

  @Get('boutique/:boutiqueId/products/:productId/attributes')
  @UseGuards(BoutiqueOwnerGuard)
  @ApiOperation({ summary: 'Schéma et valeurs d’attributs d’un produit' })
  productAttributes(
    @Param('boutiqueId') boutiqueId: string,
    @Param('productId') productId: string,
  ) {
    return this.metadata.getProductMetadata(boutiqueId, productId);
  }

  @Get('boutique/:boutiqueId/products/:productId/history')
  @UseGuards(BoutiqueOwnerGuard)
  @ApiOperation({ summary: 'Historique des modifications d’un produit' })
  productHistory(
    @Param('boutiqueId') boutiqueId: string,
    @Param('productId') productId: string,
  ) {
    return this.metadata.getProductHistoryForBoutique(boutiqueId, productId);
  }
}

/**
 * Côté public : le schéma d'une catégorie (fiche technique attendue) et
 * les facettes disponibles pour filtrer le catalogue.
 */
@ApiTags('metadata')
@Public()
@Controller('metadata/public')
export class MetadataPublicController {
  constructor(private readonly metadata: MetadataService) {}

  @Get('categories/:slug/schema')
  @ApiOperation({ summary: 'Schéma d’attributs public d’une catégorie de plateforme' })
  categorySchema(@Param('slug') slug: string) {
    return this.metadata.getPublicSchema(slug);
  }

  @Get('facets')
  @ApiOperation({ summary: 'Facettes de filtrage du catalogue (valeurs et compteurs)' })
  facets(@Query('category') category?: string) {
    return this.metadata.getFacets(category);
  }
}
