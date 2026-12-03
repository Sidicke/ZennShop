"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api/http";

/**
 * Hook générique de chargement de données — pattern fetch → état.
 *
 * - L'effet applique les résultats en `.then()` (règle react-hooks/set-state-in-effect).
 * - `refresh` recharge avec indicateur de chargement (événement utilisateur).
 * - `setData` permet aux hooks métier de mettre à jour l'état localement
 *   (changement de statut, ajout de produit…) sans re-fetch.
 *
 * **Reprise automatique.** Le backend Nest recompile après chaque
 * modification de code : pendant ~1 min 30 l'API refuse les connexions.
 * Sans reprise automatique, tous les écrans admin resteraient cassés même
 * une fois le service revenu, et l'utilisateur devrait deviner qu'il faut
 * recharger. Ici, la coupure est détectée (erreur réseau, pas une erreur
 * métier) et l'écran réessaie tout seul, à intervalle croissant, jusqu'à ce
 * que le service réponde. `retryIn` affiche le compte à rebours de la
 * prochaine tentative.
 *
 * ⚠️ IMPORTANT : `fetcher` doit être mémorisé avec `useCallback` (identité stable),
 * sinon l'effet se relance à chaque rendu → boucle de rechargement infinie.
 * Passer `errorMessage` en littéral de chaîne pour la même raison.
 */

/**
 * Délais entre deux tentatives automatiques, en secondes.
 *
 * Le redémarrage du backend Nest prend entre 40 s et 1 min 30 selon que le
 * cache de compilation est chaud ou froid. La chaîne couvre ~5 minutes :
 * assez pour le laisser finir, sans jamais marteler l'API.
 */
const AUTO_RETRY_DELAYS = [5, 10, 20, 30, 45, 60, 60, 60];

/** L'API est-elle momentanément injoignable (connexion refusée) ? */
function isServiceDown(err: unknown): boolean {
  return err instanceof ApiError && err.status === 0;
}

/**
 * Message affiché. Une panne réseau garde le message de l'écran (qui explique
 * le redémarrage) ; une erreur HTTP montre le message réel de l'API, plus
 * utile qu'une phrase générique.
 */
function describeError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status > 0 && err.message) return err.message;
  return fallback;
}

export function useAsyncResource<T>(
  fetcher: () => Promise<T>,
  errorMessage = "Impossible de charger les données."
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** L'API ne répond pas : le service redémarre, on va réessayer. */
  const [down, setDown] = useState(false);
  /** Numéro de la tentative automatique en cours (1 = première reprise). */
  const [attempt, setAttempt] = useState(0);
  /** Instant de la prochaine tentative automatique. */
  const [retryAt, setRetryAt] = useState<number | null>(null);

  /** Charge une fois et applique le résultat ; `false` si l'appel échoue. */
  const load = useCallback(async (): Promise<boolean> => {
    try {
      const result = await fetcher();
      setData(result);
      setError(null);
      setDown(false);
      setAttempt(0);
      return true;
    } catch (err) {
      setError(describeError(err, errorMessage));
      const serviceDown = isServiceDown(err);
      setDown(serviceDown);
      // Seule une panne réseau mérite d'être réessayée : une erreur métier
      // (400, 403, 500…) ne se réessaie pas indéfiniment.
      if (serviceDown) setAttempt((n) => n + 1);
      // Une panne réseau est ATTENDUE (le backend redémarre) : on ne la journalise
      // pas en `console.error`, sinon l'overlay de développement de Next.js
      // s'ouvre par-dessus la page et masque le message + le compte à rebours
      // de la reprise automatique.
      if (serviceDown) console.warn("Service indisponible, reprise automatique :", err);
      else console.error("Async error:", err);
      return false;
    }
  }, [fetcher, errorMessage]);

  useEffect(() => {
    let active = true;
    fetcher().then(
      (result) => {
        if (!active) return;
        setData(result);
        setError(null);
        setDown(false);
        setAttempt(0);
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(describeError(err, errorMessage));
        const serviceDown = isServiceDown(err);
        setDown(serviceDown);
        if (serviceDown) setAttempt((n) => n + 1);
        setLoading(false);
        if (serviceDown) console.warn("Service indisponible, reprise automatique :", err);
        else console.error("Async error:", err);
      }
    );
    return () => {
      active = false;
    };
  }, [fetcher, errorMessage]);

  const refresh = useCallback(async () => {
    setLoading(true);
    await load();
    setLoading(false);
  }, [load]);

  /**
   * Chaîne de reprise automatique : 5 s, puis 12 s, puis 25 s. Assez pour
   * couvrir le redémarrage (~1 min 30) du backend, sans marteler l'API.
   */
  useEffect(() => {
    if (!down) return;
    const delay = AUTO_RETRY_DELAYS[attempt - 1];
    if (delay === undefined) {
      setRetryAt(null);
      return;
    }
    setRetryAt(Date.now() + delay * 1000);
    const t = window.setTimeout(() => {
      void load();
    }, delay * 1000);
    return () => window.clearTimeout(t);
  }, [down, attempt, load]);

  // Horloge d'affichage du compte à rebours
  const [, setTick] = useState(0);
  useEffect(() => {
    if (retryAt === null) return;
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [retryAt]);

  const retryIn =
    retryAt === null ? null : Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));

  return { data, loading, error, refresh, setData, down, retryIn };
}
