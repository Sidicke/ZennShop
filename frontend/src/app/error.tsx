"use client";

import { useEffect } from "react";
import Link from "next/link";
import Container from "@/components/ui/Container";
import { IconAlert, IconArrowLeft, IconHome } from "@/components/client/icons";
import { reportClientError } from "@/lib/api/monitoring";

/**
 * Page d'erreur du segment racine — « une exception a été levée pendant le
 * rendu ».
 *
 * Ce n'est pas une page d'erreur technique de Next : l'utilisateur voit un
 * écran à sa charte graphique, avec deux issues (réessayer, revenir à
 * l'accueil), et l'erreur est **remontée à l'écran « Santé »** de
 * l'administration — sans quoi l'équipe ne verrait l'incident que dans la
 * console du visiteur.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError({
      source: typeof window !== "undefined" ? window.location.pathname : "/",
      message: error.message || "Erreur de rendu",
      stack: error.stack,
      context: {
        kind: "render",
        digest: error.digest ?? "—",
      },
    });
  }, [error]);

  return (
    <main id="main-content" className="min-h-screen bg-paper">
      <Container size="narrow" className="flex min-h-screen flex-col items-center justify-center py-16">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10 text-red-600">
          <IconAlert className="h-7 w-7" />
        </span>
        <p className="mt-5 font-mono text-[11px] font-bold uppercase tracking-[0.3em] text-red-600">
          Erreur 500
        </p>
        <h1 className="mt-3 text-center font-display text-4xl font-bold leading-tight text-midnight-950 sm:text-5xl">
          Quelque chose s&apos;est mal passé
        </h1>
        <p className="mt-4 max-w-md text-center text-sm leading-relaxed text-midnight-950/60">
          Le chargement de cette page a échoué. Vous n&apos;avez rien perdu : vos
          données et votre panier restent intacts. Réessayez, ou revenez à
          l&apos;accueil.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-midnight-950 px-5 py-3 text-sm font-bold text-gold-300 transition-colors hover:bg-midnight-800"
          >
            <IconAlert className="h-4 w-4" />
            Réessayer
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-midnight-950/15 bg-white px-5 py-3 text-sm font-bold text-midnight-950 transition-colors hover:border-gold-500"
          >
            <IconHome className="h-4 w-4" />
            Retour à l&apos;accueil
          </Link>
        </div>

        <Link
          href="/contact"
          className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-midnight-950/50 transition-colors hover:text-midnight-950"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          Le problème persiste ? Signalez-le
        </Link>
      </Container>
    </main>
  );
}
