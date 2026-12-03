import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ModerationTargetType } from '@prisma/client';

/**
 * Signalement de contenu.
 *
 * Un signalement est une **accusation** : il ouvre une file de travail pour
 * l'équipe, il ne décide de rien. Les cibles possibles sont bornées par
 * l'énumération : pas de cible libre qui slumped dans une table.
 */
export class CreateReportDto {
  /** Nature de la cible signalée. */
  @IsEnum(ModerationTargetType)
  targetType!: ModerationTargetType;

  /** Identifiant de la cible (produit, boutique, utilisateur…). */
  @IsString()
  @MaxLength(64)
  targetId!: string;

  /** Libellé lisible de la cible, pour que la file de travail soit parlante. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  targetLabel?: string;

  /** Motif du signalement — obligatoire : un signalement sans motif n'est pas exploitable. */
  @IsString()
  @MaxLength(300)
  reason!: string;

  /** Détail libre : ce que le signaleur a vu. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;

  /** Gravité perçue : "low", "medium" (défaut) ou "high". */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  severity?: string;
}
