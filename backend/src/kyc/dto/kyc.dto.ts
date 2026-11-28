import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { KycSellerType, VerificationDocumentType } from '@prisma/client';
import { LegalDocumentAcceptanceItemDto } from '../../legal/dto/record-acceptance.dto';

export const ACCEPTED_ID_DOCUMENT_TYPES = ['CNI', 'PASSPORT', 'CIP'] as const;
export type AcceptedIdDocumentType = (typeof ACCEPTED_ID_DOCUMENT_TYPES)[number];

export const DOCUMENT_SIDES = ['FRONT', 'BACK', 'PASSPORT_ID', 'SUPPORTING'] as const;
export type KycDocumentSide = (typeof DOCUMENT_SIDES)[number];

export class UpdateKycProfileDto {
  @IsOptional()
  @IsEnum(KycSellerType)
  sellerType?: KycSellerType;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  legalName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  businessAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  taxId?: string;

  @IsOptional()
  @IsIn(ACCEPTED_ID_DOCUMENT_TYPES)
  idDocumentType?: AcceptedIdDocumentType;

  @IsOptional()
  @IsBoolean()
  privacyAccepted?: boolean;
}

export class AttachKycDocumentDto {
  @IsEnum(VerificationDocumentType)
  type: VerificationDocumentType;

  @IsOptional()
  @IsIn(DOCUMENT_SIDES)
  documentSide?: KycDocumentSide;

  @IsOptional()
  @IsIn(ACCEPTED_ID_DOCUMENT_TYPES)
  idDocumentType?: AcceptedIdDocumentType;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  label: string;

  @IsString()
  @MaxLength(64)
  storedObjectId: string;
}

export class SubmitKycDossierDto {
  @IsOptional()
  @IsBoolean()
  privacyAccepted?: boolean;

  @IsOptional()
  @IsIn(ACCEPTED_ID_DOCUMENT_TYPES)
  idDocumentType?: AcceptedIdDocumentType;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LegalDocumentAcceptanceItemDto)
  acceptedLegalDocs?: LegalDocumentAcceptanceItemDto[];
}

export class AdminKycDecisionDto {
  @IsEnum(['APPROVED', 'REJECTED', 'NEEDS_MORE_INFO'] as const)
  decision: 'APPROVED' | 'REJECTED' | 'NEEDS_MORE_INFO';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
