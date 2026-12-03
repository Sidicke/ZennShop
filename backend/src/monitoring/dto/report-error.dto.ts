import { IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Signalement d'erreur remonté par le navigateur.
 *
 * Le message et la source sont bornés : un rapport d'erreur ne doit pas
 * pouvoir transporter un payload arbitraire. La **signature** de regroupement
 * n'est pas acceptée du client : elle est calculée côté serveur.
 */
export class ReportErrorDto {
  /** Origine du signalement : "client" (navigateur) ou "server". */
  @IsIn(['server', 'client'])
  kind!: 'server' | 'client';

  /** Page, route ou composant concerné. */
  @IsString()
  @MaxLength(300)
  source!: string;

  /** Message d'erreur. */
  @IsString()
  @MaxLength(1000)
  message!: string;

  /** Extrait de pile (tronqué côté serveur). */
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  stack?: string;

  /** Contexte libre : user agent, referrer, identifiant utilisateur… */
  @IsOptional()
  @IsObject()
  context?: Record<string, unknown>;
}
