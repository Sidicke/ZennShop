import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PrismaClient } from '@prisma/client';

/**
 * Chronologie de l'audit — « qui a fait quoi, quand ».
 * =========================================================================
 * Un journal sans dates ne prouve rien : l'administration doit pouvoir
 * remonter le temps. `prisma/audit-timeline.sql` étale la vie de la plateforme
 * sur plusieurs semaines :
 *
 *   - les boutiques ne mettent pas tous leurs produits en ligne le même jour ;
 *   - les modifications vendors suivent la mise en ligne du produit ;
 *   - les décisions d'administration s'intercalent dans le flux.
 *
 * Le SQL est la source unique : il est exécuté par le seed (ici) et peut être
 * rejoué seul (`psql < backend/prisma/audit-timeline.sql`) sans Node — utile
 * quand la machine est à court de mémoire.
 */

const SQL_FILE = join(__dirname, 'audit-timeline.sql');
const SEPARATOR = '-- @statement';

export async function rebuildAuditTimeline(
  prisma: PrismaClient,
): Promise<{ statements: number }> {
  const sql = readFileSync(SQL_FILE, 'utf8');
  const statements = sql
    .split(SEPARATOR)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith('--'));

  for (const statement of statements) {
    await prisma.$executeRawUnsafe(statement);
  }

  return { statements: statements.length };
}
