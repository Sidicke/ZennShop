import { apiFetch } from "./http";

/**
 * Trafic mesuré — ce que la vitrine a réellement vu.
 * ---------------------------------------------------------------------------
 * Les indicateurs déduits des commandes confondaient le visiteur et
 * l'acheteur. Ici les deux notions sont séparées, et la conversion est
 * mesurée session par session.
 */

export type ApiTrafficTotals = {
  pageViews: number;
  uniqueVisitors: number;
  sessions: number;
  avgDurationMs: number;
};

export type ApiTrafficSummary = {
  windowDays: number;
  since: string;
  /** Affichages de page mesurés. */
  pageViews: number;
  /** Visiteurs uniques (identifiant local anonyme). */
  uniqueVisitors: number;
  /** Sessions de navigation (30 min d'inactivité = nouvelle session). */
  sessions: number;
  /** Temps moyen passé sur une page. */
  avgDurationMs: number;
  /** Pages vues par session. */
  avgPagesPerSession: number;
  /** Sessions qui ont abouti à une commande. */
  convertedSessions: number;
  /** Taux de conversion : sessions converties / sessions. */
  conversionRate: number;
  /** Acheteurs uniques (téléphone distinct) sur la période. */
  buyers: number;
  orders: number;
  previous: {
    pageViews: number;
    uniqueVisitors: number;
    sessions: number;
  };
  devices: Array<{ device: string; views: number; visitors: number }>;
  referrers: Array<{ referrer: string; views: number; visitors: number }>;
  series: Array<{
    date: string;
    views: number;
    visitors: number;
    sessions: number;
  }>;
  topPaths: Array<{ path: string; views: number; visitors: number }>;
  topProducts: Array<{
    id: string;
    name: string;
    boutiqueName: string;
    views: number;
    visitors: number;
  }>;
  topBoutiques: Array<{
    id: string;
    name: string;
    views: number;
    visitors: number;
    sessions: number;
  }>;
  topCategories: Array<{ slug: string; views: number; visitors: number }>;
};

export type ApiBoutiqueTraffic = {
  windowDays: number;
  pageViews: number;
  uniqueVisitors: number;
  sessions: number;
  convertedSessions: number;
  conversionRate: number;
  topProducts: Array<{ id: string; name: string; views: number; visitors: number }>;
};

export const trafficApi = {
  /** Trafic mesuré de la plateforme sur la fenêtre. */
  summary(days = 30) {
    return apiFetch<ApiTrafficSummary>(`/admin/traffic/summary?days=${days}`);
  },

  /** Trafic mesuré d'une boutique (ses pages vues, ses visiteurs). */
  boutique(boutiqueId: string, days = 30) {
    return apiFetch<ApiBoutiqueTraffic>(
      `/admin/traffic/boutique/${encodeURIComponent(boutiqueId)}?days=${days}`,
    );
  },
};
