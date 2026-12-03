"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { API_BASE_URL } from "@/lib/api/config";
import {
  getSessionId,
  getVisitorId,
  getCampaign,
  rememberDuration,
  shouldRecordVisit,
  takePreviousDuration,
} from "@/lib/traffic";

/**
 * Beacon de trafic — la mesure réelle de la vitrine.
 * ---------------------------------------------------------------------------
 * Le marketplace n'a pas d'écran « trafic » : c'est cette mesure qui alimente
 * les indicateurs d'administration (visiteurs, sessions, pages vues, conversion
 * vers acheteurs).
 *
 * Ce que le client envoie : le chemin demandé, un identifiant de visiteur
 * anonyme, la session, l'appareil, le référent (hôte seul) et le temps passé
 * sur la page précédente. Le serveur rattache la visite à sa boutique, son
 * produit ou son univers.
 *
 * Ce qui n'est JAMAIS envoyé : d'IP, de cookie tiers, de donnée personnelle.
 */

/** Les pages mesurées : le parcours d'achat public. */
const MEASURED_PREFIXES = [
  "/marketplace",
  "/categorie",
  "/produit",
  "/boutique",
  "/recherche",
  "/feed",
  "/checkout",
];

function isMeasured(pathname: string): boolean {
  if (pathname === "/") return true;
  return MEASURED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function detectDevice(): string {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua)) return "tablet";
  if (/Mobi|Android|iPhone/i.test(ua)) return "mobile";
  return "desktop";
}

/** Référent : on ne garde que l'hôte, jamais l'URL complète. */
function detectReferrer(): string {
  if (typeof document === "undefined" || !document.referrer) return "direct";
  try {
    const url = new URL(document.referrer);
    if (url.hostname === window.location.hostname) return "interne";
    return url.hostname.replace(/^www\./, "");
  } catch {
    return "direct";
  }
}

export default function TrafficBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || !isMeasured(pathname)) return;

    const currentPath = `${window.location.pathname}${window.location.search}`;
    if (!shouldRecordVisit(currentPath)) return;

    const visitorId = getVisitorId();
    const sessionId = getSessionId();
    const durationMs = takePreviousDuration();
    const campaign = getCampaign();

    const payload = JSON.stringify({
      path: currentPath,
      visitorId,
      sessionId,
      referrer: detectReferrer(),
      device: detectDevice(),
      durationMs: durationMs ?? undefined,
      utmSource: campaign.source ?? undefined,
      utmMedium: campaign.medium ?? undefined,
      utmCampaign: campaign.campaign ?? undefined,
    });

    const url = `${API_BASE_URL}/traffic/event`;
    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      // sendBeacon survit à la fermeture de l'onglet : c'est le plus fiable.
      navigator.sendBeacon(url, new Blob([payload], { type: "application/json" }));
    } else {
      void fetch(url, {
        method: "POST",
        body: payload,
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        credentials: "include",
      }).catch(() => {
        /* la mesure ne doit jamais perturber la visite */
      });
    }

    // Temps passé sur cette page, transmis à la visite suivante.
    const startedAt = Date.now();
    const flush = () => rememberDuration(Date.now() - startedAt);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [pathname]);

  return null;
}
