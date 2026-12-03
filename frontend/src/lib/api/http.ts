/**
 * Couche API — client HTTP
 * --------------------------------------------------------------------------
 * Wrapper fetch unique utilisé par TOUS les modules `lib/api/` :
 *  - JSON automatique (requête + réponse)
 *  - `Authorization: Bearer <accessToken>` injecté depuis la session
 *  - `credentials: 'include'` → le cookie httpOnly du refresh part avec les
 *    requêtes (nécessaire au renouvellement de session)
 *  - sur 401 : refresh silencieux (cookie) puis nouvelle tentative UNE fois
 *  - erreurs normalisées en `ApiError` avec le message du backend
 */

import { API_BASE_URL, API_BASE_FALLBACKS } from "./config";
import { routes } from "@/lib/urls/routes";
import {
  clearSession,
  getAccessToken,
  setSession,
  getSessionUser,
} from "./session";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly payload?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Message humain extrait du corps d'erreur NestJS */
async function parseError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      message?: string | string[];
      error?: string;
    };
    const msg = Array.isArray(body.message)
      ? body.message[0]
      : body.message ?? body.error;
    if (typeof msg === "string" && msg.length > 0) return msg;
    return `Erreur ${res.status}`;
  } catch {
    return `Erreur ${res.status}`;
  }
}

/**
 * Session définitivement expirée (le refresh cookie est refusé) : on coupe la
 * session locale et on renvoie l'utilisateur vers la page de connexion, en
 * conservant la page demandée pour y revenir après reconnexion.
 *
 * Sans cette redirection, l'utilisateur reste bloqué sur une page /admin qui
 * affiche « Impossible de charger les données » sans lui proposer de se
 * reconnecter.
 */
function redirectToLogin(): void {
  if (typeof window === "undefined") return;

  const path = window.location.pathname;
  // Pas de redirection depuis les pages d'authentification (boucle) ni
  // depuis les appels qui testent eux-mêmes l'échec de session.
  if (
    path.startsWith("/connexion") ||
    path.startsWith("/inscription") ||
    path.startsWith("/mot-de-passe-oublie")
  ) {
    return;
  }

  clearSession();
  const next = `${path}${window.location.search}`;
  window.location.assign(routes.auth.login(next));
}

/**
 * Renouvellement de session : single-flight (une seule requête de refresh
 * à la fois, les autres 401 attendent le même résultat).
 */
let refreshing: Promise<string | null> | null = null;

function refreshAccessToken(): Promise<string | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetchApi(
          "/auth/refresh",
          { method: "POST" },
          new Headers({ "Content-Type": "application/json" }),
        );
        if (!res.ok) {
          clearSession();
          return null;
        }
        const data = (await res.json()) as {
          accessToken: string;
          user: import("./types").ApiUser;
        };
        const currentUser = getSessionUser();
        if (currentUser) {
          data.user.boutiqueId = currentUser.boutiqueId;
          data.user.boutiqueSlug = currentUser.boutiqueSlug;
          (data.user as any).boutiqueName = (currentUser as any).boutiqueName;
        }
        setSession({ accessToken: data.accessToken, user: data.user });
        return data.accessToken;
      } catch {
        clearSession();
        return null;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

/**
 * Base d'API qui a répondu la dernière fois.
 *
 * Le site peut être ouvert de plusieurs façons (`localhost`, adresse réseau,
 * tunnel…) : le premier hôte essayé n'est pas forcément le bon. On essaie
 * alors les autres, et on mémorise celui qui fonctionne — les appels suivants
 * n'essaient plus qu'une seule base.
 */
let workingBase: string | null = null;

/**
 * Appelle l'API, en essayant les bases candidates jusqu'à ce qu'une réponde.
 * Une réponse HTTP (même en erreur) prouve que l'hôte est le bon : seule une
 * exception réseau — hôte injoignable ou blocage CORS — fait passer à la
 * base suivante.
 *
 * Cas particulier du relais same-origin (`/api/v1`) : si le serveur Next ne
 * le relaie pas, il répond 404 avec une page HTML. Ce n'est pas une réponse
 * de l'API, c'est l'absence de relais → on passe à la base suivante. Un 404
 * *JSON*, lui, vient bien de l'API et est rendu tel quel.
 */
async function fetchApi(
  path: string,
  options: RequestInit,
  headers: Headers,
): Promise<Response> {
  const bases = workingBase
    ? [workingBase, ...[API_BASE_URL, ...API_BASE_FALLBACKS].filter((b) => b !== workingBase)]
    : [API_BASE_URL, ...API_BASE_FALLBACKS];

  let lastError: unknown = null;

  for (const base of bases) {
    try {
      const res = await fetch(`${base}${path}`, {
        ...options,
        headers,
        credentials: "include",
      });
      // Relais absent : la réponse est la page 404 du serveur Next, pas l'API.
      if (base.startsWith("/") && res.status === 404) {
        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json")) {
          lastError = new Error(`Relais ${base} absent`);
          continue;
        }
      }
      workingBase = base;
      return res;
    } catch (err) {
      lastError = err;
    }
  }

  // Backend injoignable (arrêt, réseau coupé, mauvais hôte) : on normalise en
  // ApiError pour que l'UI affiche un message clair au lieu d'un TypeError
  // brut. Les hôtes sont cités : c'est ce qui permet de distinguer « backend
  // arrêté » de « le navigateur appelle la mauvaise machine ».
  const tried = bases
    .map((b) => (b.startsWith("/") ? `${b} (relais de cette page)` : b.replace(/\/api\/v1\/?$/, "")))
    .join(", ");
  const page =
    typeof window !== "undefined" ? window.location.origin : "côté serveur";
  throw new ApiError(
    0,
    `Serveur injoignable : aucune API ne répond depuis ${page}. Hôtes essayés : ${tried}.`,
  );
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetchApi(path, options, headers);

  // Access token expiré → refresh via cookie puis nouvelle tentative
  if (res.status === 401 && retry) {
    const newToken = await refreshAccessToken();
    if (newToken) return apiFetch<T>(path, options, false);
    // Refresh refusé : la session est morte → reconnexion propre.
    redirectToLogin();
    throw new ApiError(401, "Session expirée, reconnectez-vous.");
  }

  if (!res.ok) {
    throw new ApiError(res.status, await parseError(res));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
