import { PrismaClient } from '@prisma/client';
import { generateProcessEvents } from './tracking-seed';

/**
 * Régénère uniquement les traces de traitements (ProcessEvent).
 *
 * Le seed complet (`npm run prisma:seed`) fait la même chose en fin de
 * chaîne ; ce script permet de rafraîchir le suivi sans rejouer tout le jeu
 * de démonstration (utile en développement, quand on ajuste l'écran de
 * suivi ou qu'un flux a été instrumenté).
 */
async function main() {
  const prisma = new PrismaClient();
  try {
    await prisma.processEvent.deleteMany();
    const count = await generateProcessEvents(prisma);
    console.log(`✅ ${count} traces de traitements (commandes, paiements, envois, échecs)`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
