/**
 * Couche API — Avis clients.
 * ---------------------------------------------------------------------------
 * Un avis n'est pas une simple note : le serveur l'exige **d'un client ayant
 * acheté le produit**. Le navigateur n'a donc rien à décider — il envoie une
 * note et un commentaire, le serveur refuse si l'achat n'existe pas.
 *
 * Un avis par client et par produit : un second envoi **met à jour** le
 * premier (c'est le serveur qui décide, via un upsert).
 */

import { apiFetch } from "./http";

/** Avis tel que renvoyé par l'API après dépôt. */
export interface ApiCreatedReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  /** L'avis porte bien sur un achat vérifié (toujours vrai côté serveur). */
  verifiedPurchase: boolean;
}

export const reviewsApi = {
  /**
   * Dépose l'avis du client connecté sur un produit.
   * La route n'est pas publique : sans session, le serveur renvoie 401.
   */
  create(productId: string, input: { rating: number; comment?: string }) {
    return apiFetch<ApiCreatedReview>(
      `/products/public/${encodeURIComponent(productId)}/reviews`,
      {
        method: "POST",
        body: JSON.stringify({
          rating: input.rating,
          comment: input.comment?.trim() || undefined,
        }),
      },
    );
  },
};
