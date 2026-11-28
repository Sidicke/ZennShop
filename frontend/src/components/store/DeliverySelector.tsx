"use client";

import { useCart } from "./CartProvider";
import { formatPrice } from "@/constants/store";
import {
  extractFreeThreshold,
  isDynamicLocationPack,
  isPackEligible,
  resolveLocationDeliveryZone,
} from "@/lib/shopConfig";
import { useShopConfig } from "@/lib/useShopConfig";
import { cn } from "@/lib/utils";
import { IconCheck } from "./icons";

interface DeliverySelectorProps {
  /** Passe à true après une tentative de commande sans choix → message d'erreur */
  error?: boolean;
}

/** Communes béninoises organisées par proximité */
const POPULAR_BENIN_COMMUNES = [
  { group: "Même ville / Grand Cotonou & Proximité", communes: ["Cotonou", "Abomey-Calavi", "Sèmè-Kpodji", "Porto-Novo", "Ouidah", "Allada", "Akpro-Missérété", "Torri-Bossito"] },
  { group: "Autres départements & Interurbain (Tarif boutique)", communes: ["Bohicon", "Abomey", "Lokossa", "Parakou", "Natitingou", "Djougou", "Dassa-Zoumè", "Savè", "Kandi", "Malanville", "Comè", "Aplahoué", "Kétou", "Pobè", "Bembèrèkè", "Nikki"] },
];

/**
 * Sélecteur intelligent de mode de livraison :
 * - Prend en compte la localité du client et de la boutique :
 *   • Même ville que le vendeur : 1 000 FCFA
 *   • Ville voisine proche : 1 500 FCFA
 *   • Autre localité : tarif fixé / défini par le vendeur
 * - Détecte et applique automatiquement le seuil de gratuité vendeur (ex: dès 50 000 FCFA).
 * - Indique clairement combien il manque au client pour débloquer la livraison gratuite.
 */
