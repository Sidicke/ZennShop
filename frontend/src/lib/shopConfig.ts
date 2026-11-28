/**
 * Configuration boutique — couche partagée entre le dashboard (admin) et la
 * vitrine (/boutique).
 * --------------------------------------------------------------------------
 * ⚠️ MODULE PUR (aucun import React) : il est importé à la fois par des
 * composants serveur (constants/store.ts → page boutique) et des composants
 * client. Les hooks `useShopConfig` / `useCustomerStore` vivent dans
 * `lib/useShopConfig.ts` / `lib/useCustomerStore.ts` ("use client").
 *
 * Une seule source de vérité, persistée en localStorage. Quand l'admin modifie
 * son espace « Ma boutique » (identité, visuels, contacts, livraison,
 * promotions), la boutique affiche instantanément les changements.
 *
 * Le jour où un backend arrive, il suffira de remplacer `updateShopConfig` /
 * `getShopConfig` par des appels API — les composants ne changent pas.
 */

/* ————————————————————————————————————————————————
 * Types
 * ———————————————————————————————————————————————— */

/** Pack de livraison proposé au moment de la commande (obligatoire) */
export interface DeliveryPack {
  id: string;
  name: string;
  /** Prix en FCFA — 0 = gratuite */
  price: number;
  /** Petite description affichée au client */
  description: string;
  /** Badge optionnel (ex. « Recommandé », « Express ») */
  badge?: string;
  /** Montant minimum de commande (en FCFA) pour débloquer ce pack (ex: 50000 pour livraison gratuite dès 50 000 FCFA) */
  minOrderAmount?: number;
  /** Mode de calcul : 'dynamic' (calculé selon la localisation), 'free_threshold' (gratuit dès un seuil), 'fixed' (prix fixe ex: Express) */
  pricingMode?: "fixed" | "dynamic" | "free_threshold";
}

/** Promotion : un pourcentage appliqué sur un produit existant */
export interface Promotion {
  productId: string;
  /** 1 à 90 (borné dans l'admin) */
  discountPercent: number;
}

/** Réglage de notification (interrupteur dans Paramètres) */
export interface NotificationSetting {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
}

/** Liens de réseaux sociaux — chaîne vide = masqué */
export interface SocialLinks {
  instagram: string;
  facebook: string;
  twitter: string;
  linkedin: string;
  tiktok: string;
}

/** Configuration complète d'une boutique (identité + vitrine + commerce) */
export interface ShopConfig {
  /* Identité */
  name: string;
  tagline: string;
  description: string;
  city: string;
  country: string;
  monthlyGoalFcfa?: number;
  /* Compte vérifié (badge de confiance affiché sur la vitrine et les produits) */
  isVerified: boolean;
  /* Contacts */
  email: string;
  /** Numéro WhatsApp de la boutique (contact, pas de commande directe) */
  whatsappNumber: string;
  social: SocialLinks;
  /* Visuels */
  coverImage: string;
  logoImage: string;
  /* Notes de confiance affichées sur les fiches produit */
  deliveryShortLabel: string;
  deliveryNote: string;
  warrantyNote: string;
  paymentNote: string;
  /* Livraison — packs obligatoires à la commande */
  deliveryPacks: DeliveryPack[];
  /* Promotions appliquées sur la boutique */
  promotions: Promotion[];
  /* Préférences de notification (dashboard) */
  notifications: NotificationSetting[];
}

/* ————————————————————————————————————————————————
 * Valeurs par défaut (identité « Aziz Tech »)
 * ———————————————————————————————————————————————— */

