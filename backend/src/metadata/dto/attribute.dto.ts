import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { AttributeDataType } from '@prisma/client';

/** Valeur possible d'un attribut de type ENUM */
export class CreateAttributeOptionDto {
  /** Identifiant technique de l'option (unique par attribut) */
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  value: string;

  /** Libellé affiché (défaut : la valeur technique) */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

export class UpdateAttributeOptionDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  value?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}

/** Création d'un attribut métier dans le registre de la plateforme */
export class CreateAttributeDto {
  /** Clé technique stable (slug) — utilisée par l'API et les filtres */
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  key: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  label: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsEnum(AttributeDataType)
  dataType: AttributeDataType;

  /** Unité de mesure ("g", "cm", "mois"…) affichée après la valeur */
  @IsOptional()
  @IsString()
  @MaxLength(16)
  unit?: string;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  /** Génère une facette de recherche */
  @IsOptional()
  @IsBoolean()
  isFilterable?: boolean;

  @IsOptional()
  @IsBoolean()
  isSearchable?: boolean;

  /** Axe de variation (taille, couleur…) */
  @IsOptional()
  @IsBoolean()
  isVariantAxis?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;

  /** Valeurs possibles (obligatoires pour un attribut de type ENUM) */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => CreateAttributeOptionDto)
  options?: CreateAttributeOptionDto[];
}

/** Mise à jour partielle d'un attribut */
export class UpdateAttributeDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  key?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  description?: string;

  @IsOptional()
  @IsEnum(AttributeDataType)
  dataType?: AttributeDataType;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  unit?: string;

  @IsOptional()
  @IsBoolean()
  isRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  isFilterable?: boolean;

  @IsOptional()
  @IsBoolean()
  isSearchable?: boolean;

  @IsOptional()
  @IsBoolean()
  isVariantAxis?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  displayOrder?: number;
}
