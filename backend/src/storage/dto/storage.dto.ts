import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { StoragePurpose } from '@prisma/client';

export class RequestUploadDto {
  @IsEnum(StoragePurpose)
  purpose: StoragePurpose;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  boutiqueId?: string;

  @IsString()
  @MaxLength(120)
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(20 * 1024 * 1024)
  sizeBytes: number;
}

export class ConfirmUploadDto {
  @IsString()
  @MaxLength(64)
  objectId: string;
}
