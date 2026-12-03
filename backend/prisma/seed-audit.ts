import { PrismaClient } from '@prisma/client';
import { rebuildAuditTimeline } from './audit-seed';

/**
 * Remet la chronologie de l'audit en cohérence : mise en ligne des produits,
 * journal des modifications vendeurs, décisions d'administration.
 *
 * Le seed complet (`npm run prisma:seed`) fait la même chose en fin de
 * chaîne ; ce script permet de la rejouer sans re-seed complet.
 *
 * Le SQL qui porte la logique est dans `audit-timeline.sql` — il peut aussi
 * être exécuté directement, sans Node :
 *   docker exec -i zennshop-postgres psql -U postgres -d zennshop \
 *     -v ON_ERROR_STOP=1 < backend/prisma/audit-timeline.sql
 */
async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await rebuildAuditTimeline(prisma);
    console.log(
      `✅ Chronologie d'audit : ${result.statements} passes (catalogue, journal, décisions)`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
