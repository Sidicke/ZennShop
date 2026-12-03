import Link from "next/link";
import Container from "@/components/ui/Container";
import { IconArrowLeft, IconHome, IconSearch } from "@/components/client/icons";

/**
 * Page 404 — « Page introuvable ».
 *
 * Elle remplace la page d'erreur brute de Next (un écran techniques sans
 * charte graphique) par un écran qui propose des issues : retour à l'accueil,
 * recherche, catalogue.
 *
 * Le rendu est **statique** (aucune donnée) : la page reste servie même si
 * l'API est indisponible.
 */
export default function NotFound() {
  return (
    <main id="main-content" className="min-h-screen bg-paper">
      <Container size="narrow" className="flex min-h-screen flex-col items-center justify-center py-16">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.3em] text-gold-600">
          Erreur 404
        </p>
        <h1 className="mt-4 text-center font-display text-4xl font-bold leading-tight text-midnight-950 sm:text-5xl">
          Cette page n&apos;existe pas
        </h1>
        <p className="mt-4 max-w-md text-center text-sm leading-relaxed text-midnight-950/60">
          Le lien est peut-être ancien, le produit a été retiré de la vente, ou
          l&apos;adresse a été mal saisie. Rien n&apos;est perdu : le catalogue
          reste accessible.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-midnight-950 px-5 py-3 text-sm font-bold text-gold-300 transition-colors hover:bg-midnight-800"
          >
            <IconHome className="h-4 w-4" />
            Retour à l&apos;accueil
          </Link>
          <Link
            href="/marketplace"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-midnight-950/15 bg-white px-5 py-3 text-sm font-bold text-midnight-950 transition-colors hover:border-gold-500"
          >
            <IconSearch className="h-4 w-4" />
            Voir le catalogue
          </Link>
        </div>

        <Link
          href="/recherche"
          className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-midnight-950/50 transition-colors hover:text-midnight-950"
        >
          <IconArrowLeft className="h-3.5 w-3.5" />
          Rechercher un produit
        </Link>
      </Container>
    </main>
  );
}
