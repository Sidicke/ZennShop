"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { API_BASE_URL } from "@/lib/api/config";

export default function GuestReceiptDownloadPage() {
  const { token } = useParams<{ token: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE_URL}/receipts/guest/${encodeURIComponent(token)}/pdf`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Ce lien est invalide ou a expiré. Demandez un nouveau lien depuis votre suivi de commande.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "recu-zennshop.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Téléchargement impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-5 py-16">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold text-amber-700">ZennShop · Reçu de commande</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950">Télécharger votre reçu PDF</h1>
        <p className="mt-2 text-sm text-slate-600">
          Ce lien sécurisé est temporaire et réservé à l&apos;acheteur. Aucune donnée personnelle n&apos;est affichée sur cette page.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void download()}
            disabled={busy}
            className="rounded-xl bg-midnight-950 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Téléchargement…" : "Télécharger le reçu (PDF)"}
          </button>
          <Link href="/" className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">
            Retour à la boutique
          </Link>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      </div>
    </main>
  );
}
