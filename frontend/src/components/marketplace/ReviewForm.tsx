"use client";

import { useState } from "react";
import Link from "next/link";
import { ApiError } from "@/lib/api/http";
import { reviewsApi } from "@/lib/api/reviews";
import { useSession } from "@/lib/useSession";
import { routes } from "@/lib/urls/routes";
import { cn } from "@/lib/utils";
import { IconCheck, IconStar } from "@/components/client/icons";

/**
 * Formulaire d'avis client — sur la fiche produit.
 * ---------------------------------------------------------------------------
 * Règle métier (côté serveur, on ne la redit pas : on l'explique) : un avis
 * n'existe que s'il porte sur un **achat vérifié**. Le navigateur affiche
 * donc un formulaire au client connecté, et le serveur reste seul juge — s'il
 * refuse (403), on l'explique sans accuser le client.
 */
export default function ReviewForm({
  productId,
  productName,
  onSubmitted,
}: {
  productId: string;
  productName: string;
  /** Rappelé après un dépôt réussi : la fiche recharge ses avis. */
  onSubmitted?: () => void;
}) {
  const session = useSession();
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!session) {
    return (
      <div className="rounded-2xl border border-dashed border-midnight-950/15 bg-white/60 p-6 text-center">
        <p className="text-sm font-semibold text-midnight-950">
          Vous avez acheté ce produit ?
        </p>
        <p className="mt-1 text-xs text-midnight-950/55">
          Connectez-vous pour partager votre expérience avec les autres acheteurs.
        </p>
        <Link
          href={routes.auth.login(`/produit/${productName}`)}
          className="mt-4 inline-flex rounded-xl bg-midnight-950 px-5 py-2.5 text-xs font-bold text-gold-300 transition-colors hover:bg-midnight-800"
        >
          Se connecter
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
          <IconCheck className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-bold text-midnight-950">Merci pour votre avis !</p>
          <p className="mt-0.5 text-xs leading-relaxed text-midnight-950/55">
            Il est publié et compte dans la note du produit. Vous pouvez le
            modifier à tout moment : votre avis sera mis à jour.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      setError("Choisissez une note de 1 à 5 étoiles.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await reviewsApi.create(productId, { rating, comment });
      setDone(true);
      onSubmitted?.();
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError(
          "Cet avis n'est possible que sur un produit que vous avez acheté. Si vous l'avez bien acheté, contactez le support : la commande est peut-être encore en attente de paiement.",
        );
      } else if (err instanceof ApiError && err.status === 401) {
        setError("Votre session a expiré. Reconnectez-vous pour publier votre avis.");
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Impossible d'envoyer votre avis pour le moment. Réessayez.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const stars = [1, 2, 3, 4, 5];

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-midnight-950/10 bg-white p-5"
      aria-label="Déposer un avis sur ce produit"
    >
      <p className="font-display text-sm font-bold text-midnight-950">
        Donnez votre avis
      </p>
      <p className="mt-0.5 text-xs text-midnight-950/50">
        Seuls les acheteurs vérifiés peuvent.publish un avis.
      </p>

      {/* Notation */}
      <div
        className="mt-4 flex items-center gap-1"
        role="radiogroup"
        aria-label="Note du produit, de 1 à 5 étoiles"
        onMouseLeave={() => setHovered(0)}
      >
        {stars.map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={rating === star}
            aria-label={`${star} étoile${star > 1 ? "s" : ""}`}
            onClick={() => setRating(star)}
            onMouseEnter={() => setHovered(star)}
            className="cursor-pointer p-0.5 transition-transform hover:scale-110"
          >
            <IconStar
              className={cn(
                "h-7 w-7",
                (hovered || rating) >= star
                  ? "text-amber-400"
                  : "text-gray-300",
              )}
            />
          </button>
        ))}
        {rating > 0 && (
          <span className="ml-2 font-mono text-xs font-bold text-midnight-950/60">
            {rating}/5
          </span>
        )}
      </div>

      {/* Commentaire */}
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={1000}
        rows={4}
        placeholder="Ce que vous avez aimé, ce qui pourrait être amélioré…"
        aria-label="Votre commentaire"
        className="mt-4 w-full resize-y rounded-xl border border-midnight-950/12 bg-paper px-3.5 py-3 text-sm text-midnight-950 placeholder:text-ink-400 focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500"
      />

      {error && (
        <p className="mt-3 rounded-xl border border-red-500/25 bg-red-500/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-red-700">
          {error}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-[11px] text-midnight-950/40">
          {comment.length}/1000 caractères
        </p>
        <button
          type="submit"
          disabled={submitting}
          className={cn(
            "inline-flex items-center justify-center rounded-xl bg-midnight-950 px-5 py-2.5 text-xs font-bold text-gold-300 transition-colors",
            submitting
              ? "cursor-not-allowed opacity-60"
              : "hover:bg-midnight-800",
          )}
        >
          {submitting ? "Envoi…" : "Publier mon avis"}
        </button>
      </div>
    </form>
  );
}