export const DEFAULT_CONFIG: ShopConfig = {
  name: "Aziz Tech",
  isVerified: false,
  tagline: "Tout ce qu'il vous faut",
  description:
    "Aziz Tech, c'est l'essentiel de l'électronique et des accessoires, soigneusement sélectionnés pour votre quotidien. Nous écoutons vos besoins et vous proposons le meilleur de la tech.",
  city: "Côte d'Ivoire",
  country: "Côte d'Ivoire",
  email: "contact.aziztech@gmail.com", // Gmail pro — à remplacer
  // Démo hors-ligne : pas de numéro → le checkout standard reste actif.
  // (La vraie boutique aziz-tech a un numéro renvoyé par le backend.)
  whatsappNumber: "",
  social: { instagram: "", facebook: "", twitter: "", linkedin: "", tiktok: "" },
  coverImage: "/assets/portraits/vitrine.jpg",
  logoImage: "",
  deliveryShortLabel: "Livraison 24-48h",
  deliveryNote: "Livraison 24-48h à Abidjan et partout en Côte d'Ivoire",
  warrantyNote: "Garantie 6 mois sur tous les appareils",
  paymentNote: "Paiement en ligne : Mobile Money ou carte bancaire",
  deliveryPacks: [
    {
      id: "standard",
      name: "Standard",
      price: 2000,
      description: "Livraison en 24-48h à Abidjan et partout en Côte d'Ivoire.",
    },
    {
      id: "gratuite",
      name: "Gratuite",
      price: 0,
      description: "Offerte dès 50 000 FCFA d'achat, livrée sous 3 à 5 jours.",
      badge: "Économisez",
    },
    {
      id: "premium",
      name: "Premium",
      price: 5000,
      description: "Express : livrée le jour même à Abidjan.",
      badge: "Recommandé",
    },
  ],
  // Un exemple de promotion active pour montrer la fonctionnalité
  // (retirable à tout moment depuis l'admin).
  promotions: [{ productId: "ecouteurs-sans-fil", discountPercent: 20 }],
  notifications: [
    {
      id: "new_order",
      label: "Nouvelle commande",
      description: "Notification à chaque commande reçue.",
      enabled: true,
    },
    {
      id: "order_paid",
      label: "Paiement reçu",
      description: "Quand un client confirme le paiement d'une commande.",
      enabled: true,
    },
    {
      id: "order_cancelled",
      label: "Commande annulée",
      description: "Quand un client annule sa commande.",
      enabled: true,
    },
    {
      id: "new_message",
      label: "Nouveau message client",
      description: "Alerte à chaque nouveau message d'un client.",
      enabled: true,
    },
    {
      id: "low_stock",
      label: "Alerte stock",
      description: "Quand un produit ou une variante tombe à 0.",
      enabled: true,
    },
  ],
};

/* ————————————————————————————————————————————————
 * Helpers prix & promotions
 * ———————————————————————————————————————————————— */

/** Prix remisé (entier, arrondi) — ex. 45 000 −20% → 36 000 */
export function discountPrice(base: number, percent: number): number {
  const clamped = Math.min(90, Math.max(1, percent));
  return Math.round((base * (100 - clamped)) / 100);
}

/** Promotion active d'un produit, ou null */
export function getPromotion(
  config: ShopConfig,
  productId: string
): Promotion | null {
  return (
    config.promotions.find((p) => p.productId === productId) ?? null
  );
}

/** Prix affiché d'un produit : { base, current, percent } avec percent = null hors promo */
export function productPrice(
  config: ShopConfig,
  product: { id: string; price: number | string }
): { base: number; current: number; percent: number | null } {
  const basePrice = Number(product.price) || 0;
  const promo = getPromotion(config, product.id);
  if (!promo) return { base: basePrice, current: basePrice, percent: null };
  return {
    base: basePrice,
    current: discountPrice(basePrice, promo.discountPercent),
    percent: promo.discountPercent,
  };
}

/** Lien mailto vers la boutique (Gmail pro) avec sujet + corps pré-remplis */
export function mailtoLink(email: string, subject: string, body: string): string {
  const params = new URLSearchParams({ subject, body });
  return `mailto:${email}?${params.toString()}`;
}

/* ————————————————————————————————————————————————
 * Moteur intelligent de calcul de livraison
 * ———————————————————————————————————————————————— */

