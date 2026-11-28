import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateCertificationRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  businessSummary?: string;
}

export class AttachCertificationDocumentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  type: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  label: string;

  @IsString()
  @MaxLength(64)
  storedObjectId: string;
}

export class AdminCertificationDecisionDto {
  @IsEnum(['APPROVED', 'REJECTED', 'NEEDS_MORE_INFO', 'REVOKED'] as const)
  decision: 'APPROVED' | 'REJECTED' | 'NEEDS_MORE_INFO' | 'REVOKED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
