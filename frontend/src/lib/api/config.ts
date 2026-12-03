/**
 * Couche API — configuration
 * ---------------------------------------------------------------------
 * Point d'entrée unique de l'API. Les URLs sont configurables par variables
 * d'environnement Next.js (`NEXT_PUBLIC_*`, voir `.env.local`) avec repli
 * sur les valeurs de développement locales.
 *
 * Tous les modules de `lib/api/` passent par ces constantes : il n'y a
 * JAMAIS d'URL en dur dans les composants.
 *
 * **Trouver la bonne API, quelle que soit la façon dont le site est ouvert.**
 * Le site peut être ouvert de plusieurs façons : `http://localhost:3001`,
 * `http://192.168.x.x:3001`, ou via un tunnel qui expose un port local
 * différent. Selon les cas, `localhost` désigne le serveur… ou l'appareil du
 * visiteur, et l'API n'est plus joignable (« serveur injoignable »).
 *
 * La parade **en développement** : le **relais same-origin**. Le navigateur
 * appelle `/api/v1` sur l'origine de la page, et le serveur Next relaie la
 * requête vers le backend. L'hôte du backend n'a donc plus à être deviné par
 * le client. En cas d'échec, d'autres bases candidates sont essayées et
 * **celle qui répond est mémorisée** : l'écran fonctionne donc depuis
 * n'importe quelle adresse, sans configuration.
 *
 * **En production**, le relais n'existe pas : le site (`zennshop.com`) et
 * l'API (`api.zennshop.com`) sont deux hôtes distincts derrière le reverse
 * proxy, et le navigateur appelle l'API directement — le CORS de l'API
 * autorise l'origine du site. Le trafic API ne transite pas par le serveur
 * Next : un incident du frontend n'interdit pas de vendre.
 */

const DEFAULT_API_URL = "http://localhost:3000/api/v1";
const DEFAULT_WS_URL = "http://localhost:3000";
const DEFAULT_API_PORT = "3000";
const DEFAULT_API_PATH = "/api/v1";

/** Hôtes « Loopback » : l'API y est servie par la machine du visiteur. */
function isLoopback(host: string): boolean {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]"
  );
}

/** Une URL configurée qui vise « localhost » n'est valable que pour un visiteur local. */
function pointsToLoopback(url: string): boolean {
  return /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[?::1\]?)([:/?#]|$)/i.test(url);
}

/** Chemin de base de l'API (`/api/v1`), déduit de l'URL configurée si possible. */
function apiPath(configuredApi: string | undefined): string {
  if (!configuredApi) return DEFAULT_API_PATH;
  try {
    const path = new URL(configuredApi).pathname.replace(/\/+$/, "");
    return path || DEFAULT_API_PATH;
  } catch {
    return DEFAULT_API_PATH;
  }
}

/** Origine seule (sans chemin), déduite d'une URL configurée. */
function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url.replace(/\/+$/, "");
  }
}

/**
 * Bases d'API candidates, la plus probable en premier.
 *
 * ⚠️ Ne pas lire d'autre variable d'environnement ici : Next.js ne remplace
 * que les variables *définies* au moment de la compilation. Référencer une
 * variable absente laisserait `process.env.X` dans le bundle, où `process`
 * n'existe pas → ReferenceError au chargement, page blanche.
 */
function resolveApiBases(): { primary: string; fallbacks: string[] } {
  const configuredApi = process.env.NEXT_PUBLIC_API_URL?.trim();
  const loc = typeof window !== "undefined" ? window.location : null;
  const isProd = process.env.NODE_ENV === "production";

  // ── Production : l'API est un hôte distinct, configuré ──────────────────
  // En production, le site et l'API vivent sur deux hôtes (zennshop.com et
  // api.zennshop.com) derrière le reverse proxy. Le navigateur appelle donc
  // l'API directement, et le CORS de l'API autorise l'origine du site.
  //
  // Le relais same-origin est une commodité de développement : en
  // production il n'existe pas (et ne doit pas exister : tout le trafic
  // API ne doit pas transiter par le serveur Next).
  if (isProd) {
    const primary = configuredApi
      ? configuredApi.replace(/\/+$/, "")
      : DEFAULT_API_URL;
    return { primary, fallbacks: [] };
  }

  // ── Rendu serveur (SSR) ──────────────────────────────────────────────────
  // Aucune origine disponible : il faut une URL absolue.
  if (!loc) {
    const primary = configuredApi
      ? configuredApi.replace(/\/+$/, "")
      : "http://127.0.0.1:3000/api/v1";
    const fallbacks = [DEFAULT_API_URL].filter((b) => b !== primary);
    return { primary, fallbacks: [...new Set(fallbacks)] };
  }

  const pageHost = loc.hostname;
  const candidates: string[] = [];

  // 1. Le relais same-origin : le serveur Next relaie `/api/v1` vers l'API.
  //    C'est le seul candidat qui fonctionne quelle que soit la façon dont le
  //    site a été ouvert (localhost, adresse réseau, tunnel, autre poste) :
  //    le navigateur n'a plus à deviner l'hôte du backend.
  candidates.push(DEFAULT_API_PATH);

  // 2. L'hôte de la page : c'est le serveur quand le site est ouvert par son
  //    adresse réseau.
  if (pageHost && !isLoopback(pageHost)) {
    candidates.push(
      `${loc.protocol}//${pageHost}:${DEFAULT_API_PORT}${apiPath(configuredApi)}`,
    );
  }

  // 3. L'URL configurée (déploiement réel, ou configuration locale).
  if (configuredApi) candidates.push(configuredApi.replace(/\/+$/, ""));

  // 4. Le repli local.
  candidates.push(DEFAULT_API_URL);

  const unique = [...new Set(candidates)];
  return { primary: unique[0], fallbacks: unique.slice(1) };
}

const resolved = resolveApiBases();

/**
 * Base REST principale (préfixe /api/v1 inclus).
 *
 * Côté navigateur : chemin relatif (`/api/v1`) — c'est le relais same-origin,
 * qui aboutit toujours au bon backend. Côté serveur (SSR) : URL absolue.
 */
export const API_BASE_URL = resolved.primary;

/**
 * Bases REST alternatives, essayées si la principale ne répond pas
 * (mauvais hôte deviné, port non exposé, tunnel…). La première qui répond
 * est mémorisée.
 */
export const API_BASE_FALLBACKS: string[] = resolved.fallbacks;

/** Base WebSocket Socket.IO (namespace /messaging est ajouté par le client) */
export const WS_BASE_URL = (() => {
  const configuredWs = process.env.NEXT_PUBLIC_WS_URL?.trim();
  if (configuredWs) return configuredWs.replace(/\/+$/, "");
  const loc = typeof window !== "undefined" ? window.location : null;
  const pageHost = loc?.hostname ?? "";
  if (loc && pageHost && !isLoopback(pageHost)) {
    return `${loc.protocol}//${pageHost}:${DEFAULT_API_PORT}`;
  }
  return DEFAULT_WS_URL;
})();
