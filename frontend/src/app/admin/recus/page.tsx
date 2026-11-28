"use client";

import { useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api/http";
import { ReceiptButton } from "@/components/receipts/ReceiptButton";
import { VoucherButton } from "@/components/receipts/VoucherButton";

type PaymentResult = {
  orderId: string;
  receiptNumber: string;
  issuedAt: string;
  order: { reference: string };
};

type VoucherResult = {
  id: string;
  voucherType: "WITHDRAWAL" | "REFUND";
  voucherNumber: string;
  withdrawalId: string | null;
  refundId: string | null;
  statusLabel: string;
  externalConfirmed: boolean;
  issuedAt: string;
  boutique: { name: string };
};

export default function AdminReceiptsPage() {
  const [query, setQuery] = useState("");
  const [payments, setPayments] = useState<PaymentResult[] | null>(null);
  const [vouchers, setVouchers] = useState<VoucherResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const encoded = encodeURIComponent(query);
      const [payRes, vchRes] = await Promise.all([
        apiFetch<PaymentResult[]>(`/receipts/admin/search?q=${encoded}`),
        apiFetch<VoucherResult[]>(`/receipts/admin/vouchers/search?q=${encoded}`).catch(() => []),
      ]);
      setPayments(payRes);
      setVouchers(vchRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recherche indisponible.");
    } finally {
      setBusy(false);
    }
  }

  const totalFound = (payments?.length ?? 0) + (vouchers?.length ?? 0);

  return (
    <main className="mx-auto w-full max-w-4xl space-y-6">
      <header>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-gold-700">
          Finances &amp; Justificatifs
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-midnight-950">
          Reçus de paiement, retraits &amp; remboursements
        </h1>
        <p className="mt-1.5 text-sm text-ink-500">
          Rechercher par numéro de justificatif (ZS-PAY, ZS-WDR, ZS-RFD), référence commande ou nom de boutique.
        </p>
      </header>

      <form onSubmit={search} className="flex flex-wrap gap-2">
        <label htmlFor="receipt-search" className="sr-only">
          Numéro ou référence
        </label>
        <input
          id="receipt-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ex. ZS-PAY, ZS-WDR, ZS-RFD, CMD-..."
          minLength={2}
          maxLength={100}
          required
          className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
        />
        <button
          disabled={busy}
          className="cursor-pointer rounded-xl bg-midnight-950 px-5 py-2.5 text-sm font-semibold text-gold-300 disabled:opacity-50"
        >
          {busy ? "Recherche…" : "Rechercher"}
        </button>
      </form>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {payments !== null && totalFound === 0 && (
        <p className="rounded-xl border border-line bg-white p-5 text-sm text-ink-500">
          Aucun justificatif trouvé pour cette recherche.
        </p>
      )}

      {payments && payments.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gold-700">
            Reçus de paiement ({payments.length})
          </h2>
          <ul className="space-y-3">
            {payments.map((result) => (
              <li
                key={result.orderId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
              >
                <div>
                  <p className="font-mono text-sm font-bold text-midnight-950">{result.receiptNumber}</p>
                  <Link className="text-xs text-ink-700 underline" href={`/admin/orders/${result.orderId}`}>
                    Commande {result.order.reference}
                  </Link>
                  <p className="text-xs text-ink-500">
                    Émis le {new Date(result.issuedAt).toLocaleDateString("fr-FR")}
                  </p>
                </div>
                <ReceiptButton orderId={result.orderId} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {vouchers && vouchers.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gold-700">
            Justificatifs de retrait &amp; remboursement ({vouchers.length})
          </h2>
          <ul className="space-y-3">
            {vouchers.map((v) => (
              <li
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-midnight-950">{v.voucherNumber}</span>
                    <span className="rounded-full border border-gold-soft bg-gold-wash/60 px-2 py-0.5 font-mono text-[10px] font-semibold text-gold-strong">
                      {v.voucherType === "WITHDRAWAL" ? "Retrait" : "Remboursement"}
                    </span>
                  </div>
                  <p className="text-xs text-ink-700">
                    {v.boutique.name} · {v.statusLabel}
                  </p>
                  <p className="text-xs text-ink-500">
                    Émis le {new Date(v.issuedAt).toLocaleDateString("fr-FR")}
                  </p>
                </div>
                {v.voucherType === "WITHDRAWAL" && v.withdrawalId && (
                  <VoucherButton kind="withdrawal" targetId={v.withdrawalId} />
                )}
                {v.voucherType === "REFUND" && v.refundId && (
                  <VoucherButton kind="refund" targetId={v.refundId} />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
