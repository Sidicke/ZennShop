"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { API_BASE_URL } from "@/lib/api/config";
import { ZennShopLogo } from "@/components/brand/ZennShopLogo";

type Verification = {
  exists: boolean;
  documentType?: "PAYMENT" | "WITHDRAWAL" | "REFUND";
  receiptNumber: string;
  issuedAt: string;
  status: string;
};

const DOC_TYPE_LABEL: Record<string, string> = {
  PAYMENT: "Reçu de paiement de commande",
  WITHDRAWAL: "Justificatif de retrait vendeur",
  REFUND: "Justificatif de remboursement",
};

function resolveStatusDisplay(verification: Verification | null) {
  if (!verification) return { label: "", tone: "" };
  if (verification.status === "VALID") {
    return {
      label:
        verification.documentType === "REFUND"
          ? "Justificatif de remboursement exécuté vérifié"
          : verification.documentType === "WITHDRAWAL"
            ? "Justificatif de retrait exécuté vérifié"
            : "Reçu de paiement confirmé et authentique",
      tone: "border-emerald-200 bg-emerald-50 text-emerald-800",
    };
  }
  if (verification.status === "AWAITING_EXTERNAL_EXECUTION") {
    return {
      label: "Attestation interne authentique — exécution externe en attente de confirmation",
      tone: "border-amber-200 bg-amber-50 text-amber-900",
    };
  }
  if (verification.status === "REFUND_PENDING") {
    return {
      label: "Reçu authentique — demande de remboursement en cours",
      tone: "border-amber-200 bg-amber-50 text-amber-900",
    };
  }
  return {
    label: "Reçu authentique — remboursement enregistré (à vérifier)",
    tone: "border-blue-200 bg-blue-50 text-blue-800",
  };
}

export default function ReceiptVerificationPage() {
  const { token } = useParams<{ token: string }>();
  const [receipt, setReceipt] = useState<Verification | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/receipts/verify/${encodeURIComponent(token)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Ce justificatif est introuvable ou la vérification est indisponible.");
        }
        return response.json();
      })
      .then(setReceipt)
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      });
    return () => controller.abort();
  }, [token]);

  const statusInfo = resolveStatusDisplay(receipt);

  return (
    <main className="min-h-screen bg-paper">
      <header className="border-b border-gold-400/30 bg-midnight-950 px-5 py-6 text-white">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <Link href="/" aria-label="ZennShop">
            <ZennShopLogo variant="horizontal" tone="dark" className="h-8 w-auto" />
          </Link>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-300">
            Vérification officielle
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-xl px-5 py-12">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-gold-700">
          Authenticité documentaire
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-midnight-950">
          Vérifier un justificatif ZennShop
        </h1>

        <div
          className="mt-7 rounded-3xl border border-line bg-white p-6 shadow-2xs sm:p-8"
          aria-live="polite"
        >
          {error ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
              {error}
            </p>
          ) : !receipt ? (
            <p className="text-sm text-ink-500">Vérification en cours…</p>
          ) : (
            <div className="space-y-5">
              <div className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${statusInfo.tone}`}>
                {statusInfo.label}
              </div>

              <dl className="grid gap-3 rounded-2xl border border-line bg-ivory-50/70 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-gold-700">
                    Type de document
                  </dt>
                  <dd className="mt-1 font-semibold text-midnight-950">
                    {DOC_TYPE_LABEL[receipt.documentType ?? "PAYMENT"] ?? "Justificatif numérique"}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-gold-700">
                    Numéro unique
                  </dt>
                  <dd className="mt-1 font-mono font-bold text-midnight-950">
                    {receipt.receiptNumber}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-gold-700">
                    Date d&apos;émission (UTC)
                  </dt>
                  <dd className="mt-1 text-ink-700">
                    {new Date(receipt.issuedAt).toLocaleString("fr-FR", {
                      dateStyle: "long",
                      timeStyle: "short",
                      timeZone: "UTC",
                    })}{" "}
                    UTC
                  </dd>
                </div>
              </dl>

              <p className="text-xs leading-relaxed text-ink-500">
                Cette vérification confirme uniquement l&apos;existence et le statut du document dans le registre ZennShop, sans divulguer de données personnelles. Ce document est un justificatif numérique de plateforme et ne constitue pas une facture fiscale certifiée (e-MECeF).
              </p>

              <div className="border-t border-line pt-4">
                <Link
                  href="/legal/facturation-justificatifs"
                  className="text-xs font-semibold text-gold-700 underline underline-offset-4 hover:text-midnight-950"
                >
                  En savoir plus sur les justificatifs numériques ZennShop →
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
