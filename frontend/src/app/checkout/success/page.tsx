"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ordersApi } from "@/lib/api";
import { GuestReceiptRequestForm } from "@/components/receipts/GuestReceiptRequestForm";

type CheckoutState =
  | "verifying"
  | "confirmed"
  | "pending"
  | "failed"
  | "missing"
  | "error";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const orderId = searchParams.get("paydunya_order") ?? searchParams.get("orderId") ?? undefined;
  const boutiqueId = searchParams.get("boutique");

  const [status, setStatus] = useState<CheckoutState>(token ? "verifying" : "missing");
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | undefined>(orderId);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    token
      ? null
      : "Aucune référence de transaction PayDunya n'a été reçue. Impossible de confirmer le paiement sans jeton vérifié.",
  );
  const [isSimulating, setIsSimulating] = useState(false);

  const verify = useCallback(() => {
    if (!token) {
      setStatus("missing");
      setErrorMessage(
        "Aucune référence de transaction PayDunya n'a été reçue. Impossible de confirmer le paiement sans jeton vérifié.",
      );
      return () => {};
    }

    let cancelled = false;
    setStatus("verifying");
    setErrorMessage(null);

    void ordersApi
      .confirmPayDunyaTransaction(token, orderId)
      .then((res) => {
        if (cancelled) return;
        if (res.orderId) setConfirmedOrderId(res.orderId);
        if (
          res.success ||
          res.paydunyaStatus === "completed" ||
          res.settlementStatus === "settled" ||
          res.settlementStatus === "order_paid_success" ||
          res.settlementStatus === "order_already_paid"
        ) {
          setStatus("confirmed");
        } else if (res.paydunyaStatus === "cancelled" || res.paydunyaStatus === "failed") {
          setStatus("failed");
          setErrorMessage("Le paiement a été refusé ou annulé par le prestataire.");
        } else {
          setStatus("pending");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "La vérification automatique du paiement n'a pas pu aboutir pour le moment.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [token, orderId]);

  useEffect(() => verify(), [verify]);

  const handleManualSandboxConfirm = async () => {
    setIsSimulating(true);
    setErrorMessage(null);
    try {
      const res = await ordersApi.simulateSandboxPayment({
        orderId: confirmedOrderId ?? orderId,
        token: token ?? undefined,
      });
      if (res.orderId) setConfirmedOrderId(res.orderId);
      setStatus("confirmed");
    } catch (e) {
      setErrorMessage(
        e instanceof Error
          ? e.message
          : "Échec de validation de la simulation sandbox.",
      );
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-lg rounded-3xl border border-midnight-950/10 bg-white p-6 sm:p-8 text-center shadow-xl">
        {status === "verifying" && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gold-wash">
              <span className="h-7 w-7 animate-spin rounded-full border-3 border-gold-400/35 border-t-gold-700" />
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-gold-700">
              Vérification PayDunya en cours
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-midnight-950">
              Validation de votre paiement…
            </h1>
            <p className="mt-2 text-sm text-midnight-950/65">
              Nous contrôlons la confirmation réelle auprès de PayDunya avant de valider votre commande.
            </p>
          </>
        )}

        {status === "confirmed" && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700">
              <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-emerald-700">
              Paiement confirmé
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-midnight-950">
              Merci pour votre commande !
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-midnight-950/70">
              Votre règlement est validé. La boutique prépare votre colis et votre code secret de remise à 6 chiffres est disponible dans votre suivi de commande.
            </p>
            {confirmedOrderId && (
              <p className="mt-3 inline-block rounded-full border border-midnight-950/10 bg-ivory-50 px-3.5 py-1 font-mono text-xs text-midnight-950/80">
                Commande : {confirmedOrderId}
              </p>
            )}
            <GuestReceiptRequestForm />
          </>
        )}

        {status === "pending" && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/15 text-amber-700">
              <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-700">
              En attente de confirmation
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-midnight-950">
              Paiement en attente de validation
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-midnight-950/70">
              La transaction n&apos;est pas encore confirmée par le prestataire. Vous pouvez actualiser la vérification dans quelques secondes.
            </p>
            <button
              type="button"
              onClick={() => void verify()}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl border border-midnight-950/15 px-5 text-xs font-bold text-midnight-950 hover:border-gold-400 cursor-pointer"
            >
              Actualiser la vérification
            </button>
            <div className="mt-4 rounded-2xl border border-amber-300/40 bg-amber-50/60 p-4 text-left text-xs text-amber-950 space-y-2">
              <p className="font-semibold">Environnement Test Sandbox PayDunya :</p>
              <p>
                Si vous testez en mode Sandbox local, vous pouvez déclencher la simulation contrôlée ci-dessous.
              </p>
              <button
                type="button"
                onClick={handleManualSandboxConfirm}
                disabled={isSimulating}
                className="w-full mt-2 flex items-center justify-center gap-2 rounded-xl bg-gold-400 hover:bg-gold-300 px-4 py-3 text-sm font-bold text-midnight-950 transition cursor-pointer disabled:opacity-50"
              >
                {isSimulating ? "Validation en cours…" : "Valider le paiement Sandbox"}
              </button>
            </div>
          </>
        )}

        {status === "failed" && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-500/15 text-red-700">
              <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-red-700">
              Paiement non validé
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-midnight-950">
              Transaction refusée ou annulée
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-midnight-950/70">
              {errorMessage}
            </p>
          </>
        )}

        {(status === "missing" || status === "error") && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-500/15 text-red-700">
              <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M5.07 19h13.86c1.54 0 2.5-1.67 1.73-3L13.73 4c-.77-1.33-2.69-1.33-3.46 0L3.34 16c-.77 1.33.19 3 1.73 3z" />
              </svg>
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-red-700">
              {status === "missing" ? "Référence manquante" : "Erreur temporaire"}
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold text-midnight-950">
              {status === "missing" ? "Référence de paiement introuvable" : "Vérification différée"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-midnight-950/70">
              {errorMessage}
            </p>
            {status === "error" && token && (
              <button
                type="button"
                onClick={() => void verify()}
                className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl border border-midnight-950/15 px-5 text-xs font-bold text-midnight-950 hover:border-gold-400 cursor-pointer"
              >
                Réessayer la vérification
              </button>
            )}
          </>
        )}

        <div className="mt-7 flex flex-col gap-2.5">
          <Link
            href="/espace-client/commandes"
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-midnight-950 px-6 py-3 text-sm font-semibold text-gold-300 transition-colors hover:bg-midnight-800"
          >
            Consulter mes commandes
          </Link>
          <Link
            href="/livraisons"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-gold-soft bg-gold-wash px-6 py-2.5 text-xs font-semibold text-midnight-950 transition-colors hover:bg-gold-400/20"
          >
            Suivre ma livraison
          </Link>
          <Link
            href={boutiqueId ? `/boutique/${boutiqueId}` : "/marketplace"}
            className="mt-1 text-xs font-medium text-midnight-950/60 transition-colors hover:text-midnight-950"
          >
            ← Retourner à la marketplace
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-paper px-4">
          <p className="text-sm text-midnight-950/60">Chargement de la confirmation…</p>
        </main>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}
