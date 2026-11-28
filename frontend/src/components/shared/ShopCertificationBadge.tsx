"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface ShopCertificationBadgeProps {
  certificationStatus?: string | null;
  sellerKycVerified?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Badge public distinct pour la certification facultative de boutique.
 * - `APPROVED` : « Boutique vérifiée ✓ » avec explication commerciale.
 * - Tout autre statut : « Boutique non vérifiée » avec mention du KYC vendeur vérifié si applicable.
 */
export function ShopCertificationBadge({
  certificationStatus,
  sellerKycVerified = false,
  compact = false,
  className,
}: ShopCertificationBadgeProps) {
  const [open, setOpen] = useState(false);
  const isCertified = certificationStatus === "APPROVED";

  const tooltipText = isCertified
    ? "ZennShop a vérifié les informations commerciales de cette boutique selon ses critères de certification."
    : sellerKycVerified
      ? "Cette boutique n'a pas encore obtenu la certification de ZennShop. L'identité de son vendeur a toutefois été vérifiée."
      : "Cette boutique n'a pas encore obtenu la certification de ZennShop.";

  return (
    <span className={cn("relative inline-flex items-center", className)}>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onBlur={() => setOpen(false)}
        title={tooltipText}
        aria-label={isCertified ? "Boutique vérifiée" : "Boutique non vérifiée"}
        aria-expanded={open}
        className={cn(
          "zenn-focus-ring inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer",
          isCertified
            ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            : "border-midnight-950/12 bg-midnight-950/[0.04] text-midnight-950/70 hover:border-gold-400/50",
          compact && "px-1.5 py-0.5 text-[9px]",
        )}
      >
        {isCertified ? (
          <>
            <span>Boutique vérifiée</span>
            <span aria-hidden="true">✓</span>
          </>
        ) : (
          <span>Boutique non vérifiée</span>
        )}
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-line bg-surface p-2.5 text-left font-sans text-[11px] font-normal leading-relaxed text-ink-700 shadow-lg"
        >
          {tooltipText}
        </span>
      )}
    </span>
  );
}
