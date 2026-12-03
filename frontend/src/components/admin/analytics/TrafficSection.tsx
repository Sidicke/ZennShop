"use client";

import { useId } from "react";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { ChartZoom } from "@/components/dashboard/ui/ChartZoom";
import { Icon } from "@/components/dashboard/icons";
import { cn } from "@/lib/utils";
import type { ApiTrafficSummary } from "@/lib/api";

/**
 * Trafic mesuré — ce que la vitrine a réellement vu.
 * ---------------------------------------------------------------------------
 * Les indicateurs déduits des commandes confondaient le visiteur et
 * l'acheteur. Ici les deux sont distincts :
 *
 *   - le VISITEUR a consulté la vitrine ;
 *   - l'ACHETEUR a commandé ;
 *   - la CONVERSION est le rapport entre les sessions qui ont converti et
 *     toutes les sessions.
 *
 * Aucune librairie de graphique : du SVG, comme le reste du module. Les
 * barres sont fines, dégradées (foncé en haut) et posées sur un fond teinté —
 * et le graphique s'ouvre en plein écran quand la carte est trop petite.
 */

const DEVICE_LABEL: Record<string, string> = {
  mobile: "Mobile",
  tablet: "Tablette",
  desktop: "Ordinateur",
  unknown: "Inconnu",
  inconnu: "Inconnu",
};

const W = 720;
const H = 220;
const PAD = 12;

/**
 * Dimensions du graphique. En plein écran, le cadre s'élargit (1440 × 700)
 * au lieu d'être étiré : les barres restent fines et le graphique occupe
 * vraiment la place disponible au lieu de flotter dans des bandes vides.
 */
function frame(expanded: boolean) {
  return expanded
    ? { w: 1440, h: 700, pad: 22 }
    : { w: W, h: H, pad: PAD };
}

function formatDuration(ms: number): string {
  if (!ms) return "—";
  if (ms < 60_000) return `${Math.round(ms / 1000)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes} min ${String(seconds).padStart(2, "0")}`;
}

/** Regroupe la série en points lisibles (au plus 45 colonnes). */
function compact(
  series: ApiTrafficSummary["series"],
): Array<{ date: string; views: number; visitors: number; sessions: number }> {
  if (series.length <= 45) return series;
  const size = Math.ceil(series.length / 45);
  const out: Array<{
    date: string;
    views: number;
    visitors: number;
    sessions: number;
  }> = [];
  for (let i = 0; i < series.length; i += size) {
    const bucket = series.slice(i, i + size);
    out.push({
      date: bucket[0].date,
      views: bucket.reduce((s, p) => s + p.views, 0),
      visitors: bucket.reduce((s, p) => s + p.visitors, 0),
      sessions: bucket.reduce((s, p) => s + p.sessions, 0),
    });
  }
  return out;
}

