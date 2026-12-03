"use client";

import { useEffect } from "react";

/**
 * Erreur **au niveau du layout racine** — le remount complet de l'application
 * est impossible : Next demande ici de rendre son propre `<html>`/`<body>`.
 *
 * Conséquence : on ne peut pas compter sur la charte graphique ni sur le
 * layout. On rend donc une page HTML autonome, minimale mais propre, et on
 * remonte l'erreur : même dans cet écran de secours, l'incident doit être
 * visible par l'équipe.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Import dynamique : ce module peut être chargé alors que l'application
    // est en train de tomber — on ne veut pas ajouter une dépendance de plus.
    void import("@/lib/api/monitoring")
      .then(({ reportClientError }) =>
        reportClientError({
          source: "/",
          message: error.message || "Erreur globale",
          stack: error.stack,
          context: { kind: "global-error", digest: error.digest ?? "—" },
        }),
      )
      .catch(() => {
        /* le signalement d'une erreur ne doit rien perturber */
      });
  }, [error]);

  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f7f3ea",
          color: "#070f1a",
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
        }}
      >
        <div style={{ maxWidth: "32rem", padding: "2.5rem 1.5rem", textAlign: "center" }}>
          <p
            style={{
              margin: 0,
              fontSize: "0.7rem",
              fontWeight: 700,
              letterSpacing: "0.25em",
              textTransform: "uppercase",
              color: "#b45309",
            }}
          >
            Erreur 500
          </p>
          <h1 style={{ margin: "1rem 0 0", fontSize: "2rem", lineHeight: 1.2 }}>
            L&apos;application n&apos;a pas pu démarrer
          </h1>
          <p style={{ margin: "1rem 0 0", fontSize: "0.95rem", lineHeight: 1.6, opacity: 0.7 }}>
            Une erreur fatale a interrompu le chargement. Vos données sont intactes.
            Réessayez dans un instant.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: "1.75rem",
              padding: "0.8rem 1.5rem",
              borderRadius: "0.75rem",
              border: "none",
              background: "#070f1a",
              color: "#f5d67b",
              fontWeight: 700,
              fontSize: "0.9rem",
              cursor: "pointer",
            }}
          >
            Réessayer
          </button>
        </div>
      </body>
    </html>
  );
}
