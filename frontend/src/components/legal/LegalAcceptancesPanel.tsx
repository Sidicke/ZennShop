"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, ExternalLink, FileText, ShieldCheck } from "lucide-react";
import { legalApi, type LegalAcceptanceRecord } from "@/lib/api/legal";

const CONTEXT_LABELS: Record<string, string> = {
  REGISTRATION: "Inscription compte",
  CHECKOUT: "Validation commande",
  KYC: "Vérification d'identité (KYC)",
  SELLER_ONBOARDING: "Ouverture de boutique",
  MANUAL: "Validation manuelle",
};

/**
 * Panneau permettant à un client ou vendeur connecté de consulter l'historique
 * horodaté et versionné de ses conditions acceptées, et de relire chaque texte.
 */
export function LegalAcceptancesPanel({
  title = "Conditions et documents acceptés",
  subtitle = "Consultez à tout moment les versions des conditions que vous avez acceptées ainsi que leur date d'enregistrement.",
}: {
  title?: string;
  subtitle?: string;
}) {
  const [items, setItems] = useState<LegalAcceptanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    legalApi
      .myAcceptances()
      .then((res) => {
        if (active) setItems(res.acceptances ?? []);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible de charger l'historique de vos acceptations juridiques.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="rounded-3xl border border-midnight-950/10 bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-midnight-950/8 pb-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-midnight-950 text-gold-300">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-midnight-950">{title}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{subtitle}</p>
          </div>
        </div>
        <Link
          href="/legal"
          className="inline-flex items-center gap-1.5 rounded-xl border border-gold-soft bg-gold-wash/60 px-3.5 py-2 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-mid hover:bg-gold-wash"
        >
          <FileText className="h-3.5 w-3.5 text-gold-700" aria-hidden="true" />
          Centre juridique complet
        </Link>
      </div>

      {loading ? (
        <div className="mt-5 space-y-3">
          <div className="h-14 animate-pulse rounded-xl bg-paper" />
          <div className="h-14 animate-pulse rounded-xl bg-paper" />
        </div>
      ) : error ? (
        <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </p>
      ) : items.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line bg-paper/60 p-5 text-center">
          <p className="text-sm font-semibold text-midnight-950">
            Aucune acceptation horodatée enregistrée sur ce compte pour le moment.
          </p>
          <p className="mt-1 text-xs text-ink-500">
            Les acceptations réalisées lors de votre inscription, de vos commandes ou de votre vérification d&apos;identité apparaissent ici avec leur version et leur date.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link href="/legal/cgu" className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-midnight-950 hover:border-gold-mid">
              Consulter les CGU
            </Link>
            <Link href="/legal/cgv" className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-midnight-950 hover:border-gold-mid">
              Consulter les CGV
            </Link>
            <Link href="/legal/confidentialite" className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-midnight-950 hover:border-gold-mid">
              Confidentialité
            </Link>
          </div>
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-midnight-950/8">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={item.route}
                    className="font-semibold text-sm text-midnight-950 transition-colors hover:text-gold-strong hover:underline"
                  >
                    {item.documentTitle}
                  </Link>
                  <span
                    className={
                      item.isLatestVersion
                        ? "inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800"
                        : "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800"
                    }
                  >
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    {item.isLatestVersion ? "Version en vigueur" : "Version antérieure"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
                  <span className="font-mono text-[11px] text-ink-700">
                    Version : {item.acceptedVersion}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-gold-600" aria-hidden="true" />
                    Accepté le{" "}
                    {new Date(item.acceptedAt).toLocaleString("fr-FR", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="rounded-md bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-700">
                    {CONTEXT_LABELS[item.context] ?? item.context}
                    {item.orderReference ? ` · ${item.orderReference}` : ""}
                  </span>
                </div>
              </div>

              <Link
                href={item.route}
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-mid hover:bg-gold-wash/50 sm:self-center"
              >
                Consulter
                <ExternalLink className="h-3.5 w-3.5 text-gold-700" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
