import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/**
 * Payload du beacon de trafic.
 *
 * Aucune donnée personnelle : le navigateur envoie un identifiant local
 * anonyme et le chemin demandé. Le serveur enrichit ensuite la visite avec le
 * contexte (boutique, produit, univers) en résolvant le chemin.
 */
export class RecordTrafficDto {
  /** Chemin public demandé, avec sa query string. */
  @IsString()
  @MaxLength(300)
  path: string;

  /** Visiteur anonyme — identifiant local conservé par le navigateur. */
  @IsString()
  @MaxLength(64)
  visitorId: string;

  /** Session de navigation (30 min d'inactivité = nouvelle session). */
  @IsString()
  @MaxLength(64)
  sessionId: string;

  /** Référent : on ne garde que l'hôte, jamais l'URL complète. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  referrer?: string;

  /**
   * Campagne : d'où vient la visite (utm_source / utm_medium / utm_campaign).
   * Trois valeurs courtes, jamais l'URL complète ni les paramètres de suivi
   * advertising — seul ce qui sert à dire « cette visite vient de là ».
   */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmSource?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmMedium?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  utmCampaign?: string;

  /** Appareil : "mobile", "tablet", "desktop". */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  device?: string;

  /** Temps passé sur la page précédente (mesuré par le navigateur). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3_600_000)
  durationMs?: number;
}
