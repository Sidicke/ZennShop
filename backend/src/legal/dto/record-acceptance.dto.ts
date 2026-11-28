import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { LEGAL_ACCEPTANCE_CONTEXTS, type LegalAcceptanceContext } from '../legal-catalog';

export class LegalDocumentAcceptanceItemDto {
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  slug: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  version?: string;
}

export class RecordLegalAcceptancesDto {
  @IsIn(LEGAL_ACCEPTANCE_CONTEXTS)
  context: LegalAcceptanceContext;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LegalDocumentAcceptanceItemDto)
  documents: LegalDocumentAcceptanceItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  orderId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  boutiqueId?: string;
}
