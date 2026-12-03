import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/**
 * Avis client.
 *
 * La note va de 1 à 5 : c'est une note d'achat, pas un vote. Le commentaire
 * est facultatif mais borné — un avis reste lisible.
 */
export class CreateReviewDto {
  /** Note : 1 (très mauvais) à 5 (parfait). */
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  /** Commentaire facultatif. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