/**
 * Extrait le montant minimum d'achat (en FCFA) d'un pack de livraison gratuite,
 * soit depuis `minOrderAmount`, soit en analysant la description/nom du vendeur
 * (ex: "Offerte dès 50 000 FCFA", "Gratuite à partir de 30 000 FCFA").
 */
export function extractFreeThreshold(pack: DeliveryPack): number | null {
  if (typeof pack.minOrderAmount === "number" && pack.minOrderAmount > 0) {
    return pack.minOrderAmount;
  }
  const text = `${pack.name} ${pack.description ?? ""}`;
  const match = text.match(
    /(?:d[eè]s|a\s+partir\s+de|à\s+partir\s+de|min(?:imum)?)\s*([\d\s.,]+)/i
  );
  if (match?.[1]) {
    const cleaned = match[1].replace(/[^\d]/g, "");
    const value = Number(cleaned);
    if (value > 0) return value;
  }
  return null;
}

/**
 * Vérifie si un pack de livraison est éligible pour le sous-total actuel du panier.
 */
export function isPackEligible(
  pack: DeliveryPack,
  subtotal: number
): { eligible: boolean; threshold: number | null; missingAmount: number } {
  const threshold = extractFreeThreshold(pack);
  if (pack.price === 0 && threshold !== null && threshold > 0) {
    const eligible = subtotal >= threshold;
    const missingAmount = Math.max(0, threshold - subtotal);
    return { eligible, threshold, missingAmount };
  }
  return { eligible: true, threshold: null, missingAmount: 0 };
}

/**
 * Détermine si un pack est un pack Standard dont le tarif doit s'ajuster
 * dynamiquement selon la localisation du client.
 */
export function isDynamicLocationPack(pack: DeliveryPack): boolean {
  if (pack.pricingMode === "dynamic") return true;
  if (pack.pricingMode === "fixed" || pack.pricingMode === "free_threshold") {
    return false;
  }
  if (pack.price === 0) return false;
  const idLower = pack.id.toLowerCase();
  const nameLower = pack.name.toLowerCase();
  return idLower.includes("standard") || nameLower.includes("standard");
}

/**
 * Sélectionne automatiquement le meilleur pack de livraison selon le montant du panier
 * et la configuration de la boutique :
 * - Si un pack gratuit avec seuil (ex: dès 50 000 FCFA) est atteint → sélectionne Gratuite automatiquement
 * - Si le sous-total redescend sous le seuil → rebascule automatiquement sur Standard
 * - Si l'utilisateur a choisi manuellement un pack Express/Premium, conserve son choix
 */
export function resolveAutoDeliveryPack(
  packs: DeliveryPack[],
  subtotal: number,
  currentPackId: string | null,
  isManualOverride: boolean
): DeliveryPack | null {
  if (!packs || packs.length === 0) return null;

  const eligibleFreePack = packs.find(
    (p) => p.price === 0 && isPackEligible(p, subtotal).eligible
  );
  const standardPack =
    packs.find((p) => isDynamicLocationPack(p)) ??
    packs.find((p) => p.price > 0 && isPackEligible(p, subtotal).eligible) ??
    packs.find((p) => isPackEligible(p, subtotal).eligible) ??
    packs[0];

  const currentPack = packs.find((p) => p.id === currentPackId) ?? null;

  // 1. Si le pack actuellement sélectionné n'est plus éligible (ex: panier repassé sous 50 000 FCFA)
  if (currentPack && !isPackEligible(currentPack, subtotal).eligible) {
    return eligibleFreePack ?? standardPack;
  }

  // 2. Si le seuil de livraison gratuite est atteint et que le client n'a pas forcé un pack Express
  if (eligibleFreePack && (!isManualOverride || !currentPack)) {
    return eligibleFreePack;
  }

  // 3. Si un pack valide est déjà sélectionné, on le garde
  if (currentPack) {
    return currentPack;
  }

  // 4. Par défaut, on sélectionne automatiquement le pack Standard (ou gratuit si applicable)
  return eligibleFreePack ?? standardPack;
}

