import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Valeur d'attribut saisie pour un produit.
 *
 * Le type n'est PAS validé ici : c'est le service qui le déduit de la
 * définition de l'attribut (`dataType`) et qui rejette une valeur
 * incohérente (« la valeur "lourd" n'est pas un nombre »). Le DTO ne porte
 * que l'identification de l'attribut et la valeur brute.
 */
export class ProductAttributeInputDto {
  /** Clé technique de l'attribut (celle du registre) */
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  key: string;

  /**
   * Valeur brute : texte, nombre ou booléen selon le `dataType` de
   * l'attribut. `null` / absent = valeur non renseignée.
   */
  @IsOptional()
  value?: unknown;
}
