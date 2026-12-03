import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RecordTrafficDto } from './dto/record-traffic.dto';

/**
 * Trafic mesuré — ce que la vitrine a réellement vu.
 * =========================================================================
 * Les tableaux de bord déduisaient les « visiteurs » des commandes : on ne
 * pouvait pas distinguer une personne qui regarde d'une personne qui achète,
 * ni savoir qu'un univers attire du monde sans vendre.
 *
 * Ici chaque affichage de page est compté, avec le contexte qui l'a produit.
 * Deux notions sont tenues séparées, et c'est tout l'intérêt :
 *
 *   - le VISITEUR : une personne qui consulte la vitrine ;
 *   - l'ACHETEUR : une personne qui a commandé.
 *
 * La conversion se mesure session par session : `Order.sessionId` relie la
 * commande à la session qui l'a produite.
 */
@Injectable()
export class TrafficService {
  private readonly logger = new Logger(TrafficService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Enregistre une visite.
   *
   * Ne doit JAMAIS faire échouer la vitrine : une erreur de mesure ne doit
   * pas casser la page affichée au client.
   */
  async record(input: RecordTrafficDto, userId?: string | null): Promise<void> {
    try {
      const context = await this.resolveContext(input.path);
      await this.prisma.trafficEvent.create({
        data: {
          kind: context.kind,
          path: input.path.slice(0, 300),
          visitorId: input.visitorId.slice(0, 64),
          sessionId: input.sessionId.slice(0, 64),
          userId: userId ?? null,
          boutiqueId: context.boutiqueId,
          productId: context.productId,
          categorySlug: context.categorySlug,
          referrer: input.referrer ? input.referrer.slice(0, 200) : null,
          utmSource: input.utmSource ? input.utmSource.slice(0, 100) : null,
          utmMedium: input.utmMedium ? input.utmMedium.slice(0, 100) : null,
          utmCampaign: input.utmCampaign ? input.utmCampaign.slice(0, 100) : null,
          device: input.device ?? null,
          durationMs: input.durationMs ?? null,
        },
      });
    } catch (e) {
      this.logger.warn(
        `visite non enregistrée : ${(e as Error).message?.slice(0, 160)}`,
      );
    }
  }

  /**
   * Déduit le contexte d'une visite à partir du chemin demandé : la fiche
   * produit rattache la visite à son produit ET à sa boutique, la page
   * boutique à la boutique, la page catégorie à l'univers.
   */
  private async resolveContext(path: string) {
    const clean = (path.split('?')[0] ?? '/').replace(/\/+$/, '') || '/';
    const segments = clean.split('/').filter(Boolean);

    if (segments[0] === 'produit' && segments[1]) {
      const slug = decodeURIComponent(segments[1]);
      const product = await this.prisma.product.findFirst({
        where: { slug, isActive: true },
        select: { id: true, boutiqueId: true },
      });
      return {
        kind: 'product_view',
        productId: product?.id ?? null,
        boutiqueId: product?.boutiqueId ?? null,
        categorySlug: null,
      };
    }

    if (segments[0] === 'boutique' && segments[1]) {
      const slug = decodeURIComponent(segments[1]);
      const boutique = await this.prisma.boutique.findFirst({
        where: { slug },
        select: { id: true },
      });
      return {
        kind: 'boutique_view',
        productId: null,
        boutiqueId: boutique?.id ?? null,
        categorySlug: null,
      };
    }

    if (segments[0] === 'categorie' && segments[1]) {
      return {
        kind: 'category_view',
        productId: null,
        boutiqueId: null,
        categorySlug: decodeURIComponent(segments[1]),
      };
    }

    if (segments[0] === 'recherche') {
      return {
        kind: 'search',
        productId: null,
        boutiqueId: null,
        categorySlug: null,
      };
    }

    return {
      kind: 'page_view',
      productId: null,
      boutiqueId: null,
      categorySlug: null,
    };
  }

  /**
   * Synthèse du trafic mesuré sur la fenêtre.
   *
   * Distingue explicitement visiteurs et acheteurs, et donne le taux de
   * conversion (sessions qui ont commandé) plutôt qu'un chiffre unique qui
   * mélangerait les deux.
   */
  async summary(days = 30) {
    const windowDays = Math.min(365, Math.max(1, Math.floor(days) || 30));
    const now = Date.now();
    const since = new Date(now - windowDays * 86_400_000);
    const prevSince = new Date(now - 2 * windowDays * 86_400_000);

    const [
      totals,
      previous,
      devices,
      referrers,
      series,
      topPaths,
      topProducts,
      topBoutiques,
      topCategories,
      commerce,
    ] = await Promise.all([
      this.prisma.$queryRaw<Array<TrafficTotals>>(Prisma.sql`
        SELECT
          COUNT(*)::int AS "pageViews",
          COUNT(DISTINCT "visitorId")::int AS "uniqueVisitors",
          COUNT(DISTINCT "sessionId")::int AS "sessions",
          COALESCE(AVG("durationMs"), 0)::int AS "avgDurationMs"
        FROM "TrafficEvent"
        WHERE "createdAt" >= ${since}
      `),
      this.prisma.$queryRaw<Array<TrafficTotals>>(Prisma.sql`
        SELECT
          COUNT(*)::int AS "pageViews",
          COUNT(DISTINCT "visitorId")::int AS "uniqueVisitors",
          COUNT(DISTINCT "sessionId")::int AS "sessions",
          0 AS "avgDurationMs"
        FROM "TrafficEvent"
        WHERE "createdAt" >= ${prevSince} AND "createdAt" < ${since}
      `),
      this.prisma.$queryRaw<Array<{ device: string; views: number; visitors: number }>>(
        Prisma.sql`
          SELECT COALESCE("device", 'inconnu') AS device,
            COUNT(*)::int AS views,
            COUNT(DISTINCT "visitorId")::int AS visitors
          FROM "TrafficEvent"
          WHERE "createdAt" >= ${since}
          GROUP BY 1
          ORDER BY 2 DESC
        `,
      ),
      this.prisma.$queryRaw<Array<{ referrer: string; views: number; visitors: number }>>(
        Prisma.sql`
          SELECT COALESCE("referrer", 'direct') AS referrer,
            COUNT(*)::int AS views,
            COUNT(DISTINCT "visitorId")::int AS visitors
          FROM "TrafficEvent"
          WHERE "createdAt" >= ${since}
          GROUP BY 1
          ORDER BY 2 DESC
          LIMIT 8
        `,
      ),
      this.prisma.$queryRaw<Array<{ date: Date; views: number; visitors: number; sessions: number }>>(
        Prisma.sql`
          SELECT date_trunc('day', "createdAt")::date AS date,
            COUNT(*)::int AS views,
            COUNT(DISTINCT "visitorId")::int AS visitors,
            COUNT(DISTINCT "sessionId")::int AS sessions
          FROM "TrafficEvent"
          WHERE "createdAt" >= ${since}
          GROUP BY 1
          ORDER BY 1
        `,
      ),
      this.prisma.$queryRaw<Array<{ path: string; views: number; visitors: number }>>(
        Prisma.sql`
          SELECT "path",
            COUNT(*)::int AS views,
            COUNT(DISTINCT "visitorId")::int AS visitors
          FROM "TrafficEvent"
          WHERE "createdAt" >= ${since}
          GROUP BY 1
          ORDER BY 2 DESC
          LIMIT 10
        `,
      ),
      this.prisma.$queryRaw<Array<{ id: string; name: string; boutiqueName: string; views: number; visitors: number }>>(
        Prisma.sql`
          SELECT p."id", p."name", b."name" AS "boutiqueName",
            COUNT(*)::int AS views,
            COUNT(DISTINCT t."visitorId")::int AS visitors
          FROM "TrafficEvent" t
          JOIN "Product" p ON p."id" = t."productId"
          JOIN "Boutique" b ON b."id" = p."boutiqueId"
          WHERE t."createdAt" >= ${since}
          GROUP BY 1, 2, 3
          ORDER BY 4 DESC
          LIMIT 10
        `,
      ),
      this.prisma.$queryRaw<Array<{ id: string; name: string; views: number; visitors: number; sessions: number }>>(
        Prisma.sql`
          SELECT b."id", b."name",
            COUNT(*)::int AS views,
            COUNT(DISTINCT t."visitorId")::int AS visitors,
            COUNT(DISTINCT t."sessionId")::int AS sessions
          FROM "TrafficEvent" t
          JOIN "Boutique" b ON b."id" = t."boutiqueId"
          WHERE t."createdAt" >= ${since}
          GROUP BY 1, 2
          ORDER BY 3 DESC
          LIMIT 10
        `,
      ),
      this.prisma.$queryRaw<Array<{ slug: string; views: number; visitors: number }>>(
        Prisma.sql`
          SELECT "categorySlug" AS slug,
            COUNT(*)::int AS views,
            COUNT(DISTINCT "visitorId")::int AS visitors
          FROM "TrafficEvent"
          WHERE "createdAt" >= ${since} AND "categorySlug" IS NOT NULL
          GROUP BY 1
          ORDER BY 2 DESC
          LIMIT 10
        `,
      ),
      this.prisma.$queryRaw<Array<{ convertedSessions: number; buyers: number; orders: number }>>(
        Prisma.sql`
          SELECT
            (SELECT COUNT(DISTINCT "sessionId")::int FROM "Order"
              WHERE "sessionId" IS NOT NULL AND "createdAt" >= ${since}) AS "convertedSessions",
            (SELECT COUNT(DISTINCT "customerPhone")::int FROM "Order"
              WHERE "createdAt" >= ${since} AND "status" <> 'CANCELLED') AS buyers,
            (SELECT COUNT(*)::int FROM "Order"
              WHERE "createdAt" >= ${since} AND "status" <> 'CANCELLED') AS orders
        `,
      ),
    ]);

    const current = totals[0] ?? {
      pageViews: 0,
      uniqueVisitors: 0,
      sessions: 0,
      avgDurationMs: 0,
    };
    const before = previous[0] ?? {
      pageViews: 0,
      uniqueVisitors: 0,
      sessions: 0,
      avgDurationMs: 0,
    };
    const shop = commerce[0] ?? { convertedSessions: 0, buyers: 0, orders: 0 };

    const conversionRate = current.sessions
      ? Math.round((shop.convertedSessions / current.sessions) * 1000) / 10
      : 0;

    return {
      windowDays,
      since,
      pageViews: current.pageViews,
      uniqueVisitors: current.uniqueVisitors,
      sessions: current.sessions,
      avgDurationMs: current.avgDurationMs,
      avgPagesPerSession: current.sessions
        ? Math.round((current.pageViews / current.sessions) * 10) / 10
        : 0,
      /** Sessions qui ont-abouti à une commande : la conversion mesurée. */
      convertedSessions: shop.convertedSessions,
      conversionRate,
      /** Acheteurs uniques (téléphone distinct) sur la période. */
      buyers: shop.buyers,
      orders: shop.orders,
      previous: {
        pageViews: before.pageViews,
        uniqueVisitors: before.uniqueVisitors,
        sessions: before.sessions,
      },
      devices,
      referrers,
      series: series.map((s) => ({
        date: s.date.toISOString().slice(0, 10),
        views: s.views,
        visitors: s.visitors,
        sessions: s.sessions,
      })),
      topPaths,
      topProducts,
      topBoutiques,
      topCategories,
    };
  }

  /** Trafic d'une boutique : ses pages vues, ses visiteurs, sa conversion. */
  async boutiqueSummary(boutiqueId: string, days = 30) {
    const windowDays = Math.min(365, Math.max(1, Math.floor(days) || 30));
    const since = new Date(Date.now() - windowDays * 86_400_000);

    const [totals, topProducts, converted] = await Promise.all([
      this.prisma.$queryRaw<Array<{ pageViews: number; uniqueVisitors: number; sessions: number }>>(
        Prisma.sql`
          SELECT COUNT(*)::int AS "pageViews",
            COUNT(DISTINCT "visitorId")::int AS "uniqueVisitors",
            COUNT(DISTINCT "sessionId")::int AS "sessions"
          FROM "TrafficEvent"
          WHERE "createdAt" >= ${since} AND "boutiqueId" = ${boutiqueId}
        `,
      ),
      this.prisma.$queryRaw<Array<{ id: string; name: string; views: number; visitors: number }>>(
        Prisma.sql`
          SELECT p."id", p."name",
            COUNT(*)::int AS views,
            COUNT(DISTINCT t."visitorId")::int AS visitors
          FROM "TrafficEvent" t
          JOIN "Product" p ON p."id" = t."productId"
          WHERE t."createdAt" >= ${since} AND t."boutiqueId" = ${boutiqueId}
          GROUP BY 1, 2
          ORDER BY 3 DESC
          LIMIT 5
        `,
      ),
      this.prisma.$queryRaw<Array<{ convertedSessions: number }>>(
        Prisma.sql`
          SELECT COUNT(DISTINCT "sessionId")::int AS "convertedSessions"
          FROM "Order"
          WHERE "sessionId" IS NOT NULL AND "boutiqueId" = ${boutiqueId} AND "createdAt" >= ${since}
        `,
      ),
    ]);

    const t = totals[0] ?? { pageViews: 0, uniqueVisitors: 0, sessions: 0 };
    const c = converted[0] ?? { convertedSessions: 0 };

    return {
      windowDays,
      pageViews: t.pageViews,
      uniqueVisitors: t.uniqueVisitors,
      sessions: t.sessions,
      convertedSessions: c.convertedSessions,
      conversionRate: t.sessions
        ? Math.round((c.convertedSessions / t.sessions) * 1000) / 10
        : 0,
      topProducts,
    };
  }
}

type TrafficTotals = {
  pageViews: number;
  uniqueVisitors: number;
  sessions: number;
  avgDurationMs: number;
};