export type LocationDeliveryZone = "SAME_CITY" | "NEARBY_CITY" | "OTHER_CITY";

export interface LocationZoneDetails {
  zone: LocationDeliveryZone;
  label: string;
  badge: string;
  fee: number;
}

/**
 * Détecte la zone de livraison entre la boutique et l'adresse du client :
 * - SAME_CITY : Même ville que le vendeur → 1 000 FCFA
 * - NEARBY_CITY : Ville voisine proche (ex: Calavi, Sèmè-Kpodji, Porto-Novo, Ouidah) → 1 500 FCFA
 * - OTHER_CITY : Autre localité / interurbain → Tarif défini par le vendeur (pack.price)
 */
export function resolveLocationDeliveryZone(params: {
  originCity?: string;
  destinationCommune?: string;
  fallbackSellerFee?: number;
}): LocationZoneDetails {
  const orig = (params.originCity || "Cotonou").trim().toLowerCase();
  const dest = (params.destinationCommune || orig || "Cotonou").trim().toLowerCase();
  const sellerFee =
    typeof params.fallbackSellerFee === "number" && params.fallbackSellerFee > 0
      ? params.fallbackSellerFee
      : 2500;

  const normalizedOrig =
    orig.includes("côte") || orig.includes("abidjan") ? "cotonou" : orig;

  // 1. Même ville que le vendeur
  if (
    normalizedOrig === dest ||
    dest.includes(normalizedOrig) ||
    normalizedOrig.includes(dest)
  ) {
    return {
      zone: "SAME_CITY",
      label: "Même ville que la boutique",
      badge: "Même ville (1 000 FCFA)",
      fee: 1000,
    };
  }

  // 2. Villes voisines proches (bassin immédiat)
  const nearbyCities = [
    "abomey-calavi",
    "calavi",
    "sèmè-kpodji",
    "seme-kpodji",
    "porto-novo",
    "ouidah",
    "allada",
    "torri-bossito",
    "akpro-missérété",
    "adjarra",
    "aguégués",
  ];

  if (nearbyCities.some((c) => dest.includes(c) || c.includes(dest))) {
    return {
      zone: "NEARBY_CITY",
      label: "Ville voisine proche",
      badge: "Ville voisine (1 500 FCFA)",
      fee: 1500,
    };
  }

  // 3. Autre localité : tarif fixé / défini par le vendeur
  return {
    zone: "OTHER_CITY",
    label: "Autre localité (défini par le vendeur)",
    badge: `Autre localité (${sellerFee.toLocaleString("fr-FR")} FCFA)`,
    fee: sellerFee,
  };
}

/**
 * Calcule le tarif réel de livraison en fonction du pack vendeur, du sous-total,
 * et de la localisation choisie par le client (ville/commune + mode domicile/gare).
 */
export function calculateLocationDeliveryFee(params: {
  pack: DeliveryPack | null;
  subtotal: number;
  originCity?: string;
  destinationCommune?: string;
  deliveryMode?: string;
  backendQuoteFee?: number | null;
}): number {
  const {
    pack,
    subtotal,
    originCity,
    destinationCommune,
    deliveryMode,
    backendQuoteFee,
  } = params;
  if (!pack) return 0;

  // Pack gratuit éligible → 0 FCFA
  if (pack.price === 0 && isPackEligible(pack, subtotal).eligible) {
    return 0;
  }

  // Pack Standard (dynamique selon la localisation)
  if (isDynamicLocationPack(pack)) {
    if (typeof backendQuoteFee === "number" && backendQuoteFee > 0) {
      return backendQuoteFee;
    }
    const zoneInfo = resolveLocationDeliveryZone({
      originCity,
      destinationCommune,
      fallbackSellerFee: pack.price,
    });
    const isStation =
      deliveryMode === "STATION_PICKUP" ||
      deliveryMode === "INTERURBAN_STATION";

    if (zoneInfo.zone === "SAME_CITY") {
      return isStation ? 700 : 1000;
    }
    if (zoneInfo.zone === "NEARBY_CITY") {
      return isStation ? 1000 : 1500;
    }
    return isStation ? Math.max(1000, zoneInfo.fee - 500) : zoneInfo.fee;
  }

  // Pack à tarif fixe (ex: Express / Premium)
  return pack.price;
}

