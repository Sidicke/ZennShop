"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { API_BASE_URL } from "@/lib/api/config";
import { getAccessToken } from "@/lib/api/session";

export function ReceiptButton({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const download = async () => {
    setBusy(true); setError("");
    try {
      const receipt = await apiFetch<{ receiptNumber: string }>(`/receipts/orders/${encodeURIComponent(orderId)}`, { method: "POST" });
      const token = getAccessToken();
      const response = await fetch(`${API_BASE_URL}/receipts/orders/${encodeURIComponent(orderId)}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "include", cache: "no-store",
      });
      if (!response.ok) throw new Error("Le reçu est indisponible ou votre session a expiré.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = `${receipt.receiptNumber}.pdf`;
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de télécharger le reçu.");
    } finally { setBusy(false); }
  };
  return <div className="space-y-1"><button type="button" onClick={() => void download()} disabled={busy} className="rounded-lg border border-midnight-950/20 px-3 py-2 text-xs font-semibold text-midnight-950 disabled:opacity-50">{busy ? "Préparation du reçu…" : "Télécharger le reçu"}</button>{error && <p role="alert" className="text-xs text-red-700">{error}</p>}</div>;
}
