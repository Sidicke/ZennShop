import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * Trafic de démonstration — des sessions de navigation plausibles.
 * =========================================================================
 * Le trafic mesuré n'a de valeur que s'il raconte une histoire cohérente :
 * des visiteurs qui consultent, des sessions qui s'étirent, et des
 * commandes qui naissent d'une session.
 *
 * Ce module rejoue donc le parcours réel :
 *
 *   1. des sessions sur les 45 derniers jours (accueil → univers → produit →
 *      boutique → panier), avec référent et appareil ;
 *   2. une partie des commandes de la période est rattachée à une session :
 *      c'est la conversion mesurée ;
 *   3. le reste des commandes vient d'autres canaux (WhatsApp direct, par
 *      exemple) — elles n'ont pas de session, et c'est normal.
 */

export type TrafficSeedOptions = {
  random?: () => number;
  /** Fenêtre couverte, en jours. */
  days?: number;
  /** Sessions créées par jour (avant variation). */
  sessionsPerDay?: number;
};

type PathStep = {
  kind: string;
  path: string;
  productId: string | null;
  boutiqueId: string | null;
  categorySlug: string | null;
};

const CATEGORY_SLUGS = [
  'mode',
  'beaute',
  'tissus',
  'tech',
  'telephone',
  'audio',
  'accessoires',
  'artisanat',
];

const REFERRERS = [
  'direct',
  'direct',
  'direct',
  'whatsapp.com',
  'instagram.com',
  'facebook.com',
  'google.com',
  'tiktok.com',
];

const DEVICES = [
  'mobile',
  'mobile',
  'mobile',
  'mobile',
  'mobile',
  'desktop',
  'desktop',
  'tablet',
];