/* ————————————————————————————————————————————————
 * Store localStorage (lecture/écriture + abonnés)
 * Chaque boutique a sa propre clé pour une isolation totale.
 * ———————————————————————————————————————————————— */

const CONFIG_KEY_PREFIX = "zennshop:shop-config:";

/** Clé de stockage dynamique selon la boutique active */
function getConfigKey(): string {
  if (typeof window === "undefined") return `${CONFIG_KEY_PREFIX}default`;
  try {
    const session = JSON.parse(window.localStorage.getItem("zennshop:session") || "{}");
    const boutiqueId = session?.user?.boutiqueId;
    return boutiqueId ? `${CONFIG_KEY_PREFIX}${boutiqueId}` : `${CONFIG_KEY_PREFIX}default`;
  } catch {
    return `${CONFIG_KEY_PREFIX}default`;
  }
}

/** Fusionne un objet parsé avec les défauts (tolérant aux champs manquants) */
function normalize(raw: unknown): ShopConfig {
  if (typeof raw !== "object" || raw === null) return DEFAULT_CONFIG;
  const r = raw as Partial<ShopConfig>;
  return {
    ...DEFAULT_CONFIG,
    ...r,
    social: { ...DEFAULT_CONFIG.social, ...(r.social ?? {}) },
    deliveryPacks: Array.isArray(r.deliveryPacks) ? r.deliveryPacks : DEFAULT_CONFIG.deliveryPacks,
    promotions: Array.isArray(r.promotions) ? r.promotions : DEFAULT_CONFIG.promotions,
    notifications: Array.isArray(r.notifications) ? r.notifications : DEFAULT_CONFIG.notifications,
  };
}

function loadFromStorage(): ShopConfig {
  if (typeof window === "undefined") return DEFAULT_CONFIG;
  try {
    const raw = window.localStorage.getItem(getConfigKey());
    if (!raw) return DEFAULT_CONFIG;
    return normalize(JSON.parse(raw));
  } catch {
    return DEFAULT_CONFIG;
  }
}

let current: ShopConfig = loadFromStorage();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/** Lecture synchrone de la config (tests, services…) */
export function getShopConfig(): ShopConfig {
  return current;
}

/** Abonnement aux changements de config — utilisé par le hook client */
export function subscribeShopConfig(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Synchronisation multi-onglets (événement `storage`) — appelé par le hook */
export function handleShopConfigStorageEvent(e: StorageEvent): void {
  const key = getConfigKey();
  if (e.key !== key) return;
  if (e.newValue) {
    current = normalize(JSON.parse(e.newValue));
  } else {
    current = DEFAULT_CONFIG;
  }
  notify();
}

/** Applique un patch et persiste (utilisé par l'admin « Ma boutique ») */
export function updateShopConfig(patch: Partial<ShopConfig>): ShopConfig {
  current = { ...current, ...patch };
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(getConfigKey(), JSON.stringify(current));
    }
  } catch {
    // Stockage indisponible : la config reste en mémoire
  }
  notify();
  return current;
}

/**
 * Charge la config de la boutique active depuis le localStorage.
 * À appeler après un switchActiveBoutique() pour isoler les données.
 */
export function reloadShopConfig(): ShopConfig {
  current = loadFromStorage();
  notify();
  return current;
}

/** Remet la config aux valeurs par défaut (tests, zone de risque…) */
export function resetShopConfig(): ShopConfig {
  current = DEFAULT_CONFIG;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(getConfigKey());
    }
  } catch {
    // ignore
  }
  notify();
  return current;
}

