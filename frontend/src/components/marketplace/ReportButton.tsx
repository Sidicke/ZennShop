"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api/http";
import { moderationApi, REPORT_REASONS } from "@/lib/api/moderation";
import { cn } from "@/lib/utils";
import { IconAlert, IconCheck, IconX } from "@/components/client/icons";

/**
 * Bouton « Signaler » — sur la fiche produit (et sur la fiche boutique).
 * ---------------------------------------------------------------------------
 * Le signalement est **public** : un visiteur sans compte peut le faire, c'est
 * le cas d'usage principal (un produit frauduleux est vu par quelqu'un qui
 * n'a pas de session). La route est donc bornée côté serveur (5 par heure et
 * par IP).
 *
 * Le panneau est volontairement sobre : un motif obligatoire, un détail
 * facultatif. Pas de formulaire lourd, pas de création de compte imposée.
 */
export default function ReportButton({
  targetType = "PRODUCT",
  targetId,
  targetLabel,
  className,
}: {
  targetType?: "PRODUCT" | "BOUTIQUE" | "USER" | "ORDER" | "REVIEW";
  targetId: string;
  targetLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) {
      setError("Choisissez un motif : un signalement sans motif n'est pas exploitable.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await moderationApi.report({
        targetType,
        targetId,
        targetLabel,
        reason,
        details: details || undefined,
        severity: "medium",
      });
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError(
          "Vous avez déjà signalé plusieurs fois depuis cette connexion. Réessayez plus tard.",
        );
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Le signalement n'a pas pu être envoyé. Réessayez.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
          <IconCheck className="h-3.5 w-3.5" />
        </span>
        <div>
          <p className="text-xs font-bold text-midnight-950">Signalement envoyé</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-midnight-950/55">
            Notre équipe l&apos;examine. Un signalement ne décide de rien : il
            ouvre une file de travail.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-midnight-950/45 transition-colors hover:text-red-600"
        >
          <IconAlert className="h-3.5 w-3.5" />
          Signaler ce contenu
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-midnight-950/12 bg-white p-5"
          aria-label="Signaler ce contenu"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-sm font-bold text-midnight-950">
                Signaler ce contenu
              </p>
              <p className="mt-0.5 text-xs text-midnight-950/50">
                Notre équipe examine chaque signalement.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer le panneau de signalement"
              className="cursor-pointer rounded-lg p-1 text-ink-400 transition-colors hover:bg-midnight-950/5 hover:text-midnight-950"
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>

          {/* Motifs */}
          <div className="mt-4 space-y-2">
            {REPORT_REASONS.map((r) => (
              <label
                key={r}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1 text-xs text-midnight-950/75 transition-colors hover:text-midnight-950"
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="h-3.5 w-3.5 cursor-pointer accent-midnight-950"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>

          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Ce que vous avez constaté (facultatif)"
            aria-label="Détail du signalement"
            className="mt-3 w-full resize-y rounded-xl border border-midnight-950/12 bg-paper px-3.5 py-2.5 text-xs text-midnight-950 placeholder:text-ink-400 focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500"
          />

          {error && (
            <p className="mt-3 rounded-xl border border-red-500/25 bg-red-500/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={cn(
              "mt-3 inline-flex items-center justify-center rounded-xl bg-midnight-950 px-4 py-2 text-xs font-bold text-gold-300 transition-colors",
              submitting
                ? "cursor-not-allowed opacity-60"
                : "hover:bg-midnight-800",
            )}
          >
            {submitting ? "Envoi…" : "Envoyer le signalement"}
          </button>
        </form>
      )}
    </div>
  );
}
