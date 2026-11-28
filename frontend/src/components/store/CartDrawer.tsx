"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useCart } from "./CartProvider";
import { DeliverySelector } from "./DeliverySelector";
import { BeninAddressForm } from "@/components/delivery/BeninAddressForm";
import {
  deliveryApi,
  type DeliveryModeType,
  type StructuredBeninAddressInput,
} from "@/lib/delivery-api";
import { formatPrice } from "@/constants/store";
import { productPrice } from "@/lib/shopConfig";
import { useShopConfig } from "@/lib/useShopConfig";
import {
  payCustomerOrder,
  placeCustomerOrder,
  type OrderRecord,
} from "@/lib/customerStore";
import { useCatalogueStore } from "@/lib/useCatalogueStore";
import { useCustomerStore } from "@/lib/useCustomerStore";
import { getSessionUser } from "@/lib/api/session";
import { ordersApi, usersApi } from "@/lib/api";
import { getAcceptancePayload } from "@/lib/legal/documents";
import { cn } from "@/lib/utils";
import type { PaymentMethod } from "@/types/dashboard";
import AssetImage from "@/components/ui/AssetImage";
import {
  IconCart,
  IconCheck,
  IconChevronLeft,
  IconClose,
  IconLock,
  IconMinus,
  IconPlus,
  IconShield,
  IconTruck,
} from "./icons";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

type Step = "cart" | "checkout" | "payment" | "processing" | "done";

/**
 * Moyens de paiement proposés à l'étape 2 — le commerce est 100 % géré sur
 * la plateforme (Mobile Money, PayDunya ou Carte bancaire).
 */
const PAYMENT_OPTIONS: { id: PaymentMethod; label: string; hint: string }[] = [
  {
    id: "MOBILE_MONEY",
    label: "Mobile Money",
    hint: "MTN MoMo, Moov Money, Celtiis Cash…",
  },
  {
    id: "PAYDUNYA",
    label: "PayDunya",
    hint: "Passerelle instantanée sécurisée Bénin…",
  },
  {
    id: "CARD",
    label: "Carte bancaire",
    hint: "Visa, Mastercard…",
  },
];

/** Étapes affichées pendant la confirmation du paiement (simulation UI) */
const PAYMENT_STAGES = [
  "Envoi de la demande de paiement…",
  "En attente de la confirmation du fournisseur…",
  "Paiement confirmé ✓",
] as const;

