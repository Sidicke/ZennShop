"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { IconArrowLeft } from "@/components/client/icons";
import { refundsApi } from "@/lib/api/refunds";

export default function AskRefundPage() {
  const params = useParams();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError("");
    try {
      await refundsApi.createRequest({ orderId: String(params.id), reason, description });
      alert("Votre demande de remboursement a été enregistrée et sera examinée.");
      router.push("/espace-client/commandes");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d’envoyer votre demande.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl py-8">
      <div className="mb-6 flex items-center gap-3">
        <Link 
          href="/espace-client/commandes"
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-midnight-950 transition-colors hover:bg-gray-200"
        >
          <IconArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-display text-2xl font-bold text-midnight-950">Demander un remboursement</h1>
          <p className="text-sm text-midnight-950/60">Commande #{params.id}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-midnight-950/8 bg-white p-6 shadow-sm">
        <div className="space-y-2">
          <label className="text-sm font-semibold text-midnight-950">Motif de la demande *</label>
          <select 
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            className="w-full rounded-xl border border-line bg-gray-50 p-3 text-sm focus:border-gold-mid focus:outline-none focus:ring-1 focus:ring-gold-mid"
          >
            <option value="">Sélectionnez un motif</option>
            <option value="DEFECTIVE">Produit défectueux ou cassé</option>
            <option value="NOT_AS_DESCRIBED">Produit différent de la description</option>
            <option value="NOT_RECEIVED">Colis non reçu</option>
            <option value="OTHER">Autre motif</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-midnight-950">Explications détaillées *</label>
          <textarea 
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            rows={4}
            placeholder="Expliquez en détail le problème rencontré avec votre commande..."
            className="w-full rounded-xl border border-line bg-gray-50 p-3 text-sm focus:border-gold-mid focus:outline-none focus:ring-1 focus:ring-gold-mid"
          />
        </div>

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        <div className="border-t border-line pt-6">
          <button 
            type="submit" 
            disabled={!reason || !description || isSubmitting}
            className="w-full rounded-xl bg-midnight-950 py-3.5 text-sm font-bold text-gold-300 transition-colors hover:bg-midnight-800 disabled:opacity-50"
          >
            {isSubmitting ? "Envoi en cours..." : "Soumettre la demande"}
          </button>
        </div>
      </form>
    </div>
  );
}
