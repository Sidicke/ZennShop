"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api/http";

export function GuestReceiptRequestForm({ defaultReference = "" }: { defaultReference?: string }) {
  const [orderReference, setOrderReference] = useState(defaultReference);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await apiFetch<{ sent: boolean; message: string }>("/receipts/guest/request", {
        method: "POST",
        body: JSON.stringify({ orderReference: orderReference.trim(), email: email.trim() }),
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de traiter votre demande.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded-2xl border border-midnight-950/10 bg-ivory-50 p-4 text-left">
      <p className="text-xs font-semibold text-midnight-950">
        Achat sans compte ? Recevez votre reçu PDF par e-mail (lien valable 72 h)
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          type="text"
          required
          minLength={3}
          value={orderReference}
          onChange={(e) => setOrderReference(e.target.value)}
          placeholder="Référence commande (ex. #AC-1234)"
          aria-label="Référence de commande"
          className="rounded-lg border border-midnight-950/15 bg-white px-3 py-2 text-xs text-midnight-950"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="E-mail utilisé lors de la commande"
          aria-label="Adresse e-mail de commande"
          className="rounded-lg border border-midnight-950/15 bg-white px-3 py-2 text-xs text-midnight-950"
        />
      </div>
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-midnight-950 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Envoi…" : "Recevoir mon reçu par e-mail"}
      </button>
      {message && <p className="text-xs text-emerald-700">{message}</p>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </form>
  );
}
