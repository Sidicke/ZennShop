/**
 * Couche API — Signalements de contenu.
 * ---------------------------------------------------------------------------
 * Un signalement est une **accusation** : il ouvre une file de travail pour
 * l'équipe de modération, il ne décide de rien.
 *
 * La route est publique : un visiteur sans compte peut signaler un produit
 * frauduleux — c'est le cas d'usage principal. Elle est donc strictement
 * bornée côté serveur (5 par heure et par IP).
 */

import { apiFetch } from "./http";

/** Types de cible signalables — alignés sur l'énumération du serveur. */
export type ApiModerationTargetType = "PRODUCT" | "BOUTIQUE" | "USER" | "ORDER" | "REVIEW";

/** Signalement tel que renvoyé par l'API. */
export interface ApiModerationReport {
  id: string;
  targetType: string;
  targetId: string;
  targetLabel: string | null;
  reason: string;
  severity: string;
  status: string;
  createdAt: string;
}

/** Motifs proposés — un motif libre reste possible côté serveur. */
export const REPORT_REASONS = [
  "Produit frauduleux ou trompeur",
  "Prix ou information incorrecte",
  "Photos qui ne correspondent pas",
  "Contenu inapproprié",
  "Vendeur suspect",
  "Autre",
] as const;

export const moderationApi = {
  /** Signale une cible (produit, boutique, utilisateur, commande). */
  report(input: {
    targetType: ApiModerationTargetType;
    targetId: string;
    targetLabel?: string;
    reason: string;
    details?: string;
    severity?: "low" | "medium" | "high";
  }) {
    return apiFetch<ApiModerationReport>("/moderation/reports", {
      method: "POST",
      body: JSON.stringify({
        targetType: input.targetType,
        targetId: input.targetId,
        targetLabel: input.targetLabel?.trim() || undefined,
        reason: input.reason.trim(),
        details: input.details?.trim() || undefined,
        severity: input.severity ?? "medium",
      }),
    });
  },
};