export function DeliverySelector({ error = false }: DeliverySelectorProps) {
  const {
    deliveryPacks,
    deliveryPack,
    setDeliveryPackId,
    subtotal,
    deliveryFee,
    deliveryLocation,
    setDeliveryLocation,
  } = useCart();
  const config = useShopConfig();

  const originCity = config.city || "Cotonou";
  const activeCommune = deliveryLocation?.destinationCommune || originCity || "Cotonou";

  const zoneInfo = resolveLocationDeliveryZone({
    originCity,
    destinationCommune: activeCommune,
    fallbackSellerFee: deliveryPack?.price,
  });

  // Recherche d'un pack gratuit avec seuil dans les offres du vendeur
  const freePack = deliveryPacks.find(
    (p) => p.price === 0 || extractFreeThreshold(p) !== null
  );
  const freeThreshold = freePack ? extractFreeThreshold(freePack) : null;
  const isFreeUnlocked =
    freeThreshold !== null && freeThreshold > 0 && subtotal >= freeThreshold;
  const missingForFree =
    freeThreshold !== null && freeThreshold > 0 && subtotal < freeThreshold
      ? freeThreshold - subtotal
      : 0;

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wider text-midnight-950/75">
          Mode de livraison
        </p>
        <span className="rounded-full bg-midnight-950/8 px-2.5 py-0.5 text-xs font-semibold text-midnight-950/70">
          Calcul automatique
        </span>
      </div>

      {/* Sélecteur direct de la localité pour adapter le prix de livraison en direct */}
      <div className="rounded-2xl border border-midnight-950/12 bg-ivory-50/70 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="quick-delivery-commune"
            className="text-xs font-bold text-midnight-950 flex items-center gap-1.5"
          >
            <span>📍 Localisation de livraison :</span>
          </label>
          <span
            className={cn(
              "text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0",
              zoneInfo.zone === "SAME_CITY"
                ? "bg-emerald-100 text-emerald-800"
                : zoneInfo.zone === "NEARBY_CITY"
                  ? "bg-blue-100 text-blue-800"
                  : "bg-amber-100 text-amber-800"
            )}
          >
            {zoneInfo.badge}
          </span>
        </div>

        <select
          id="quick-delivery-commune"
          value={activeCommune}
          onChange={(e) => setDeliveryLocation(e.target.value)}
          className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-2.5 text-sm font-semibold text-midnight-950 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/20 cursor-pointer"
        >
          {POPULAR_BENIN_COMMUNES.map((grp) => (
            <optgroup key={grp.group} label={grp.group}>
              {grp.communes.map((comm) => (
                <option key={comm} value={comm}>
                  {comm}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <div className="flex items-center justify-between text-[11px] font-medium text-midnight-950/65 pt-0.5">
          <span>
            Boutique située à : <strong>{originCity}</strong>
          </span>
          <span>
            {zoneInfo.zone === "SAME_CITY" && "Même ville : 1 000 FCFA"}
            {zoneInfo.zone === "NEARBY_CITY" && "Ville voisine : 1 500 FCFA"}
            {zoneInfo.zone === "OTHER_CITY" && `Autre : ${formatPrice(deliveryPack?.price ?? 2500)} (défini par vendeur)`}
          </span>
        </div>
      </div>

      {/* Bannière incitative ou de félicitation pour la livraison gratuite */}
      {freeThreshold !== null && freeThreshold > 0 && (
        <div
          className={cn(
            "rounded-xl border p-3 text-xs font-semibold transition-all",
            isFreeUnlocked
              ? "border-emerald-300 bg-emerald-50/80 text-emerald-800"
              : "border-amber-300/80 bg-amber-50/70 text-amber-900"
          )}
        >
          {isFreeUnlocked ? (
            <p className="flex items-center gap-2">
              <span className="text-sm">🎉</span>
              <span>
                Félicitations ! Votre commande atteint{" "}
                <strong>{formatPrice(freeThreshold)}</strong> : la{" "}
                <strong>livraison gratuite</strong> est automatiquement activée !
              </span>
            </p>
          ) : (
            <p className="flex items-center justify-between gap-2">
              <span>
                🚚 Ajoutez encore{" "}
                <strong className="underline font-bold text-amber-950">
                  {formatPrice(missingForFree)}
                </strong>{" "}
                pour bénéficier de la <strong>livraison OFFERTE</strong> !
              </span>
            </p>
          )}
        </div>
      )}

      {deliveryPacks.length === 0 ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
          Aucun mode de livraison configuré pour le moment. Contactez la boutique.
        </p>
      ) : (
        <div className="space-y-2.5">
          {deliveryPacks.map((pack) => {
            const selected = deliveryPack?.id === pack.id;
            const eligibility = isPackEligible(pack, subtotal);
            const isFreePack = pack.price === 0;
            const isStandard = isDynamicLocationPack(pack);

            // Détermination du prix affiché selon la localisation et l'éligibilité
            let displayPrice = formatPrice(pack.price);
            let displayBadge = pack.badge;
            let displayDescription = pack.description;

            if (isFreePack) {
              if (eligibility.eligible) {
                displayPrice = "Gratuite";
                displayBadge = "Offerte 🎉";
                displayDescription = "Livraison offerte car le seuil du vendeur est atteint.";
              } else {
                displayPrice = `Dès ${formatPrice(eligibility.threshold ?? 50000)}`;
                displayBadge = `Manque ${formatPrice(eligibility.missingAmount)}`;
                displayDescription = `Ajoutez encore ${formatPrice(eligibility.missingAmount)} pour débloquer cette option gratuite.`;
              }
            } else if (isStandard) {
              displayPrice = formatPrice(deliveryFee > 0 ? deliveryFee : pack.price);
              if (!displayBadge) {
                displayBadge = zoneInfo.badge;
              }
              displayDescription =
                zoneInfo.zone === "SAME_CITY"
                  ? `Livraison locale rapide dans ${originCity} (1 000 FCFA).`
                  : zoneInfo.zone === "NEARBY_CITY"
                    ? `Livraison en zone périurbaine proche de ${originCity} (1 500 FCFA).`
                    : `Livraison vers ${activeCommune} au tarif configuré par le vendeur (${displayPrice}).`;
            }

            const isLocked = isFreePack && !eligibility.eligible;

            return (
              <button
                key={pack.id}
                type="button"
                disabled={isLocked}
                onClick={() => setDeliveryPackId(pack.id)}
                aria-pressed={selected}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all duration-200",
                  isLocked
                    ? "border-midnight-950/10 bg-midnight-950/5 opacity-60 cursor-not-allowed"
                    : selected
                      ? "border-gold-500 bg-gold-400/15 shadow-sm ring-1 ring-gold-400/50 cursor-pointer"
                      : "border-midnight-950/15 bg-white hover:border-gold-400 hover:bg-gold-400/5 cursor-pointer"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                    isLocked
                      ? "border-midnight-950/20 bg-midnight-950/10 text-midnight-950/40"
                      : selected
                        ? "border-gold-500 bg-gold-400 text-midnight-950"
                        : "border-midnight-950/25 bg-white"
                  )}
                >
                  {selected && !isLocked && <IconCheck className="h-3 w-3" />}
                  {isLocked && <span className="text-[10px]">🔒</span>}
                </span>

                <span className="flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-midnight-950">
                      {pack.name}
                    </span>
                    {displayBadge && (
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-xs font-bold",
                          isFreePack && eligibility.eligible
                            ? "bg-emerald-100 text-emerald-800"
                            : isLocked
                              ? "bg-amber-100 text-amber-800"
                              : "bg-gold-400/25 text-gold-700"
                        )}
                      >
                        {displayBadge}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-midnight-950/75">
                    {displayDescription}
                  </span>
                </span>

                <span
                  className={cn(
                    "shrink-0 text-base font-bold",
                    isFreePack && eligibility.eligible
                      ? "text-emerald-700 font-extrabold"
                      : isLocked
                        ? "text-midnight-950/50"
                        : "text-gold-700"
                  )}
                >
                  {displayPrice}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {error && deliveryPacks.length > 0 && (
        <p className="text-sm font-semibold text-red-600">
          Veuillez choisir un mode de livraison avant de continuer.
        </p>
      )}
    </div>
  );
}

export default DeliverySelector;