export function TrafficSection({
  traffic,
  loading,
  error,
  retryIn,
}: {
  traffic: ApiTrafficSummary | null;
  loading: boolean;
  error: string | null;
  /** Compte à rebours de la prochaine tentative automatique (service en veille). */
  retryIn?: number | null;
}) {
  const uid = useId().replace(/:/g, "");
  const gradVisitors = `visitors-${uid}`;
  const gradViews = `views-${uid}`;
  const gradBg = `bg-${uid}`;

  if (error) {
    return (
      <DashboardCard className="p-6">
        <CardHeader title="Trafic mesuré" subtitle="Ce que la vitrine a réellement vu" />
        <p className="mt-4 text-sm text-red-600">{error}</p>
        {retryIn !== null && retryIn !== undefined && (
          <p className="mt-1 font-mono text-[11px] text-ink-400">
            Nouvelle tentative automatique dans {retryIn} s
          </p>
        )}
      </DashboardCard>
    );
  }

  if (loading && !traffic) {
    return (
      <DashboardCard className="p-6">
        <CardHeader title="Trafic mesuré" subtitle="Ce que la vitrine a réellement vu" />
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-ink-50" />
          ))}
        </div>
      </DashboardCard>
    );
  }

  if (!traffic) return null;

  const series = compact(traffic.series);
  const maxViews = Math.max(...series.map((p) => p.views), 1);
  const maxVisitors = Math.max(...series.map((p) => p.visitors), 1);

  const chart = (expanded: boolean) => {
    const { w, h, pad } = frame(expanded);
    const groupWidth = (w - pad * 2) / Math.max(series.length, 1);
    const barWidth = Math.max(2.5, Math.min(expanded ? 9 : 6, groupWidth / 3));

    return (
      <div className="mt-3">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          style={{ aspectRatio: `${w} / ${h}` }}
          className="w-full"
          role="img"
          aria-label="Visiteurs et pages vues par jour"
        >
          <defs>
            {/* Visiteurs : or soutenu en haut, or clair en bas */}
            <linearGradient id={gradVisitors} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7d6a42" />
              <stop offset="100%" stopColor="#d9cdb4" />
            </linearGradient>
            {/* Pages vues : bleu ardoise en haut, gris clair en bas */}
            <linearGradient id={gradViews} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4d5f79" />
              <stop offset="100%" stopColor="#ccd5e1" />
            </linearGradient>
            {/* Fond teinté du graphique */}
            <linearGradient id={gradBg} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f7f2e8" />
              <stop offset="100%" stopColor="#f3f6fa" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width={w} height={h} rx="12" fill={`url(#${gradBg})`} />

          {[0.25, 0.5, 0.75].map((g) => (
            <line
              key={g}
              x1={pad}
              x2={w - pad}
              y1={h - pad - g * (h - pad * 2)}
              y2={h - pad - g * (h - pad * 2)}
              stroke="#dfe5ee"
              strokeWidth={1}
              strokeDasharray="3 5"
            />
          ))}

          {series.map((point, i) => {
            const groupX = pad + i * groupWidth;
            const center = groupX + groupWidth / 2;
            const viewsH = (point.views / maxViews) * (h - pad * 2);
            const visitorsH = (point.visitors / maxVisitors) * (h - pad * 2);
            return (
              <g key={point.date}>
                <title>
                  {`${point.date} — ${point.visitors} visiteur(s), ${point.views} page(s) vue(s), ${point.sessions} session(s)`}
                </title>
                <rect
                  x={center - barWidth - 1}
                  y={h - pad - viewsH}
                  width={barWidth}
                  height={viewsH}
                  rx="1.5"
                  fill={`url(#${gradViews})`}
                />
                <rect
                  x={center + 1}
                  y={h - pad - visitorsH}
                  width={barWidth}
                  height={visitorsH}
                  rx="1.5"
                  fill={`url(#${gradVisitors})`}
                />
              </g>
            );
          })}
        </svg>

        <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-ink-400">
          <span>{series[0]?.date.slice(5) ?? ""}</span>
          <span>{series[Math.floor(series.length / 2)]?.date.slice(5) ?? ""}</span>
          <span>{series[series.length - 1]?.date.slice(5) ?? ""}</span>
        </div>

        <div className="mt-1 flex items-center gap-4 font-mono text-[10px] text-ink-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-gradient-to-b from-gold-strong to-gold-soft" />
            visiteurs
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-gradient-to-b from-ink-600 to-ink-200" />
            pages vues
          </span>
        </div>
      </div>
    );
  };

  const tiles = [
    {
      label: "Visiteurs uniques",
      value: traffic.uniqueVisitors.toLocaleString("fr-FR"),
      hint: "personnes ont consulté la vitrine",
      tone: "text-ink-950",
    },
    {
      label: "Pages vues",
      value: traffic.pageViews.toLocaleString("fr-FR"),
      hint: `${traffic.avgPagesPerSession} page(s) par session`,
      tone: "text-ink-950",
    },
    {
      label: "Sessions",
      value: traffic.sessions.toLocaleString("fr-FR"),
      hint: `temps moyen ${formatDuration(traffic.avgDurationMs)}`,
      tone: "text-ink-950",
    },
    {
      label: "Acheteurs uniques",
      value: traffic.buyers.toLocaleString("fr-FR"),
      hint: `${traffic.orders} commande(s) sur la période`,
      tone: "text-ink-950",
    },
    {
      label: "Conversion",
      value: `${traffic.conversionRate} %`,
      hint: `${traffic.convertedSessions} session(s) sur ${traffic.sessions}`,
      tone:
        traffic.conversionRate >= 5
          ? "text-emerald-600"
          : traffic.conversionRate >= 1
            ? "text-amber-600"
            : "text-terracotta",
    },
  ];

  return (
    <DashboardCard className="p-6">
      <CardHeader
        title="Trafic mesuré"
        subtitle="Ce que la vitrine a réellement vu : les visiteurs qui regardent et les acheteurs qui commandent sont comptés séparément."
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-ink-50 px-2.5 py-1 font-mono text-[10px] text-ink-500">
              {traffic.windowDays} derniers jours
            </span>
            <ChartZoom
              title="Trafic mesuré — visiteurs et pages vues"
              subtitle="Chaque point est un jour de la période mesurée."
            >
              {chart}
            </ChartZoom>
          </div>
        }
      />

      {/* Chiffres clés — visiteurs et acheteurs jamais confondus */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded-xl border border-line bg-ivory-50/60 px-4 py-3"
          >
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
              {tile.label}
            </p>
            <p className={cn("mt-1 font-mono text-2xl font-bold", tile.tone)}>
              {tile.value}
            </p>
            <p className="mt-0.5 text-[10px] text-ink-400">{tile.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {/* Série quotidienne */}
        <div className="xl:col-span-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Visiteurs et pages vues par jour
          </p>
          {series.length === 0 ? (
            <p className="mt-3 text-xs text-ink-400">
              Aucune visite mesurée sur la période.
            </p>
          ) : (
            chart(false)
          )}
        </div>

        {/* Répartition */}
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Appareils
          </p>
          <ul className="mt-3 space-y-2">
            {(
              traffic.devices.length
                ? traffic.devices
                : [{ device: "unknown", views: 0, visitors: 0 }]
            ).map((d) => (
              <li key={d.device} className="flex items-center justify-between text-xs">
                <span className="text-ink-700">
                  {DEVICE_LABEL[d.device] ?? d.device}
                </span>
                <span className="font-mono text-[11px] text-ink-500">
                  {d.visitors} visiteur(s) · {d.views} vue(s)
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-5 font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Origine des visites
          </p>
          <ul className="mt-3 space-y-2">
            {(
              traffic.referrers.length
                ? traffic.referrers
                : [{ referrer: "direct", views: 0, visitors: 0 }]
            ).map((r) => (
              <li key={r.referrer} className="flex items-center justify-between text-xs">
                <span className="truncate text-ink-700">{r.referrer}</span>
                <span className="font-mono text-[11px] text-ink-500">
                  {r.visitors}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Ce que le trafic a produit comme ventes */}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Pages les plus consultées
          </p>
          {traffic.topPaths.length === 0 ? (
            <p className="mt-3 text-xs text-ink-400">Aucune page mesurée.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {traffic.topPaths.slice(0, 6).map((p) => (
                <li
                  key={p.path}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <span className="truncate font-mono text-[11px] text-ink-700">
                    {p.path}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-ink-400">
                    {p.views} vue(s) · {p.visitors} visiteur(s)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-400">
            Boutiques les plus visitées
          </p>
          {traffic.topBoutiques.length === 0 ? (
            <p className="mt-3 text-xs text-ink-400">Aucune visite mesurée.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {traffic.topBoutiques.slice(0, 6).map((b) => (
                <li
                  key={b.id}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <span className="truncate text-ink-700">{b.name}</span>
                  <span className="shrink-0 font-mono text-[10px] text-ink-400">
                    {b.views} vue(s) · {b.visitors} visiteur(s)
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {traffic.pageViews === 0 && (
        <p className="mt-5 flex items-center gap-2 rounded-xl border border-line bg-ink-50/60 px-4 py-3 text-xs text-ink-500">
          <Icon name="chart" size={14} className="shrink-0" />
          Le trafic se mesure dès la première visite de la vitrine : le beacon
          enregistre chaque affichage de page, sans cookie publicitaire ni donnée
          personnelle.
        </p>
      )}
    </DashboardCard>
  );
}
