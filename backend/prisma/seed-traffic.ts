import { PrismaClient } from '@prisma/client';
import { generateTraffic } from './traffic-seed';

/**
 * Rejoue uniquement le trafic de démonstration : sessions de navigation,
 * référents, appareils, et commandes rattachées à une session (conversion).
 *
 * Utile pour ajuster la mesure sans re-seed complet.
 */
async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await generateTraffic(prisma);
    console.log(
      `✅ Trafic : ${result.events} visites, ${result.sessions} sessions, ${result.converted} commandes rattachées`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
