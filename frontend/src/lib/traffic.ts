/**
 * Identifiants de trafic — la mesure du parcours sur la vitrine.
 * ---------------------------------------------------------------------------
 * Deux notions, volontairement distinctes :
 *
 *   - le VISITEUR : un identifiant local anonyme, conservé d'une visite à
 *     l'autre (localStorage). Il ne contient rien de personnel et ne quitte
 *     jamais le navigateur autrement que sous forme d'identifiant opaque.
 *   - la SESSION : une navigation continue. Trente minutes d'inactivité
 *     ouvrent une nouvelle session (sessionStorage + horodatage).
 *
 * C'est la session qui sert d'unité de conversion : une session qui aboutit
 * à une commande est une session qui convertit.
 */

const VISITOR_KEY = "zennshop:traffic:visitor";
const SESSION_KEY = "zennshop:traffic:session";
const DURATION_KEY = "zennshop:traffic:duration";
const LAST_KEY = "zennshop:traffic:last";
const CAMPAIGN_KEY = "zennshop:traffic:campaign";

/** Une session expire après 30 minutes sans activité. */
export const SESSION_TTL_MS = 30 * 60 * 1000;

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* navigation privée : on reste sans identifiant persistant */
  }
}

function readSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    /* indisponible : la session sera régénérée à chaque page */
  }
}

/** Identifiant du visiteur, stable d'une visite à l'autre. */
export function getVisitorId(): string {
  const existing = readLocal(VISITOR_KEY);
  if (existing) return existing;
  const created = randomId();
  writeLocal(VISITOR_KEY, created);
  return created;
}

/** Identifiant de la session de navigation courante. */
export function getSessionId(): string {
  const raw = readSession(SESSION_KEY);
  if (raw) {
    const [id, stamp] = raw.split(":");
    const lastSeen = Number(stamp);
    if (id && Number.isFinite(lastSeen) && Date.now() - lastSeen < SESSION_TTL_MS) {
      // On rafraîchit l'horodatage : la session continue.
      writeSession(SESSION_KEY, `${id}:${Date.now()}`);
      return id;
    }
  }
  const created = randomId();
  writeSession(SESSION_KEY, `${created}:${Date.now()}`);
  return created;
}

/**
 * Temps passé sur la page précédente (le beacon l'enregistre à chaque
 * navigation) — permet de mesurer le temps réellement passé sur la vitrine.
 */
export function takePreviousDuration(): number | null {
  try {
    const raw = window.sessionStorage.getItem(DURATION_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(DURATION_KEY);
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  } catch {
    return null;
  }
}

/** Mémorise le temps passé sur la page courante, pour la visite suivante. */
export function rememberDuration(durationMs: number): void {
  try {
    window.sessionStorage.setItem(DURATION_KEY, String(Math.round(durationMs)));
  } catch {
    /* sans importance : la mesure de durée est un bonus */
  }
}

/**
 * Campagne de la session : d'où vient la visite.
 *
 * Les paramètres `utm_*` figurent dans l'URL de la **première** page de la
 * navigation ; ils sont mémorisés pour toute la session, car la suite de la
 * navigation se fait sans eux. Trois valeurs seulement sont conservées —
 * source, medium, campagne — jamais l'URL complète ni les paramètres de
 * suivi publicitaire.
 */
export function getCampaign(): {
  source: string | null;
  medium: string | null;
  campaign: string | null;
} {
  const empty = { source: null, medium: null, campaign: null };
  if (typeof window === "undefined") return empty;

  try {
    const params = new URLSearchParams(window.location.search);
    const source = params.get("utm_source");
    const medium = params.get("utm_medium");
    const campaign = params.get("utm_campaign");

    if (source || medium || campaign) {
      const value = {
        source: source?.slice(0, 100) ?? null,
        medium: medium?.slice(0, 100) ?? null,
        campaign: campaign?.slice(0, 100) ?? null,
      };
      writeSession(CAMPAIGN_KEY, JSON.stringify(value));
      return value;
    }

    const raw = readSession(CAMPAIGN_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as typeof empty;
    return {
      source: typeof parsed.source === "string" ? parsed.source : null,
      medium: typeof parsed.medium === "string" ? parsed.medium : null,
      campaign: typeof parsed.campaign === "string" ? parsed.campaign : null,
    };
  } catch {
    return empty;
  }
}

/**
 * Évite de compter deux fois la même visite.
 *
 * En développement, React monte les effets deux fois (StrictMode) : sans ce
 * garde-fou, une seule page vue serait comptée deux fois. En production le
 * double montage n'existe pas, mais le garde-fou protège aussi des
 * remontées de page trop rapides.
 */
export function shouldRecordVisit(path: string): boolean {
  const now = Date.now();
  const raw = readSession(LAST_KEY);
  if (raw) {
    const separator = raw.lastIndexOf("@");
    const lastPath = raw.slice(0, separator);
    const lastAt = Number(raw.slice(separator + 1));
    if (lastPath === path && Number.isFinite(lastAt) && now - lastAt < 5000) {
      return false;
    }
  }
  writeSession(LAST_KEY, `${path}@${now}`);
  return true;
}