export async function generateTraffic(
  prisma: PrismaClient,
  options: TrafficSeedOptions = {},
): Promise<{ events: number; sessions: number; converted: number }> {
  const random = options.random ?? Math.random;
  const days = options.days ?? 45;
  const sessionsPerDay = options.sessionsPerDay ?? 62;

  await prisma.trafficEvent.deleteMany();

  const [products, boutiques, orders] = await Promise.all([
    prisma.product.findMany({
      select: { id: true, slug: true, boutiqueId: true },
      take: 500,
    }),
    prisma.boutique.findMany({
      select: { id: true, slug: true },
      take: 500,
    }),
    prisma.order.findMany({
      select: {
        id: true,
        reference: true,
        createdAt: true,
        boutiqueId: true,
        items: {
          select: {
            product: { select: { id: true, slug: true, boutiqueId: true } },
          },
        },
      },
    }),
  ]);

  if (!products.length || !boutiques.length) {
    return { events: 0, sessions: 0, converted: 0 };
  }

  const now = Date.now();
  const dayMs = 86_400_000;

  /** Parcours d'une session : de l'accueil à la fiche produit. */
  const buildSteps = (
    productId: string | null,
    productSlug: string | null,
    boutiqueId: string | null,
    boutiqueSlug: string | null,
  ): PathStep[] => {
    const steps: PathStep[] = [];
    const push = (step: PathStep) => steps.push(step);

    const entry: PathStep = random() < 0.55
      ? { kind: 'page_view', path: '/', productId: null, boutiqueId: null, categorySlug: null }
      : { kind: 'page_view', path: '/marketplace', productId: null, boutiqueId: null, categorySlug: null };
    push(entry);

    if (random() < 0.7) {
      const slug = CATEGORY_SLUGS[Math.floor(random() * CATEGORY_SLUGS.length)];
      push({ kind: 'category_view', path: `/categorie/${slug}`, productId: null, boutiqueId: null, categorySlug: slug });
    }

    if (productSlug) {
      push({
        kind: 'product_view',
        path: `/produit/${productSlug}`,
        productId,
        boutiqueId,
        categorySlug: null,
      });
      if (boutiqueSlug && random() < 0.45) {
        push({ kind: 'boutique_view', path: `/boutique/${boutiqueSlug}`, productId: null, boutiqueId, categorySlug: null });
      }
      if (random() < 0.35) {
        push({ kind: 'page_view', path: '/checkout', productId: null, boutiqueId, categorySlug: null });
      }
    }

    return steps;
  };

  const events: Prisma.TrafficEventCreateManyInput[] = [];
  const orderLinks = new Map<string, string>(); // orderId → sessionId
  let sessionCount = 0;
  let convertedCount = 0;

  const pickProduct = () => products[Math.floor(random() * products.length)];
  const pickBoutique = () => boutiques[Math.floor(random() * boutiques.length)];

  /**
   * Un visiteur garde son appareil d'une session à l'autre : c'est ce qui
   * rend la répartition par appareil lisible (sinon un même visiteur compte
   * plusieurs fois, une fois par appareil).
   */
  const visitorDevices = new Map<string, string>();
  const deviceOf = (visitorId: string): string => {
    const existing = visitorDevices.get(visitorId);
    if (existing) return existing;
    const device = DEVICES[Math.floor(random() * DEVICES.length)];
    visitorDevices.set(visitorId, device);
    return device;
  };

  /** Visiteurs qui reviennent : un même identifiant sur plusieurs sessions. */
  const returningVisitors = new Map<string, number>();
  for (let i = 0; i < Math.round(sessionsPerDay * days * 0.35); i += 1) {
    returningVisitors.set(`v-ret-${i}`, 1);
  }

  /* -- 1. Sessions qui convertissent ---------------------------------- */
  /*
   * Une partie des commandes de la période est rattachée à une session : le
   * visiteur a browsé la vitrine avant d'acheter. Les autres viennent d'un
   * canal externe (WhatsApp, téléphone) et n'ont pas de session.
   */
  for (const order of orders) {
    if (random() > 0.4) continue; // ~40 % des commandes viennent d'un canal direct
    const item = order.items[0]?.product;
    const product = item ?? pickProduct();
    const boutique = boutiques.find((b) => b.id === product.boutiqueId) ?? pickBoutique();
    const sessionId = `s-order-${order.id}`;
    const startedAt = order.createdAt.getTime() - (3 + Math.floor(random() * 25)) * 60_000;

    const steps = buildSteps(
      product.id,
      product.slug,
      product.boutiqueId,
      boutique.slug,
    );
    steps.forEach((step, index) => {
      events.push({
        kind: step.kind,
        path: step.path,
        visitorId: `v-buyer-${order.id}`,
        sessionId,
        boutiqueId: step.boutiqueId,
        productId: step.productId,
        categorySlug: step.categorySlug,
        referrer: REFERRERS[Math.floor(random() * REFERRERS.length)],
        device: deviceOf(`v-buyer-${order.id}`),
        durationMs: 12_000 + Math.floor(random() * 220_000),
        createdAt: new Date(startedAt + index * (20_000 + Math.floor(random() * 90_000))),
      });
    });

    orderLinks.set(order.id, sessionId);
    sessionCount += 1;
    convertedCount += 1;
  }

  /* -- 2. Sessions sans commande --------------------------------------- */
  for (let day = days; day >= 0; day -= 1) {
    const dayStart = now - day * dayMs;
    const weekday = new Date(dayStart).getUTCDay();
    // Week-end plus chargé, et une tendance douce à la hausse.
    const weekend = weekday === 0 || weekday === 6 ? 1.35 : 1;
    const growth = 1 + (days - day) / (days * 2.5);
    const count = Math.round(sessionsPerDay * weekend * growth * (0.8 + random() * 0.4));

    for (let s = 0; s < count; s += 1) {
      const visitorId =
        random() < 0.35
          ? `v-ret-${Math.floor(random() * Math.max(returningVisitors.size, 1))}`
          : `v-${Math.floor(random() * 1_000_000).toString(36)}`;
      const sessionId = `s-${day}-${s}-${Math.floor(random() * 1e6).toString(36)}`;
      const sessionStart = dayStart - Math.floor(random() * dayMs);
      const product = pickProduct();
      const boutique = boutiques.find((b) => b.id === product.boutiqueId) ?? pickBoutique();

      const steps = buildSteps(
        random() < 0.75 ? product.id : null,
        random() < 0.75 ? product.slug : null,
        product.boutiqueId,
        boutique.slug,
      );

      steps.forEach((step, index) => {
        events.push({
          kind: step.kind,
          path: step.path,
          visitorId,
          sessionId,
          boutiqueId: step.boutiqueId,
          productId: step.productId,
          categorySlug: step.categorySlug,
          referrer: REFERRERS[Math.floor(random() * REFERRERS.length)],
          device: deviceOf(visitorId),
          durationMs: 8_000 + Math.floor(random() * 240_000),
          createdAt: new Date(sessionStart + index * (25_000 + Math.floor(random() * 120_000))),
        });
      });

      sessionCount += 1;
    }
  }

  for (let i = 0; i < events.length; i += 500) {
    await prisma.trafficEvent.createMany({
      data: events.slice(i, i + 500),
    });
  }

  // La commande porte la session qui l'a produite : la conversion devient
  // mesurable côté administration.
  for (const [orderId, sessionId] of orderLinks) {
    await prisma.order.update({
      where: { id: orderId },
      data: { sessionId },
    });
  }

  return { events: events.length, sessions: sessionCount, converted: convertedCount };
}
