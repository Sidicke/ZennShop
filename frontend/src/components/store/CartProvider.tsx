"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import {
  defaultVariant,
  type CartLine,
  type Product,
  type ProductVariant,
} from "@/constants/store";
import {
  calculateLocationDeliveryFee,
  isPackEligible,
  productPrice,
  resolveAutoDeliveryPack,
  type DeliveryPack,
} from "@/lib/shopConfig";
import { useShopConfig } from "@/lib/useShopConfig";
import { useCatalogueStore } from "@/lib/useCatalogueStore";
import { useParams } from "next/navigation";

export interface DeliveryLocationContext {
  destinationCommune?: string;
  deliveryMode?: string;
  backendQuoteFee?: number | null;
}

interface CartContextValue {
  lines: CartLine[];
  isOpen: boolean;
  /** Ajoute un produit (avec sa variante, par défaut la première). */
  add: (
    product: Product,
    variant?: ProductVariant,
    negotiatedPrice?: number,
    conversationId?: string
  ) => void;
  /** Retire une ligne par sa clé unique (produit + variante) */
  remove: (lineKey: string) => void;
  setQty: (lineKey: string, qty: number) => void;
  clear: () => void;
  /** Ouvre le panier sur l'étape panier (défaut) */
  openCart: () => void;
  /** Ouvre le panier DIRECTEMENT sur « Vos coordonnées » (achat direct) */
  openCartAtCheckout: () => void;
  closeCart: () => void;
  /** Étape demandée à l'ouverture : "cart" (défaut) ou "checkout" (achat direct) */
  initialStep: "cart" | "checkout";
  count: number;
  /** Sous-total des produits (prix remisés appliqués) */
  subtotal: number;
  /** Packs de livraison proposés (configurés par l'admin « Ma boutique ») */
  deliveryPacks: DeliveryPack[];
  /** Pack sélectionné automatiquement ou manuellement */
  deliveryPack: DeliveryPack | null;
  /** Sélectionne manuellement un pack (null = réinitialise en mode auto) */
  setDeliveryPackId: (id: string | null) => void;
  /** Met à jour le contexte géographique de l'étape 1 pour le calcul dynamique du tarif Standard */
  setDeliveryLocationContext: (ctx: DeliveryLocationContext) => void;
  /** Contexte géographique actuel (commune, mode) */
  deliveryLocation: DeliveryLocationContext;
  /** Sélectionne ou change rapidement la commune de livraison */
  setDeliveryLocation: (commune: string) => void;
  /** Frais de livraison effectifs (0 si gratuit atteint, sinon tarif dynamique ou fixe) */
  deliveryFee: number;
  /** Total commande = sous-total + frais de livraison */
  total: number;
}

const CartContext = createContext<CartContextValue | null>(null);

function lineKey(productId: string, variant: ProductVariant): string {
  return `${productId}::${variant.id}`;
}