export default function CartDrawer() {
  const {
    lines,
    isOpen,
    closeCart,
    remove,
    setQty,
    subtotal,
    deliveryPack,
    deliveryFee,
    deliveryLocation,
    setDeliveryLocationContext,
    total,
    clear,
    initialStep,
  } = useCart();
  const config = useShopConfig();
  const customer = useCustomerStore();
  const catalogue = useCatalogueStore();
  const sessionUser = getSessionUser();

  const [step, setStep] = useState<Step>("cart");
  const [deliveryError, setDeliveryError] = useState(false);
  const [customerName, setCustomerName] = useState(
    sessionUser?.name || customer.profile?.name || ""
  );
  const [customerAddress, setCustomerAddress] = useState(
    customer.profile?.defaultAddress || ""
  );
  const [customerCity, setCustomerCity] = useState(
    customer.profile?.defaultCity || ""
  );
  const [saveDefaults, setSaveDefaults] = useState(false);
  const [customerPhone, setCustomerPhone] = useState(
    sessionUser?.phone || customer.profile?.phone || ""
  );
  const [customerEmail, setCustomerEmail] = useState(
    sessionUser?.email || ""
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    (customer.profile?.defaultPaymentMethod as PaymentMethod) || "MOBILE_MONEY"
  );
  const [pointsToUse, setPointsToUse] = useState(0);
  const [placing, setPlacing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [structuredBeninAddress, setStructuredBeninAddress] =
    useState<StructuredBeninAddressInput | null>(null);
  const [showDetailedAddress, setShowDetailedAddress] = useState(false);
  const [selectedDeliveryMode, setSelectedDeliveryMode] =
    useState<DeliveryModeType>("HOME");
  const [selectedStationId, setSelectedStationId] = useState<
    string | undefined
  >(undefined);

  // Infos de paiement selon le moyen choisi
  const [mobileMoneyNumber, setMobileMoneyNumber] = useState("");
  const [useAccountNumber, setUseAccountNumber] = useState(true);
  const [cgvAccepted, setCgvAccepted] = useState(false);

  // Progression de la confirmation de paiement (états animés)
  const [paymentStage, setPaymentStage] = useState(0);
  const stageTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** Clé d'idempotence UUID générée à chaque ouverture du checkout */
  const checkoutKeyRef = useRef<string>("");

  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (!isOpen || prevOpenRef.current) return;
    prevOpenRef.current = true;
    checkoutKeyRef.current = crypto.randomUUID();
    setStep(initialStep);
    setDeliveryError(false);
    setPlacing(false);
    setPlacedOrder(null);
    setOrderError(null);
    setCustomerName(sessionUser?.name ?? customer.profile?.name ?? "");
    setCustomerPhone(sessionUser?.phone ?? customer.profile?.phone ?? "");
    if (customer.profile?.defaultAddress)
      setCustomerAddress(customer.profile.defaultAddress);
    if (customer.profile?.defaultCity)
      setCustomerCity(customer.profile.defaultCity);
    setPaymentMethod("MOBILE_MONEY");
    setMobileMoneyNumber("");
    setUseAccountNumber(true);
    setCgvAccepted(false);
    setPaymentStage(0);
  }, [isOpen, customer.profile, sessionUser, initialStep]);

  useEffect(() => {
    if (isOpen) return;
    prevOpenRef.current = false;
  }, [isOpen]);

  // Bloque le scroll du body quand le panier est ouvert + fermeture sur Échap
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, closeCart]);

  // Nettoie les timers de la simulation de paiement à la fermeture
  useEffect(() => {
    if (isOpen) return;
    stageTimersRef.current.forEach(clearTimeout);
    stageTimersRef.current = [];
  }, [isOpen]);

  // Vérification automatique au retour de PayDunya Checkout (?token=... dans l'URL)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    const paydunyaOrderId = params.get("paydunya_order") ?? undefined;
    if (!token) return;

    void ordersApi
      .confirmPayDunyaTransaction(token, paydunyaOrderId)
      .then(() => {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("token");
        cleanUrl.searchParams.delete("paydunya_order");
        window.history.replaceState({}, "", cleanUrl.toString());
      })
      .catch(() => {});
  }, []);

  // Prix remisés par ligne pour le récapitulatif
  const linePrices = useMemo(
    () =>
      lines.map((l) => ({
        line: l,
        unit: l.negotiatedPrice ?? productPrice(config, l.product).current,
      })),
    [lines, config]
  );

  // Numéro du compte client (pré-rempli au paiement Mobile Money)
  const accountPhone = useMemo(
    () => sessionUser?.phone ?? customer.profile?.phone ?? "",
    [sessionUser, customer.profile]
  );

  const goCheckout = () => {
    goToPaymentStep();
  };

  /**
   * Étape 1 → Étape 2 : Valide le mode de livraison & le téléphone client,
   * puis passe directement à l'étape de paiement (aucun écran intermédiaire).
   */
  const goToPaymentStep = () => {
    if (placing) return;
    if (!deliveryPack) {
      setDeliveryError(true);
      return;
    }
    setDeliveryError(false);
    if (!customerPhone.trim()) {
      setOrderError(
        "Merci de renseigner votre numéro de téléphone pour confirmer la commande."
      );
      return;
    }
    setOrderError(null);
    setStep("payment");
  };

  /** Valide les infos de paiement propres au moyen choisi */
  const validatePayment = (): string | null => {
    if (!cgvAccepted) {
      return "Veuillez accepter les Conditions Générales de Vente et les politiques applicables pour finaliser votre commande.";
    }
    if (paymentMethod === "MOBILE_MONEY") {
      const number =
        useAccountNumber && accountPhone ? accountPhone : mobileMoneyNumber;
      if (!number.trim()) {
        return "Merci de renseigner votre numéro Mobile Money.";
      }
    }
    return null;
  };

  /**
   * Étape 2 : Crée la commande (si pas encore créée) avec le moyen de paiement
   * choisi, puis lance la confirmation du paiement.
   */
  const runPayment = async () => {
    if (placing) return;
    const validationError = validatePayment();
    if (validationError) {
      setOrderError(validationError);
      return;
    }
    setOrderError(null);
    setPlacing(true);

    let currentOrder = placedOrder;

    // Création de la commande si elle n'existe pas encore
    if (!currentOrder) {
      const snapshotLines = lines;
      const snapshotDelivery = deliveryPack;

      const items = snapshotLines.map(({ product, variant, qty }) => ({
        productId: product.id,
        variantId:
          variant?.id && variant.id !== "defaut" ? variant.id : undefined,
        quantity: qty,
        name: product.name,
        variantLabel:
          variant?.id && variant.id !== "defaut" ? variant.label : undefined,
        unitPrice: productPrice(config, product).current,
      }));

      try {
        if (sessionUser && saveDefaults) {
          try {
            await usersApi.update({
              defaultAddress: customerAddress.trim() || undefined,
              defaultCity: customerCity.trim() || undefined,
              defaultPaymentMethod: paymentMethod,
            });
          } catch (e) {
            console.error("Failed to save defaults", e);
          }
        }
        currentOrder = await placeCustomerOrder({
          conversationId: snapshotLines[0]?.conversationId,
          boutiqueId: catalogue.boutiqueId,
          items,
          deliveryName: snapshotDelivery?.name ?? "Standard",
          deliveryPrice: deliveryFee,
          customerName: customerName.trim() || "Client",
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim() || undefined,
          pointsToUse: sessionUser && pointsToUse > 0 ? pointsToUse : undefined,
          address: customerAddress.trim() || undefined,
          city: customerCity.trim() || undefined,
          paymentMethod,
          idempotencyKey: checkoutKeyRef.current
            ? `order-${checkoutKeyRef.current}`
            : undefined,
          acceptedLegalDocs: getAcceptancePayload([
            "cgv",
            "livraison",
            "remboursements",
            "annulation",
            "protection-transactions",
          ]),
        });
        setPlacedOrder(currentOrder);
        if (currentOrder?.id && structuredBeninAddress) {
          void deliveryApi
            .createShipmentFromOrder({
              orderId: currentOrder.id,
              deliveryMode: selectedDeliveryMode,
              destinationAddress: structuredBeninAddress,
              destinationStationId: selectedStationId,
              guestCheckoutToken: currentOrder.guestCheckoutToken,
            })
            .catch(() => {});
        }
      } catch (err) {
        setPlacing(false);
        setOrderError(
          err instanceof Error
            ? err.message
            : "Commande impossible pour le moment."
        );
        return;
      }
    }

    if (!currentOrder) {
      setPlacing(false);
      return;
    }

    const activeOrder = currentOrder;
    const isOfflineMockOrder = activeOrder.id.startsWith("ord-");

    // Commande réelle côté backend : TOUS les paiements (Mobile Money, Carte, PayDunya)
    // créent une facture PayDunya Checkout (Sandbox ou Live) et redirigent vers PayDunya.
    if (!isOfflineMockOrder) {
      try {
        const effectivePhone =
          paymentMethod === "MOBILE_MONEY"
            ? (useAccountNumber && accountPhone
                ? accountPhone
                : mobileMoneyNumber
              ).trim() || customerPhone.trim()
            : customerPhone.trim();
        const callbackUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}/checkout/success?paydunya_order=${encodeURIComponent(activeOrder.id)}&boutique=${encodeURIComponent(catalogue.boutiqueId ?? "")}`
            : undefined;
        const res = await ordersApi.createPayDunyaTransaction(
          {
            orderId: activeOrder.id,
            customerName: customerName.trim() || "Client",
            customerEmail: customerEmail.trim() || undefined,
            customerPhone: effectivePhone,
            callbackUrl,
          },
          checkoutKeyRef.current
            ? `paydunya-${checkoutKeyRef.current}`
            : undefined
        );

        // Redirection vers le guichet officiel PayDunya (Sandbox ou Live)
        if (res.checkoutUrl && typeof window !== "undefined") {
          window.location.href = res.checkoutUrl;
          return;
        }

        setPlacedOrder({
          ...activeOrder,
          status: "paid",
          paymentRef: res.token || res.transactionId,
        });
        clear();
        setPlacing(false);
        setStep("done");
        return;
      } catch (err) {
        setPlacing(false);
        setOrderError(
          err instanceof Error
            ? err.message
            : "Impossible d'initialiser le paiement PayDunya."
        );
        return;
      }
    }

    // Repli local uniquement pour les tests unitaires hors-ligne (Vitest sans backend)
    setStep("processing");
    setPaymentStage(0);
    PAYMENT_STAGES.forEach((_, index) => {
      const timer = setTimeout(() => setPaymentStage(index), index * 1100);
      stageTimersRef.current.push(timer);
    });
    const doneTimer = setTimeout(() => {
      void (async () => {
        try {
          const paid = await payCustomerOrder(
            catalogue.boutiqueId,
            activeOrder.id,
            {
              phone: customerPhone.trim() || undefined,
              transactionRef: `PAY-${Date.now().toString(36).toUpperCase()}`,
            }
          );
          setPlacedOrder(paid);
          clear();
          setPlacing(false);
          setStep("done");
        } catch (err) {
          setPlacing(false);
          setOrderError(
            err instanceof Error
              ? err.message
              : "Le paiement n'a pas pu être confirmé. Réessayez."
          );
          setStep("payment");
        }
      })();
    }, PAYMENT_STAGES.length * 1100 + 300);
    stageTimersRef.current.push(doneTimer);
  };

  const closeAndReset = () => {
    clear();
    closeCart();
    setStep("cart");
    setPlacedOrder(null);
  };

  const backToCart = () => {
    setStep("cart");
    setOrderError(null);
  };

  // Si le panier est vide sans commande en cours et qu'on est sur les étapes de checkout, repli sur le panier
  useEffect(() => {
    if (lines.length === 0 && !placedOrder && (step === "checkout" || step === "payment")) {
      setStep("cart");
    }
  }, [lines.length, placedOrder, step]);

  const effectiveAmount =
    placedOrder && Number(placedOrder.total) > 0
      ? Number(placedOrder.total)
      : Math.max(0, total - pointsToUse);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[70]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Fermer le panier"
            className="absolute inset-0 h-full w-full cursor-default bg-midnight-950/45 backdrop-blur-sm"
            onClick={closeCart}
          />

          {/* Drawer — mobile plein écran, desktop tiroir latéral droit */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={
              step === "cart"
                ? "Votre panier"
                : step === "processing"
                  ? "Paiement en cours"
                  : "Finalisation de la commande"
            }
            className="absolute inset-0 flex h-full w-full flex-col overflow-x-hidden bg-white shadow-2xl sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[540px] md:w-[600px] sm:rounded-l-3xl"
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-midnight-950/10 px-6 py-4">
              <div className="flex items-center gap-3">
                {step === "payment" && (
                  <button
                    type="button"
                    onClick={backToCart}
                    disabled={placing}
                    aria-label="Retour au panier"
                    className="flex h-10 w-10 items-center justify-center rounded-full text-midnight-950/70 transition-colors hover:bg-midnight-950/8 hover:text-midnight-950 disabled:opacity-40 cursor-pointer"
                  >
                    <IconChevronLeft className="h-5 w-5" />
                  </button>
                )}
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-midnight-950">
                    {step === "payment"
                      ? "Paiement sécurisé"
                      : step === "processing"
                        ? "Confirmation du paiement"
                        : step === "done"
                          ? "Paiement confirmé"
                          : "Votre panier & livraison"}
                  </h2>
                  {step !== "done" && (
                    <p className="mt-0.5 text-sm font-medium text-midnight-950/65">
                      {step === "payment"
                        ? "Étape 2 sur 2 · Finalisez votre paiement"
                        : step === "processing"
                          ? "Veuillez patienter, ne fermez pas cette page"
                          : `Étape 1 sur 2 · ${config.name} (${config.city})`}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Fermer"
                className="flex h-10 w-10 items-center justify-center rounded-full text-midnight-950/70 transition-colors hover:bg-midnight-950/8 hover:text-midnight-950"
              >
                <IconClose className="h-5 w-5" />
              </button>
            </div>

            {/* Barre de progression 2 étapes directes (Panier & Livraison → Paiement) */}
            {(step === "cart" || step === "checkout" || step === "payment") && lines.length > 0 && (
              <div className="grid grid-cols-2 gap-3 border-b border-midnight-950/10 bg-ivory-50/80 px-6 py-3">
                <button
                  type="button"
                  onClick={() => !placing && backToCart()}
                  disabled={placing}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition cursor-pointer",
                    step !== "payment"
                      ? "bg-midnight-950 text-white shadow-sm"
                      : "bg-white text-midnight-950 border border-midnight-950/15 hover:border-gold-400"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      step !== "payment"
                        ? "bg-gold-400 text-midnight-950"
                        : "bg-emerald-500 text-white"
                    )}
                  >
                    {step === "payment" ? (
                      <IconCheck className="h-3.5 w-3.5" />
                    ) : (
                      "1"
                    )}
                  </span>
                  <div className="min-w-0">
                    <span className="block text-sm font-bold leading-tight">
                      1. Panier & Livraison
                    </span>
                    <span
                      className={cn(
                        "block truncate text-xs",
                        step !== "payment"
                          ? "text-white/75"
                          : "text-midnight-950/65"
                      )}
                    >
                      Localisation & Coordonnées
                    </span>
                  </div>
                </button>

                <div
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition",
                    step === "payment"
                      ? "bg-midnight-950 text-white shadow-sm"
                      : "bg-white/60 text-midnight-950/50 border border-midnight-950/10"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      step === "payment"
                        ? "bg-gold-400 text-midnight-950"
                        : "bg-midnight-950/10 text-midnight-950/60"
                    )}
                  >
                    2
                  </span>
                  <div className="min-w-0">
                    <span className="block text-sm font-bold leading-tight">
                      2. Paiement
                    </span>
                    <span
                      className={cn(
                        "block truncate text-xs",
                        step === "payment"
                          ? "text-white/75"
                          : "text-midnight-950/50"
                      )}
                    >
                      Mobile Money ou Carte
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* ——— Étape 1 : Panier, Localisation directe & Coordonnées ——— */}
            {(step === "cart" || step === "checkout") && lines.length === 0 && (
              <EmptyCart closeCart={closeCart} />
            )}

            {(step === "cart" || step === "checkout") && lines.length > 0 && (
              <>
                <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                  {/* 1. Liste des articles */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wider text-midnight-950/70">
                        Articles ({lines.reduce((acc, l) => acc + l.qty, 0)})
                      </p>
                      <span className="text-xs font-semibold text-midnight-950/60">
                        Boutique : {config.name}
                      </span>
                    </div>

                    <ul className="space-y-3">
                      {lines.map(({ key, product, variant, qty }) => {
                        const unit = productPrice(config, product).current;
                        return (
                          <li
                            key={key}
                            className="flex gap-4 rounded-2xl border border-midnight-950/10 bg-ivory-50/60 p-3.5"
                          >
                            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-midnight-950">
                              <AssetImage
                                src={product.image}
                                alt={product.name}
                                sizes="80px"
                                label={product.name}
                              />
                            </div>
                            <div className="flex flex-1 flex-col justify-between py-0.5">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-xs font-semibold uppercase tracking-wider text-gold-700">
                                    {product.category}
                                  </p>
                                  <h3 className="font-display text-base font-bold text-midnight-950">
                                    {product.name}
                                  </h3>
                                  {variant && (
                                    <p className="mt-0.5 text-sm text-midnight-950/65">
                                      {variant.label}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => remove(key)}
                                  aria-label={`Retirer ${product.name}`}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-midnight-950/50 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                >
                                  <IconClose className="h-4 w-4" />
                                </button>
                              </div>
                              <div className="mt-2.5 flex items-center justify-between gap-2">
                                <div className="flex items-center rounded-xl border border-midnight-950/15 bg-white">
                                  <button
                                    type="button"
                                    onClick={() => setQty(key, qty - 1)}
                                    aria-label="Diminuer la quantité"
                                    className="flex h-9 w-9 items-center justify-center rounded-l-xl text-midnight-950/75 transition-colors hover:bg-ivory-50 hover:text-midnight-950 cursor-pointer"
                                  >
                                    <IconMinus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="w-8 text-center text-sm font-bold text-midnight-950">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setQty(key, qty + 1)}
                                    aria-label="Augmenter la quantité"
                                    className="flex h-9 w-9 items-center justify-center rounded-r-xl text-midnight-950/75 transition-colors hover:bg-ivory-50 hover:text-midnight-950 cursor-pointer"
                                  >
                                    <IconPlus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="text-right">
                                  {unit !== product.price && (
                                    <p className="text-xs text-midnight-950/45 line-through">
                                      {formatPrice(product.price * qty)}
                                    </p>
                                  )}
                                  <p className="text-base font-bold text-gold-700">
                                    {formatPrice(unit * qty)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* 2. Mode & Localisation de livraison directe */}
                  <div className="rounded-2xl border border-midnight-950/12 bg-ivory-50/50 p-4">
                    <DeliverySelector error={deliveryError} />
                  </div>

                  {/* 3. Coordonnées de livraison */}
                  <div className="rounded-2xl border border-midnight-950/12 bg-ivory-50/50 p-4 space-y-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-midnight-950/75">
                        Vos coordonnées de livraison
                      </p>
                      <p className="text-xs text-midnight-950/60 mt-0.5">
                        Le numéro sert à la livraison et au débit Mobile Money si sélectionné.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="cart-phone"
                          className="mb-1 block text-xs font-bold text-midnight-950"
                        >
                          Votre téléphone <span className="text-terracotta">*</span>
                        </label>
                        <input
                          id="cart-phone"
                          type="tel"
                          required
                          value={customerPhone}
                          onChange={(e) => {
                            setCustomerPhone(e.target.value);
                            if (orderError) setOrderError(null);
                          }}
                          placeholder="Ex. : +229 01 00 00 00 00"
                          aria-label="Votre téléphone"
                          className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-midnight-950/45 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="cart-name"
                          className="mb-1 block text-xs font-bold text-midnight-950"
                        >
                          Votre nom
                        </label>
                        <input
                          id="cart-name"
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Ex. : Aminata K."
                          aria-label="Votre nom"
                          className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-midnight-950/45 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="cart-email"
                        className="mb-1 block text-xs font-bold text-midnight-950"
                      >
                        Votre e-mail (recommandé pour le reçu PDF)
                      </label>
                      <input
                        id="cart-email"
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="Ex. : aminata@exemple.com"
                        aria-label="Votre e-mail"
                        className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-midnight-950/45 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cart-address"
                        className="mb-1 block text-xs font-bold text-midnight-950"
                      >
                        Quartier & repère de livraison
                      </label>
                      <input
                        id="cart-address"
                        type="text"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder="Ex. : Quartier Haie Vive, von face pharmacie..."
                        aria-label="Quartier & repère de livraison"
                        className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-midnight-950/45 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
                      />
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowDetailedAddress(!showDetailedAddress)}
                        className="text-xs font-bold text-gold-700 underline hover:text-midnight-950 transition cursor-pointer"
                      >
                        {showDetailedAddress
                          ? "▲ Masquer les options d'adresse détaillée"
                          : "▼ Préciser point relais / arrondissement / GPS (optionnel)"}
                      </button>
                      {showDetailedAddress && (
                        <div className="mt-3 pt-3 border-t border-midnight-950/10">
                          <BeninAddressForm
                            boutiqueId={catalogue.boutiqueId}
                            contactPhone={customerPhone || "+22900000000"}
                            recipientName={customerName || "Client"}
                            selectedPackPrice={deliveryFee}
                            initialCommune={
                              deliveryLocation?.destinationCommune || customerCity || "Cotonou"
                            }
                            onChange={({
                              structuredAddress,
                              deliveryMode,
                              destinationStationId,
                              formattedAddressSummary,
                              quote,
                            }) => {
                              setStructuredBeninAddress(structuredAddress);
                              setSelectedDeliveryMode(deliveryMode);
                              setSelectedStationId(destinationStationId);
                              setCustomerCity(structuredAddress.commune);
                              if (formattedAddressSummary) {
                                setCustomerAddress(formattedAddressSummary);
                              }
                              setDeliveryLocationContext({
                                destinationCommune: structuredAddress.commune,
                                deliveryMode,
                                backendQuoteFee: quote?.chargedToBuyerFcfa,
                              });
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {sessionUser && (sessionUser.pointsBalance ?? 0) > 0 && subtotal > 0 && (
                      <div className="rounded-xl border border-gold-soft bg-gold-wash/60 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-midnight-950">
                            Points fidélité disponibles : {(sessionUser.pointsBalance ?? 0).toLocaleString("fr-FR")} pts
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const maxUsable = Math.min(
                                sessionUser.pointsBalance ?? 0,
                                Math.max(0, Math.floor(subtotal) - 100),
                              );
                              setPointsToUse((prev) => (prev > 0 ? 0 : maxUsable));
                            }}
                            className="rounded-lg border border-midnight-950/15 bg-white px-2.5 py-1 text-xs font-semibold text-midnight-950 hover:border-gold-400 cursor-pointer"
                          >
                            {pointsToUse > 0 ? "Retirer" : "Utiliser"}
                          </button>
                        </div>
                        {pointsToUse > 0 && (
                          <p className="text-xs text-emerald-700 font-medium">
                            Réduction appliquée : −{formatPrice(pointsToUse)}
                          </p>
                        )}
                      </div>
                    )}

                    {sessionUser && (
                      <label className="flex items-center gap-2 pt-1 cursor-pointer">
                        <input
                          id="save-defaults"
                          type="checkbox"
                          checked={saveDefaults}
                          onChange={(e) => setSaveDefaults(e.target.checked)}
                          className="h-4 w-4 rounded border-midnight-950/25 text-gold-500 focus:ring-gold-400"
                        />
                        <span className="text-xs font-medium text-midnight-950/80">
                          Sauvegarder ces coordonnées pour mes prochains achats
                        </span>
                      </label>
                    )}
                  </div>
                </div>

                {/* Footer : Totaux en temps réel + Passer directement au paiement */}
                <div className="border-t border-midnight-950/10 px-6 py-4 bg-white">
                  {orderError && (
                    <p
                      role="alert"
                      className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-600"
                    >
                      {orderError}
                    </p>
                  )}

                  <div className="space-y-1.5 border-b border-midnight-950/10 pb-3 text-sm">
                    <div className="flex items-center justify-between text-midnight-950/75">
                      <span>Sous-total</span>
                      <span className="font-semibold text-midnight-950">
                        {formatPrice(subtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-midnight-950/75">
                      <span>
                        Livraison ({deliveryLocation?.destinationCommune || config.city || "Locale"})
                      </span>
                      <span className="font-semibold text-midnight-950">
                        {deliveryPack
                          ? deliveryFee === 0
                            ? "Gratuite 🎉"
                            : formatPrice(deliveryFee)
                          : "À choisir"}
                      </span>
                    </div>
                    {sessionUser && pointsToUse > 0 && (
                      <div className="flex items-center justify-between text-emerald-700">
                        <span>Points fidélité</span>
                        <span className="font-semibold">−{formatPrice(pointsToUse)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-base font-bold text-midnight-950">Total</span>
                      <span className="font-display text-2xl font-bold text-midnight-950">
                        {formatPrice(effectiveAmount)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={goToPaymentStep}
                    className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-midnight-950 px-6 py-3.5 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-midnight-800 hover:shadow-lg cursor-pointer"
                  >
                    <span>Continuer vers le paiement</span>
                    <span className="font-bold text-gold-300">· {formatPrice(effectiveAmount)}</span>
                  </button>

                  <p className="mt-2.5 flex items-center justify-center gap-4 text-xs font-medium text-midnight-950/65">
                    <span className="inline-flex items-center gap-1.5">
                      <IconTruck className="h-4 w-4 text-gold-600" />
                      {config.deliveryShortLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <IconLock className="h-4 w-4 text-gold-600" />
                      Paiement sécurisé en ligne
                    </span>
                  </p>
                </div>
              </>
            )}

            {/* ——— ÉTAPE 2 SUR 2 : Finaliser le paiement ——— */}
            {step === "payment" && (
              <PaymentStep
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                amount={effectiveAmount}
                customerPhone={customerPhone}
                addressSummary={customerAddress || deliveryLocation?.destinationCommune || customerCity || "Cotonou"}
                accountPhone={accountPhone}
                useAccountNumber={useAccountNumber}
                setUseAccountNumber={setUseAccountNumber}
                mobileMoneyNumber={mobileMoneyNumber}
                setMobileMoneyNumber={setMobileMoneyNumber}
                cgvAccepted={cgvAccepted}
                setCgvAccepted={setCgvAccepted}
                orderError={orderError}
                placing={placing}
                onPay={() => void runPayment()}
                onBack={backToCart}
              />
            )}

            {/* ——— Étape confirmation du paiement (états animés) ——— */}
            {step === "processing" && placedOrder && (
              <ProcessingView stage={paymentStage} amount={placedOrder.total} />
            )}

            {/* ——— Étape confirmation finale ——— */}
            {step === "done" && placedOrder && (
              <DoneView
                order={placedOrder}
                boutiqueId={catalogue.boutiqueId}
                onContinue={closeAndReset}
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ————————————————————————————————————————————————
 * Étape 2 : Choix du moyen de paiement + Validation
 * ———————————————————————————————————————————————— */

function PaymentStep({
  paymentMethod,
  setPaymentMethod,
  amount,
  customerPhone,
  addressSummary,
  accountPhone,
  useAccountNumber,
  setUseAccountNumber,
  mobileMoneyNumber,
  setMobileMoneyNumber,
  cgvAccepted,
  setCgvAccepted,
  orderError,
  placing,
  onPay,
  onBack,
}: {
  paymentMethod: PaymentMethod;
  setPaymentMethod: (m: PaymentMethod) => void;
  amount: number;
  customerPhone: string;
  addressSummary: string;
  accountPhone: string;
  useAccountNumber: boolean;
  setUseAccountNumber: (v: boolean) => void;
  mobileMoneyNumber: string;
  setMobileMoneyNumber: (v: string) => void;
  cgvAccepted: boolean;
  setCgvAccepted: (v: boolean) => void;
  orderError: string | null;
  placing: boolean;
  onPay: () => void;
  onBack: () => void;
}) {
  const [mmOperator, setMmOperator] = useState("MTN Bénin");

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="flex-1 space-y-5 px-6 py-5">
        {/* Montant à payer + rappel de l'adresse choisie à l'étape 1 */}
        <div className="rounded-2xl border border-gold-400/35 bg-gold-400/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gold-700">
                Montant total à payer
              </p>
              <p className="mt-1 font-display text-3xl font-bold text-midnight-950">
                {formatPrice(amount)}
              </p>
            </div>
            <button
              type="button"
              onClick={onBack}
              disabled={placing}
              className="rounded-xl border border-midnight-950/15 bg-white px-3.5 py-2 text-xs font-semibold text-midnight-950 hover:border-gold-400 transition cursor-pointer"
            >
              Modifier panier & adresse
            </button>
          </div>
          <p className="mt-2.5 border-t border-midnight-950/10 pt-2.5 text-sm font-medium text-midnight-950/80">
            📍 Livraison : <span className="font-semibold text-midnight-950">{addressSummary}</span>
          </p>
        </div>

        {/* Sélection du moyen de paiement */}
        <div className="space-y-3">
          <p className="text-sm font-bold text-midnight-950">
            Choisissez votre moyen de paiement
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {PAYMENT_OPTIONS.map((option) => {
              const selected = paymentMethod === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPaymentMethod(option.id)}
                  aria-pressed={selected}
                  className={cn(
                    "flex w-full items-start gap-3.5 rounded-xl border-2 p-4 text-left transition-all duration-200 cursor-pointer",
                    selected
                      ? "border-gold-500 bg-gold-400/15 shadow-sm"
                      : "border-midnight-950/15 bg-white hover:border-gold-400"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                      selected
                        ? "border-gold-500 bg-gold-400"
                        : "border-midnight-950/25 bg-white"
                    )}
                  >
                    {selected && (
                      <IconCheck className="h-3 w-3 text-midnight-950" />
                    )}
                  </span>
                  <span className="flex-1">
                    <span className="block text-base font-bold text-midnight-950">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-sm text-midnight-950/75">
                      {option.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Détails selon le moyen de paiement choisi */}
        {paymentMethod === "MOBILE_MONEY" ? (
          <div className="rounded-2xl border border-midnight-950/15 bg-ivory-50/70 p-4 space-y-4">
            <div>
              <p className="mb-2 text-sm font-semibold text-midnight-950">
                Opérateur Mobile Money
              </p>
              <div className="flex flex-wrap gap-2">
                {["MTN Bénin", "Moov Money", "Celtiis Cash"].map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setMmOperator(op)}
                    className={cn(
                      "rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer",
                      mmOperator === op
                        ? "border-midnight-950 bg-midnight-950 text-gold-300"
                        : "border-midnight-950/20 bg-white text-midnight-950 hover:border-gold-400"
                    )}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="mm-number"
                  className="block text-sm font-semibold text-midnight-950"
                >
                  Numéro Mobile Money
                </label>
                {customerPhone &&
                  !accountPhone &&
                  mobileMoneyNumber !== customerPhone && (
                    <button
                      type="button"
                      onClick={() => setMobileMoneyNumber(customerPhone)}
                      className="text-xs font-semibold text-gold-700 underline hover:text-midnight-950 cursor-pointer"
                    >
                      Utiliser le {customerPhone}
                    </button>
                  )}
              </div>
              <input
                id="mm-number"
                type="tel"
                value={
                  useAccountNumber && accountPhone
                    ? accountPhone
                    : mobileMoneyNumber
                }
                onChange={(e) => setMobileMoneyNumber(e.target.value)}
                disabled={useAccountNumber && Boolean(accountPhone)}
                placeholder="Ex. : +229 01 00 00 00 00"
                className="w-full rounded-xl border border-midnight-950/20 bg-white px-4 py-3 text-base text-midnight-950 placeholder:text-midnight-950/45 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30 disabled:cursor-not-allowed disabled:bg-ivory-50/60"
              />
            </div>

            {accountPhone && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-midnight-950/15 bg-white p-3.5">
                <input
                  type="checkbox"
                  checked={useAccountNumber}
                  onChange={(e) => setUseAccountNumber(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-midnight-950/25 accent-gold-500 cursor-pointer"
                />
                <span className="text-sm leading-relaxed text-midnight-950/80">
                  Payer avec le numéro associé à mon compte{" "}
                  <span className="font-bold text-midnight-950">
                    {accountPhone}
                  </span>
                </span>
              </label>
            )}

            <p className="flex items-start gap-2 text-xs font-medium leading-relaxed text-midnight-950/70">
              <IconShield className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
              Vous recevrez une demande de confirmation sur votre téléphone.
            </p>
          </div>
        ) : paymentMethod === "PAYDUNYA" ? (
          <div className="rounded-2xl border border-midnight-950/15 bg-ivory-50/70 p-4 space-y-3">
            <p className="text-sm font-bold text-midnight-950">
              Passerelle officielle PayDunya Checkout
            </p>
            <p className="text-sm leading-relaxed text-midnight-950/80">
              En cliquant sur{" "}
              <span className="font-bold text-midnight-950">Payer</span>, vous
              serez redirigé vers le guichet sécurisé PayDunya pour régler via
              MTN Bénin, Moov Money, Celtiis Cash ou Carte bancaire.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-midnight-950/15 bg-ivory-50/70 p-4 space-y-2.5">
            <p className="text-sm leading-relaxed text-midnight-950/80">
              Vous allez être redirigé vers la page de paiement sécurisée pour
              renseigner vos informations de carte bancaire (Visa / Mastercard).
            </p>
            <p className="flex items-start gap-2 text-xs font-medium text-midnight-950/70">
              <IconShield className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
              Vos données bancaires sont chiffrées et jamais conservées.
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-midnight-950/10 px-6 py-4">
        <label className="mb-3.5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-midnight-950/12 bg-ivory-50/70 p-3 text-xs leading-relaxed text-midnight-950/80">
          <input
            type="checkbox"
            checked={cgvAccepted}
            onChange={(e) => setCgvAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-midnight-950/25 accent-gold-500"
          />
          <span>
            J&apos;accepte les{" "}
            <Link
              href="/legal/cgv"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-gold-700 underline underline-offset-2 hover:text-midnight-950"
            >
              CGV
            </Link>
            , la{" "}
            <Link
              href="/legal/livraison"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-gold-700 underline underline-offset-2 hover:text-midnight-950"
            >
              politique de livraison
            </Link>
            , les{" "}
            <Link
              href="/legal/remboursements"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-gold-700 underline underline-offset-2 hover:text-midnight-950"
            >
              retours et remboursements
            </Link>{" "}
            et la{" "}
            <Link
              href="/legal/protection-transactions"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-gold-700 underline underline-offset-2 hover:text-midnight-950"
            >
              protection des transactions (48h)
            </Link>
            .
          </span>
        </label>
        {orderError && (
          <p
            role="alert"
            className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600"
          >
            {orderError}
          </p>
        )}
        <button
          type="button"
          onClick={onPay}
          disabled={placing}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-midnight-950 px-6 py-4 text-base font-semibold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-midnight-800 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {placing ? (
            <>
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Traitement en cours…
            </>
          ) : (
            <>
              <IconLock className="h-5 w-5" />
              Payer {formatPrice(amount)}
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onBack}
          disabled={placing}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold text-midnight-950/70 transition-colors hover:text-midnight-950 disabled:opacity-40 cursor-pointer"
        >
          ← Modifier le panier et la livraison
        </button>
      </div>
    </div>
  );
}

/* ————————————————————————————————————————————————
 * Vue états du paiement (simulation UI — la vérité reste le backend)
 * ———————————————————————————————————————————————— */

function ProcessingView({ stage, amount }: { stage: number; amount: number }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-8 py-12 text-center">
      <p className="font-display text-xl font-bold text-midnight-950">
        Paiement de {formatPrice(amount)}
      </p>

      <div className="w-full max-w-xs space-y-4">
        {PAYMENT_STAGES.map((label, index) => {
          const isCurrent = stage === index;
          const isDone = stage > index;
          return (
            <div key={label} className="flex items-center gap-3 text-left">
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300",
                  isDone
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : isCurrent
                      ? "border-gold-400 bg-gold-400/15 text-gold-600"
                      : "border-midnight-950/20 bg-white text-midnight-950/35"
                )}
              >
                {isDone ? (
                  <IconCheck className="h-4 w-4" />
                ) : isCurrent ? (
                  <span className="h-3 w-3 animate-pulse rounded-full bg-gold-500" />
                ) : (
                  <span className="h-2 w-2 rounded-full bg-current" />
                )}
              </span>
              <span
                className={cn(
                  "text-base transition-colors",
                  isDone || isCurrent
                    ? "font-semibold text-midnight-950"
                    : "text-midnight-950/45"
                )}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>

      <p className="flex items-center gap-2 text-sm font-medium text-midnight-950/65">
        <IconShield className="h-4 w-4 text-gold-600" />
        Ne fermez pas cette page : confirmation en cours…
      </p>
    </div>
  );
}

/* ————————————————————————————————————————————————
 * Vue confirmation finale
 * ———————————————————————————————————————————————— */

function DoneView({
  order,
  boutiqueId,
  onContinue,
}: {
  order: OrderRecord;
  boutiqueId: string | null;
  onContinue: () => void;
}) {
  const isPaid = order.status === "paid";

  const discussHref = boutiqueId
    ? `/espace-client/discussions/nouvelle?boutique=${encodeURIComponent(
        boutiqueId
      )}&orderId=${encodeURIComponent(order.id)}&orderReference=${encodeURIComponent(
        order.ref
      )}`
    : null;

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="flex-1 space-y-5 px-6 py-6">
        {/* Confirmation */}
        <div className="flex flex-col items-center gap-2 text-center">
          <span
            className={cn(
              "flex h-16 w-16 items-center justify-center rounded-full",
              isPaid
                ? "bg-emerald-50 text-emerald-600"
                : "bg-amber-50 text-amber-600"
            )}
          >
            <IconCheck className="h-8 w-8" />
          </span>
          <p className="font-display text-xl font-bold text-midnight-950">
            {isPaid ? "Paiement confirmé !" : "Commande enregistrée"}
          </p>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-gold-700">
            R&eacute;f. {order.ref}
          </p>
          <span
            className={cn(
              "mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold",
              isPaid
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            )}
          >
            {order.statusLabel ?? "En attente de paiement"}
          </span>
          {order.paymentRef && (
            <p className="mt-1 font-mono text-xs text-midnight-950/60">
              Transaction {order.paymentRef}
            </p>
          )}
          <p className="mt-2 text-base font-medium text-midnight-950/75">
            {order.items.length} article{order.items.length > 1 ? "s" : ""} ·
            Livraison {order.deliveryName} · {formatPrice(order.total)}
          </p>
          {isPaid && (
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-midnight-950/65">
              La boutique prépare votre commande. Suivez son évolution ou
              échangez directement avec le vendeur.
            </p>
          )}
        </div>

        {/* Détail de la commande */}
        <div className="rounded-2xl border border-midnight-950/12 bg-ivory-50/70 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-gold-700">
            Votre commande
          </p>
          <ul className="mt-2.5 space-y-2">
            {order.items.map((item, i) => (
              <li key={i} className="flex justify-between gap-2 text-base">
                <span className="text-midnight-950/80">
                  {item.qty}× {item.name}
                  {item.variantLabel ? ` (${item.variantLabel})` : ""}
                </span>
                <span className="font-semibold text-midnight-950">
                  {formatPrice(item.unitPrice * item.qty)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-midnight-950/10 pt-2.5 text-base">
            <span className="text-midnight-950/70">Livraison</span>
            <span className="font-semibold text-midnight-950">
              {order.deliveryName} ·{" "}
              {order.deliveryPrice === 0
                ? "Gratuite"
                : formatPrice(order.deliveryPrice)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-base font-bold text-midnight-950">Total</span>
            <span className="font-display text-xl font-bold text-gold-700">
              {formatPrice(order.total)}
            </span>
          </div>
          {order.paymentLabel && (
            <div className="mt-2 flex items-center justify-between border-t border-midnight-950/10 pt-2.5 text-sm">
              <span className="text-midnight-950/70">Paiement</span>
              <span className="font-semibold text-midnight-950">
                {order.paymentLabel}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2.5 border-t border-midnight-950/10 px-6 py-4">
        {discussHref && (
          <Link
            href={discussHref}
            onClick={onContinue}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-6 py-3.5 text-base font-semibold text-midnight-950 transition-all duration-300 hover:-translate-y-0.5 hover:bg-gold-300 cursor-pointer"
          >
            Discuter avec le vendeur
          </Link>
        )}
        <button
          type="button"
          onClick={onContinue}
          className="w-full rounded-xl border border-midnight-950/20 px-6 py-3.5 text-base font-semibold text-midnight-950/80 transition-all duration-300 hover:border-gold-400 hover:text-midnight-950 cursor-pointer"
        >
          Continuer mes achats
        </button>
      </div>
    </div>
  );
}

/* ————————————————————————————————————————————————
 * Panier vide
 * ———————————————————————————————————————————————— */

function EmptyCart({ closeCart }: { closeCart: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gold-400/15 text-gold-600">
        <IconCart className="h-7 w-7" />
      </span>
      <p className="font-display text-xl font-bold text-midnight-950">
        Votre panier est vide
      </p>
      <p className="text-base text-midnight-950/70">
        Parcourez le catalogue et ajoutez un produit pour commander.
      </p>
      <button
        type="button"
        onClick={() => {
          closeCart();
          window.setTimeout(() => {
            document
              .getElementById("produits")
              ?.scrollIntoView({ behavior: "smooth" });
          }, 250);
        }}
        className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gold-400 px-6 py-3.5 text-base font-semibold text-midnight-950 transition-all duration-300 hover:bg-gold-300 hover:-translate-y-0.5 cursor-pointer"
      >
        Voir les produits
      </button>
    </div>
  );
}
