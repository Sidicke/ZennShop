"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { API_BASE_URL } from "@/lib/api/config";
import { getAccessToken } from "@/lib/api/session";

export function VoucherButton({
  kind,
  targetId,
  label,
}: {
  kind: "withdrawal" | "refund";
  targetId: string;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const basePath =
    kind === "withdrawal"
      ? `/receipts/withdrawals/${encodeURIComponent(targetId)}`
      : `/receipts/refunds/${encodeURIComponent(targetId)}`;

  const defaultLabel =
    kind === "withdrawal"
      ? "Télécharger le justificatif"
      : "Justificatif de remboursement";

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const issued = await apiFetch<{ voucherNumber: string }>(basePath, {
        method: "POST",
      });
      const token = getAccessToken();
      const response = await fetch(`${API_BASE_URL}${basePath}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Le justificatif est indisponible ou votre session a expiré.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${issued.voucherNumber}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de télécharger le justificatif.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => void download()}
        disabled={busy}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-midnight-950/20 bg-white px-3 py-1.5 text-xs font-semibold text-midnight-950 transition-colors hover:border-gold-mid hover:bg-gold-wash/40 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Préparation PDF…" : (label ?? defaultLabel)}
      </button>
      {error && (
        <p role="alert" className="text-[11px] font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
