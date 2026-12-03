/**
 * Supervision de la plateforme — côté client.
 * ---------------------------------------------------------------------------
 * Deux responsibilities :
 *
 *   1. **Remonter** les erreurs du navigateur à l'API. Une erreur qui n'est
 *      vue que par la console du visiteur est une erreur qui n'existe pas
 *      pour l'équipe : elle n'apparaît ni dans les journaux du serveur, ni
 *      dans les rapports de crash, ni dans le suivi des traitements.
 *   2. **Consulter** l'état de la plateforme (écran « Santé ») : erreurs en
 *      cours, workers vivants, files d'attente, base de données.
 *
 * Règle : le signalement ne doit JAMAIS perturber la page. Il part en
 * arrière-plan, sans promesse, et son échec est silencieux.
 */
import { API_BASE_URL } from "./config";
import { apiFetch } from "./http";

export interface MonitoringWorker {
  worker: string;
  lastBeatAt: string;
  ageSeconds: number;
  stale: boolean;
  detail?: unknown;
}

export interface MonitoringErrorItem {
  id: string;
  kind: string;
  source: string;
  message: string;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface MonitoringSummary {
  generatedAt: string;
  uptimeSeconds: number;
  database: { up: boolean; latencyMs: number };
  errors: {
    last24h: number;
    last7d: number;
    unresolved: number;
    lastSeen: {
      message: string;
      source: string;
      kind: string;
      lastSeenAt: string;
      occurrences: number;
    } | null;
    top: Array<{ fingerprint: string; occurrences: number }>;
  };
  workers: MonitoringWorker[];
  backlogs: {
    emailsPending: number;
    emailsFailed: number;
    emailsDead: number;
    ordersUnpaid: number;
    ordersInProgress: number;
    withdrawalsPending: number;
    kycToReview: number;
    disputesOpen: number;
  };
}

export const monitoringApi = {
  /** État de la plateforme : erreurs, workers, files d'attente, base. */
  summary() {
    return apiFetch<MonitoringSummary>("/admin/monitoring/summary");
  },

  /** Erreurs signalées, les plus récentes d'abord. */
  errors(params: { kind?: string; resolved?: string; hours?: number; page?: number; limit?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.kind) qs.set("kind", params.kind);
    if (params.resolved) qs.set("resolved", params.resolved);
    if (params.hours) qs.set("hours", String(params.hours));
    if (params.page) qs.set("page", String(params.page));
    if (params.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString();
    return apiFetch<{
      items: MonitoringErrorItem[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/admin/monitoring/errors${suffix ? `?${suffix}` : ""}`);
  },

  /** Marque une erreur comme traitée. */
  resolve(id: string) {
    return apiFetch<{ id: string; resolvedAt: string; resolvedBy: string }>(
      `/admin/monitoring/errors/${encodeURIComponent(id)}/resolve`,
      { method: "POST" },
    );
  },
};

/* ——————————————————————— Signalement d'erreur navigateur ——————————————————————— */

interface ClientErrorPayload {
  source: string;
  message: string;
  stack?: string;
  context?: Record<string, string | number | boolean>;
}

/** Signatures déjà envoyées pendant cette session (évite les rafales). */
const sentFingerprints = new Set<string>();
/** Garde-fou : le signalement d'une erreur ne doit jamais être signalé. */
let reporting = false;

function fingerprintOf(payload: ClientErrorPayload): string {
  return `${payload.source}|${payload.message.slice(0, 160)}`;
}

/**
 * Envoie une erreur à l'API. Silencieux en cas d'échec : une erreur réseau
 * pendant que l'API est down ne doit pas produire une seconde erreur.
 */
export function reportClientError(payload: ClientErrorPayload): void {
  if (reporting) return;
  const fingerprint = fingerprintOf(payload);
  if (sentFingerprints.has(fingerprint)) return;
  sentFingerprints.add(fingerprint);
  if (sentFingerprints.size > 50) {
    // On garde les 50 plus récentes : la mémoire ne grossit pas indéfiniment.
    const first = sentFingerprints.values().next().value;
    if (first) sentFingerprints.delete(first);
  }

  const body = JSON.stringify({
    kind: "client",
    source: payload.source.slice(0, 300),
    message: payload.message.slice(0, 1000),
    stack: payload.stack?.slice(0, 4000),
    context: payload.context ?? {},
  });

  reporting = true;
  try {
    const url = `${API_BASE_URL}/monitoring/errors`;
    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      // sendBeacon survit à la fermeture de l'onglet : c'est le plus fiable.
      navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch(url, {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      keepalive: true,
    }).catch(() => {
      /* le signalement d'une erreur ne doit rien perturber */
    });
  } catch {
    /* idem */
  } finally {
    reporting = false;
  }
}

/**
 * Installe les écoutes d'erreurs du navigateur. À appeler une seule fois,
 * au montage d'un composant racine.
 */
export function installErrorReporter(): () => void {
  if (typeof window === "undefined") return () => {};

  const onError = (event: ErrorEvent) => {
    reportClientError({
      source: window.location.pathname || "/",
      message: event.message || "Erreur JavaScript",
      stack: event.error instanceof Error ? event.error.stack : undefined,
      context: {
        route: window.location.pathname,
        referrer: document.referrer ? new URL(document.referrer).hostname : "direct",
        userAgent: navigator.userAgent.slice(0, 200),
      },
    });
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const message =
      reason instanceof Error ? reason.message : typeof reason === "string" ? reason : "Promesse rejetée";
    reportClientError({
      source: window.location.pathname || "/",
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
      context: {
        route: window.location.pathname,
        userAgent: navigator.userAgent.slice(0, 200),
      },
    });
  };

  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
