import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const MAX_QUERY_OR_PARAM_LENGTH = 2000;

/**
 * Pipe global de sanitisation des entrées (CWE-20 / CWE-388).
 * - Rejette tout octet nul (`\0`) dans les paramètres, requêtes et corps JSON
 *   (évite les erreurs PostgreSQL UTF-8 22021 / 500 Internal Server Error).
 * - Limite la longueur des chaînes brutes dans `query` et `param`.
 */
@Injectable()
export class InputSanitizationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (value === null || value === undefined) return value;
    const isQueryOrParam = metadata.type === 'query' || metadata.type === 'param';
    this.validateNode(value, isQueryOrParam, 0);
    return value;
  }

  private validateNode(node: unknown, isQueryOrParam: boolean, depth: number): void {
    if (depth > 16) {
      throw new BadRequestException('Structure de données trop imbriquée.');
    }
    if (typeof node === 'string') {
      if (node.includes('\0')) {
        throw new BadRequestException('Caractère nul interdit dans les paramètres.');
      }
      if (isQueryOrParam && node.length > MAX_QUERY_OR_PARAM_LENGTH) {
        throw new BadRequestException('Paramètre de requête trop long.');
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        this.validateNode(item, isQueryOrParam, depth + 1);
      }
      return;
    }
    if (typeof node === 'object' && node !== null && !(node instanceof Date) && !Buffer.isBuffer(node)) {
      for (const val of Object.values(node as Record<string, unknown>)) {
        this.validateNode(val, isQueryOrParam, depth + 1);
      }
    }
  }
}
