"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Cookie,
  FileText,
  Info,
  Scale,
  ShieldCheck,
} from "lucide-react";
import Container from "@/components/ui/Container";
import {
  LEGAL_CATEGORIES,
  LEGAL_DOCUMENTS_MAP,
  type LegalDocument,
} from "@/lib/legal/documents";

function renderParagraphWithPlaceholders(text: string) {
  const parts = text.split(/(\[[^\]]{2,110}\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith("[") && part.endsWith("]")) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-block rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900"
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function sectionAnchor(index: number) {
  return `section-${index + 1}`;
}

export function LegalDocumentView({ doc }: { doc: LegalDocument }) {
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const category = LEGAL_CATEGORIES[doc.category];
  const related = doc.relatedSlugs
    .map((slug) => LEGAL_DOCUMENTS_MAP[slug])
    .filter((d): d is LegalDocument => Boolean(d));

  return (
    <main id="main-content" className="min-h-screen bg-paper pb-20">
      {/* Hero bleu nuit ZennShop */}
      <section className="relative overflow-hidden border-b border-gold-400/25 bg-midnight-950 pt-24 pb-12 text-white sm:pt-28 sm:pb-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold-400/60 to-transparent"
        />
        <Container size="wide" className="relative">
          <nav
            aria-label="Fil d'Ariane"
            className="mb-6 flex flex-wrap items-center gap-2 text-xs text-ivory-50/60"
          >
            <Link href="/" className="transition-colors hover:text-gold-300">
              Accueil
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/legal" className="transition-colors hover:text-gold-300">
              Centre juridique
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-gold-300 font-medium">{doc.shortTitle}</span>
          </nav>

          <div className="max-w-4xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/35 bg-gold-400/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-300">
                <Scale className="h-3 w-3" aria-hidden="true" />
                {category.eyebrow}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-200">
                Préproduction · Validation juridique requise
              </span>
            </div>

            <h1 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.65rem]">
              {doc.title}
            </h1>

            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ivory-50/75 sm:text-base">
              {doc.summary}
            </p>

            {/* Métadonnées de version & traçabilité */}
            <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-5 text-xs text-ivory-50/65">
              <div>
                <dt className="inline text-ivory-50/45">Version : </dt>
                <dd className="inline font-mono font-semibold text-gold-300">{doc.version}</dd>
              </div>
              <div>
                <dt className="inline text-ivory-50/45">Mise à jour : </dt>
                <dd className="inline font-medium text-ivory-50/90">{doc.updatedAt}</dd>
              </div>
              <div>
                <dt className="inline text-ivory-50/45">Public : </dt>
                <dd className="inline font-medium text-ivory-50/90">{doc.audience}</dd>
              </div>
              <div>
                <dt className="inline text-ivory-50/45">Nature : </dt>
                <dd className="inline font-medium text-ivory-50/90">
                  {doc.sourceType === "REFERENCE_DOCX"
                    ? "Document issu du dossier juridique ZennShop"
                    : "Notice préparatoire de préproduction"}
                </dd>
              </div>
            </dl>
          </div>
        </Container>
      </section>

      <Container size="wide" className="mt-8 sm:mt-12">
        {/* Bandeau statut préproduction transparent */}
        <div
          role="note"
          className="mb-8 flex items-start gap-3.5 rounded-2xl border border-amber-300/80 bg-amber-50/90 p-4 text-xs leading-relaxed text-amber-950 sm:p-5 sm:text-sm"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-950">{doc.statusLabel}</p>
            <p className="text-xs leading-relaxed text-amber-900/90">
              Les mentions signalées entre crochets (<span className="font-mono font-semibold">[À COMPLÉTER]</span>) correspondent aux informations juridiques, commerciales ou fiscales en attente de confirmation définitive par les fondateurs avant l&apos;ouverture commerciale publique. Aucune donnée d&apos;entreprise ou autorisation financière n&apos;a été présumée.
            </p>
          </div>
        </div>

        {/* Sommaire mobile déroulant */}
        {doc.sections.length > 0 && (
          <div className="mb-6 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTocOpen((v) => !v)}
              aria-expanded={mobileTocOpen}
              className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-line bg-white px-4 py-3.5 text-left text-xs font-semibold text-midnight-950 shadow-2xs"
            >
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-gold-700" aria-hidden="true" />
                Sommaire ({doc.sections.length} sections)
              </span>
              <ChevronDown
                className={`h-4 w-4 text-ink-500 transition-transform ${mobileTocOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {mobileTocOpen && (
              <nav
                aria-label="Sommaire du document"
                className="mt-2 rounded-2xl border border-line bg-white p-4 shadow-2xs"
              >
                <ol className="space-y-2 text-xs">
                  {doc.sections.map((section, idx) => (
                    <li key={idx}>
                      <a
                        href={`#${sectionAnchor(idx)}`}
                        onClick={() => setMobileTocOpen(false)}
                        className="block rounded-lg px-2 py-1.5 text-ink-700 transition-colors hover:bg-gold-wash/60 hover:text-midnight-950"
                      >
                        {section.heading}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Sommaire sticky desktop */}
          <aside className="hidden lg:col-span-4 lg:block xl:col-span-3">
            <div className="sticky top-24 space-y-5">
              <div className="rounded-2xl border border-line bg-white p-5 shadow-2xs">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-700">
                  Sommaire
                </p>
                <nav aria-label="Sommaire des articles" className="mt-3">
                  <ol className="max-h-[55vh] space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {doc.sections.map((section, idx) => (
                      <li key={idx}>
                        <a
                          href={`#${sectionAnchor(idx)}`}
                          className="block rounded-lg px-2.5 py-1.5 leading-snug text-ink-600 transition-colors hover:bg-gold-wash/70 hover:text-midnight-950"
                        >
                          {section.heading}
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              </div>

              <Link
                href="/legal"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-mid hover:bg-gold-wash/40"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Tous les documents juridiques
              </Link>
            </div>
          </aside>

          {/* Corps du document */}
          <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
            <article className="rounded-3xl border border-line bg-white p-6 shadow-2xs sm:p-8 lg:p-10">
              {doc.preamble.length > 0 && (
                <div className="mb-8 rounded-2xl border border-gold-soft/70 bg-ivory-50 p-4 text-sm leading-relaxed text-ink-800 sm:p-5">
                  {doc.preamble.map((p, idx) => (
                    <p key={idx} className={idx > 0 ? "mt-2.5" : undefined}>
                      {renderParagraphWithPlaceholders(p)}
                    </p>
                  ))}
                </div>
              )}

              <div className="space-y-8">
                {doc.sections.map((section, idx) => (
                  <section
                    key={idx}
                    id={sectionAnchor(idx)}
                    className="scroll-mt-28 border-b border-line/70 pb-7 last:border-b-0 last:pb-0"
                  >
                    <h2 className="font-display text-lg font-bold tracking-tight text-midnight-950 sm:text-xl">
                      {section.heading}
                    </h2>
                    <div className="mt-3 space-y-3 text-sm leading-7 text-ink-700 sm:text-[15px]">
                      {section.paragraphs.map((paragraph, pIdx) => (
                        <p key={pIdx}>{renderParagraphWithPlaceholders(paragraph)}</p>
                      ))}
                    </div>
                  </section>
                ))}
              </div>

              {doc.annexLines.length > 0 && (
                <div className="mt-8 rounded-2xl border border-midnight-950/12 bg-paper p-5">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-700">
                    Annexes &amp; mentions de signature du document source
                  </p>
                  <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-700 sm:text-sm">
                    {doc.annexLines.map((line, i) => (
                      <p key={i}>{renderParagraphWithPlaceholders(line)}</p>
                    ))}
                  </div>
                </div>
              )}

              {/* Action interactive dédiée pour la page Cookies */}
              {doc.slug === "cookies" && (
                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gold-soft bg-gold-wash/60 p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-midnight-950 text-gold-300">
                      <Cookie className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-display text-base font-bold text-midnight-950">
                        Modifier vos préférences cookies
                      </p>
                      <p className="mt-0.5 text-xs text-ink-600">
                        Vous pouvez ajuster ou retirer votre consentement à tout moment.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        window.dispatchEvent(new Event("open-cookie-settings"));
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-midnight-950 px-5 py-2.5 text-xs font-semibold text-gold-300 transition-colors hover:bg-midnight-800"
                  >
                    Gérer mes préférences cookies
                  </button>
                </div>
              )}
            </article>

            {/* Encadré explicite des informations restant à compléter */}
            {doc.pendingItems.length > 0 && (
              <section className="rounded-3xl border border-gold-soft bg-white p-6 shadow-2xs sm:p-7">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                    <Info className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-bold text-midnight-950 sm:text-lg">
                      Informations restant à compléter avant mise en production
                    </h2>
                    <p className="mt-1 text-xs text-ink-500">
                      Source : <span className="font-mono">{doc.sourceReference}</span>
                    </p>
                  </div>
                </div>
                <ul className="mt-4 list-disc space-y-2 pl-5 text-xs leading-relaxed text-ink-700 sm:text-sm">
                  {doc.pendingItems.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* Documents connexes */}
            {related.length > 0 && (
              <section className="rounded-3xl border border-line bg-white p-6 shadow-2xs sm:p-7">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-gold-700" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-midnight-950">
                      Documents complémentaires
                    </h2>
                  </div>
                  <Link
                    href="/legal"
                    className="text-xs font-semibold text-gold-700 hover:text-midnight-950 hover:underline"
                  >
                    Voir tout →
                  </Link>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {related.map((item) => (
                    <Link
                      key={item.slug}
                      href={`/legal/${item.slug}`}
                      className="group flex flex-col justify-between rounded-2xl border border-line bg-paper/60 p-4 transition-all hover:border-gold-mid hover:bg-gold-wash/40"
                    >
                      <div>
                        <p className="font-semibold text-xs text-midnight-950 group-hover:text-gold-strong sm:text-sm">
                          {item.shortTitle}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-500">
                          {item.summary}
                        </p>
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-gold-700">
                        Lire <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </Container>
    </main>
  );
}
