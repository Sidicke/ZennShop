import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

/**
 * Rattachement d'un attribut au schéma d'une catégorie DE BOUTIQUE.
 * `isRequired` redéfinit l'exigence au niveau de la catégorie : un attribut
 * peut être obligatoire dans une catégorie et facultatif dans une autre.
 */
export class CategoryAttributeInputDto {
  @IsString()
  attributeDefinitionId: string;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

/** Remplacement complet du schéma d'attributs d'une catégorie */
export class SetCategoryAttributesDto {
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => CategoryAttributeInputDto)
  attributes: CategoryAttributeInputDto[];
}