export default function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [deliveryPackId, setDeliveryPackIdState] = useState<string | null>(
    null
  );
  const [isManualOverride, setIsManualOverride] = useState(false);
  const [locationCtx, setLocationCtx] = useState<DeliveryLocationContext>({});
  const [initialStep, setInitialStep] = useState<"cart" | "checkout">("cart");
  const config = useShopConfig();
  const catalogue = useCatalogueStore();
  const params = useParams();
  const boutiqueSlug = params?.boutiqueSlug || params?.slug || "unknown";

  const [isLoaded, setIsLoaded] = useState(false);

  // Synchronise les lignes du panier avec les vrais produits/variantes du backend
  // dès que le catalogue de la boutique est chargé (évite les anciens IDs de localStorage)
  useEffect(() => {
    if (
      !catalogue.loaded ||
      !catalogue.boutiqueId ||
      catalogue.products.length === 0
    )
      return;
    setLines((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next = prev.map((line) => {
        const realProduct =
          catalogue.products.find((p) => p.id === line.product.id) ??
          catalogue.products.find(
            (p) => p.name.toLowerCase() === line.product.name.toLowerCase()
          );
        if (!realProduct) return line;
        const realVariant =
          realProduct.variants.find((v) => v.id === line.variant.id) ??
          realProduct.variants.find(
            (v) => v.label.toLowerCase() === line.variant.label.toLowerCase()
          ) ??
          defaultVariant(realProduct);
        const newKey = lineKey(realProduct.id, realVariant);
        if (
          realProduct.id !== line.product.id ||
          realVariant.id !== line.variant.id ||
          newKey !== line.key
        ) {
          changed = true;
          return {
            ...line,
            key: newKey,
            product: realProduct,
            variant: realVariant,
          };
        }
        return line;
      });
      return changed ? next : prev;
    });
  }, [catalogue.loaded, catalogue.boutiqueId, catalogue.products]);

  // Load cart from local storage on mount
  useEffect(() => {
    try {
      if (boutiqueSlug === "unknown") return;
      const saved = localStorage.getItem("zennshop_cart");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed.boutiqueSlug === boutiqueSlug &&
          Array.isArray(parsed.lines)
        ) {
          setLines(parsed.lines);
        } else if (parsed.boutiqueSlug !== boutiqueSlug) {
          localStorage.removeItem("zennshop_cart");
        }
      }
    } catch {}
    setIsLoaded(true);
  }, [boutiqueSlug]);

  // Save cart to local storage on changes
  useEffect(() => {
    if (boutiqueSlug !== "unknown" && isLoaded) {
      localStorage.setItem(
        "zennshop_cart",
        JSON.stringify({ boutiqueSlug, lines })
      );
    }
  }, [lines, boutiqueSlug, isLoaded]);

  const add = useCallback(
    (
      product: Product,
      variant?: ProductVariant,
      negotiatedPrice?: number,
      conversationId?: string
    ) => {
      const chosen = variant ?? defaultVariant(product);
      setLines((prev) => {
        const key = lineKey(product.id, chosen);
        const existing = prev.find((l) => l.key === key);
        if (existing) {
          return prev.map((l) =>
            l.key === key ? { ...l, qty: l.qty + 1 } : l
          );
        }
        return [
          ...prev,
          {
            key,
            product,
            variant: chosen,
            qty: 1,
            negotiatedPrice,
            conversationId,
          },
        ];
      });
    },
    []
  );

  const remove = useCallback((key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    if (qty < 1) return;
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, qty } : l))
    );
  }, []);

  const clear = useCallback(() => {
    setLines([]);
    setDeliveryPackIdState(null);
    setIsManualOverride(false);
    setLocationCtx({});
  }, []);

  const openCart = useCallback(() => {
    setInitialStep("cart");
    setIsOpen(true);
  }, []);

  const openCartAtCheckout = useCallback(() => {
    setInitialStep("checkout");
    setIsOpen(true);
  }, []);

  const closeCart = useCallback(() => setIsOpen(false), []);

  const { count, subtotal } = useMemo(
    () => ({
      count: lines.reduce((sum, l) => sum + l.qty, 0),
      subtotal: lines.reduce(
        (sum, l) =>
          sum +
          (l.negotiatedPrice ?? productPrice(config, l.product).current) *
            l.qty,
        0
      ),
    }),
    [lines, config]
  );

  const setDeliveryPackId = useCallback(
    (id: string | null) => {
      if (!id) {
        setDeliveryPackIdState(null);
        setIsManualOverride(false);
        return;
      }
      const targetPack = config.deliveryPacks.find((p) => p.id === id);
      if (targetPack && !isPackEligible(targetPack, subtotal).eligible) {
        // Interdit de forcer un pack gratuit si le seuil d'achat n'est pas atteint
        return;
      }
      setDeliveryPackIdState(id);
      // Si l'utilisateur choisit manuellement un pack payant (ex: Express/Premium), on garde son choix
      setIsManualOverride(Boolean(targetPack && targetPack.price > 0));
    },
    [config.deliveryPacks, subtotal]
  );

  // Sélection automatique intelligente selon le sous-total et les offres de la boutique
  const deliveryPack = useMemo(() => {
    if (lines.length === 0) return null;
    return resolveAutoDeliveryPack(
      config.deliveryPacks,
      subtotal,
      deliveryPackId,
      isManualOverride
    );
  }, [
    lines.length,
    config.deliveryPacks,
    subtotal,
    deliveryPackId,
    isManualOverride,
  ]);

  // Tarif de livraison calculé intelligemment (0 si seuil gratuit atteint, dynamique selon lieu si Standard, fixe si Express)
  const deliveryFee = useMemo(() => {
    if (lines.length === 0 || !deliveryPack) return 0;
    return calculateLocationDeliveryFee({
      pack: deliveryPack,
      subtotal,
      originCity: config.city,
      destinationCommune: locationCtx.destinationCommune,
      deliveryMode: locationCtx.deliveryMode,
      backendQuoteFee: locationCtx.backendQuoteFee,
    });
  }, [
    lines.length,
    deliveryPack,
    subtotal,
    config.city,
    locationCtx.destinationCommune,
    locationCtx.deliveryMode,
    locationCtx.backendQuoteFee,
  ]);

  const setDeliveryLocation = useCallback((commune: string) => {
    setLocationCtx((prev) => ({
      ...prev,
      destinationCommune: commune,
    }));
  }, []);

  const total = subtotal + deliveryFee;

  const value = useMemo(
    () => ({
      lines,
      isOpen,
      add,
      remove,
      setQty,
      clear,
      openCart,
      openCartAtCheckout,
      closeCart,
      initialStep,
      count,
      subtotal,
      deliveryPacks: config.deliveryPacks,
      deliveryPack,
      setDeliveryPackId,
      setDeliveryLocationContext: setLocationCtx,
      deliveryLocation: locationCtx,
      setDeliveryLocation,
      deliveryFee,
      total,
    }),
    [
      lines,
      isOpen,
      add,
      remove,
      setQty,
      clear,
      openCart,
      openCartAtCheckout,
      closeCart,
      initialStep,
      count,
      subtotal,
      config.deliveryPacks,
      deliveryPack,
      setDeliveryPackId,
      locationCtx,
      setDeliveryLocation,
      deliveryFee,
      total,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart doit être utilisé dans <CartProvider>");
  return ctx;
}
