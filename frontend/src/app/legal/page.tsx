import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, FileCheck2, Scale, ShieldCheck } from "lucide-react";
import Navbar from "@/components/sections/Navbar";
import Footer from "@/components/sections/Footer";
import Container from "@/components/ui/Container";
import {
  LEGAL_CATEGORIES,
  LEGAL_DOCUMENTS,
  type LegalCategory,
} from "@/lib/legal/documents";

export const metadata: Metadata = {
  title: "Centre juridique & Conformité | ZennShop",
  description:
    "Consultez les conditions contractuelles, politiques acheteurs et vendeurs, règles de protection 48h, confidentialité, KYC et justificatifs numériques ZennShop (version de préproduction).",
};

const CATEGORY_ORDER: LegalCategory[] = ["core", "buyers", "sellers", "compliance"];

export default function LegalCenterPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="min-h-screen bg-paper pb-20">
        {/* Hero bleu nuit */}
        <section className="relative overflow-hidden border-b border-gold-400/25 bg-midnight-950 pt-24 pb-14 text-white sm:pt-32 sm:pb-18">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold-400/60 to-transparent"
          />
          <Container size="wide" className="relative">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/35 bg-gold-400/10 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-300">
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                Centre juridique ZennShop
              </span>
              <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
                Conditions, politiques et transparence.
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-ivory-50/75 sm:text-base">
                Retrouvez l&apos;ensemble des documents publics encadrant les achats, la protection des transactions pendant 48 heures, l&apos;activité des vendeurs, la livraison, les remboursements, la vérification d&apos;identité (KYC) et les justificatifs numériques.
              </p>
              <div className="mt-6 flex flex-wrap gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3.5 py-1.5 font-medium text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Statut : Préproduction — textes soumis à validation finale
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-ivory-50/80">
                  <FileCheck2 className="h-3.5 w-3.5 text-gold-300" aria-hidden="true" />
                  {LEGAL_DOCUMENTS.length} documents publics versionnés
                </span>
              </div>
            </div>
          </Container>
        </section>

        <Container size="wide" className="mt-10 space-y-12">
          {/* Encadré transparence */}
          <div className="flex flex-col gap-4 rounded-3xl border border-gold-soft bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-midnight-950 text-gold-300">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="font-display text-base font-bold text-midnight-950">
                  Vous disposez déjà d&apos;un compte ZennShop ?
                </p>
                <p className="text-xs leading-relaxed text-ink-600 sm:text-sm">
                  Consultez la liste horodatée et la version exacte des conditions que vous avez acceptées depuis votre espace personnel.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/espace-client/compte"
                className="inline-flex items-center gap-1.5 rounded-xl bg-midnight-950 px-4 py-2.5 text-xs font-semibold text-gold-300 transition-colors hover:bg-midnight-800"
              >
                Espace client
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/espace-vendeur/parametres/profil"
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-paper px-4 py-2.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-mid"
              >
                Espace vendeur
              </Link>
            </div>
          </div>

          {/* Groupes de documents */}
          {CATEGORY_ORDER.map((categoryKey) => {
            const cat = LEGAL_CATEGORIES[categoryKey];
            const docs = LEGAL_DOCUMENTS.filter((d) => d.category === categoryKey);
            return (
              <section key={categoryKey} aria-labelledby={`cat-${categoryKey}`} className="space-y-5">
                <div className="border-b border-line pb-3">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-700">
                    {cat.eyebrow}
                  </p>
                  <h2
                    id={`cat-${categoryKey}`}
                    className="mt-1 font-display text-2xl font-bold text-midnight-950"
                  >
                    {cat.label}
                  </h2>
                  <p className="mt-1 text-sm text-ink-600">{cat.description}</p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {docs.map((doc) => (
                    <Link
                      key={doc.slug}
                      href={`/legal/${doc.slug}`}
                      className="group flex flex-col justify-between rounded-2xl border border-line bg-white p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-gold-mid hover:shadow-md"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full border border-gold-soft/80 bg-gold-wash/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-gold-strong">
                            {doc.audience}
                          </span>
                          <span className="font-mono text-[10px] text-ink-400">
                            {doc.sourceType === "REFERENCE_DOCX" ? "Texte de référence" : "Notice préprod"}
                          </span>
                        </div>
                        <h3 className="mt-3 font-display text-lg font-bold leading-snug text-midnight-950 transition-colors group-hover:text-gold-strong">
                          {doc.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-ink-600">
                          {doc.summary}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-line/70 pt-3.5 text-xs">
                        <span className="font-mono text-[10px] text-ink-400">
                          v.{doc.version}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-midnight-950 group-hover:text-gold-strong">
                          Consulter
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </Container>
      </main>
      <Footer />
    </>
  );
}
