import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

const isProd = process.env.NODE_ENV === "production";
const apiOrigin = (() => {
  try {
    const raw = process.env.NEXT_PUBLIC_API_URL?.trim();
    if (raw) return new URL(raw).origin;
  } catch {
    // ignore invalid URL
  }
  return null;
})();

/**
 * Adresses IP « LAN » de cette machine.
 *
 * En développement, le site est aussi accessible via l'adresse réseau
 * (`http://192.168.x.x:3001`). Le navigateur doit alors pouvoir joindre l'API
 * sur le MÊME hôte (`http://192.168.x.x:3000`), sinon la CSP bloque la
 * requête et l'écran affiche « serveur injoignable ».
 *
 * ⚠️ Chrome n'accepte pas les jokers d'octets (`http://192.168.*.*:3000`) :
 * il faut une adresse concrète. On les détecte donc au démarrage.
 */
const lanIpv4 = (() => {
  const found: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) found.push(net.address);
    }
  }
  return found;
})();

const LAN_DEV_SOURCES = !isProd
  ? lanIpv4.flatMap((ip) => [
      `http://${ip}:3000`,
      `ws://${ip}:3000`,
      `http://${ip}:3001`,
    ])
  : [];

/**
 * Cible du relais HTTP `/api/v1` → API.
 *
 * Pourquoi un relais ? Parce que `localhost` ne désigne pas toujours le
 * serveur : ouvert depuis un autre poste, ou via un tunnel, `localhost`
 * désigne la machine du visiteur et l'API devient injoignable (« serveur
 * injoignable »). En passant par l'origine de la page, le navigateur n'a
 * plus jamais besoin de deviner l'hôte du backend : le serveur Next, lui,
 * sait toujours où le trouver.
 */
const apiProxyTarget = (() => {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (raw) {
    try {
      const url = new URL(raw);
      const path = url.pathname.replace(/\/+$/, "");
      return `${url.origin}${path || "/api/v1"}`;
    } catch {
      // URL invalide : on retombe sur le backend local.
    }
  }
  return "http://127.0.0.1:3000/api/v1";
})();

/**
 * Origine WebSocket de l'API (messagerie temps réel).
 * La CSP doit l'autoriser : sans elle, le navigateur bloque la connexion
 * Socket.IO et la messagerie temps réel ne s'ouvre jamais.
 */
const apiWsOrigin = apiOrigin
  ? apiOrigin.replace(/^http:/, "ws:").replace(/^https:/, "wss:")
  : null;

const connectSources = [
  "'self'",
  ...(apiOrigin ? [apiOrigin] : []),
  ...(apiWsOrigin ? [apiWsOrigin] : []),
  ...(!isProd ? ["http://localhost:3000", "http://127.0.0.1:3000", "http://127.0.0.1:3100", "ws://localhost:3000", "ws://127.0.0.1:3000", "ws://127.0.0.1:3100"] : []),
  ...LAN_DEV_SOURCES,
  "https://*.r2.cloudflarestorage.com",
  "https://accounts.google.com",
  "https://graph.facebook.com",
  "https://www.facebook.com",
  "https://app.paydunya.com",
  "https://app.sandbox.paydunya.com",
].join(" ");

const imgSources = [
  "'self'",
  "data:",
  "blob:",
  ...(apiOrigin ? [apiOrigin] : []),
  ...(!isProd ? ["http://localhost:3000", "http://127.0.0.1:3000", "http://127.0.0.1:3100"] : []),
  ...(!isProd ? lanIpv4.map((ip) => `http://${ip}:3000`) : []),
  "https://*.r2.dev",
  "https://*.r2.cloudflarestorage.com",
  "https://lh3.googleusercontent.com",
].join(" ");

// Next.js App Router statique émet des scripts d'hydratation inline ; 'unsafe-eval' est exclu en production.
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://accounts.google.com https://connect.facebook.net`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src ${imgSources}`,
  `connect-src ${connectSources}`,
  "frame-src 'self' https://accounts.google.com https://www.facebook.com https://app.paydunya.com https://app.sandbox.paydunya.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /*
   * Next.js bloque par défaut les ressources de développement (HMR et chunks
   * JS) servies depuis une autre origine que « localhost ». Sans cela, le site
   * ouvert sur l'adresse réseau se charge mais ne s'hydrate pas : la page reste
   * visible mais **aucune requête API ne part**.
   *
   * Le contrôle porte sur le nom d'hôte de l'origine (le port est ignoré) et
   * accepte les jokers (`192.168.*.*`). On autorise donc le loopback, les
   * adresses LAN de cette machine et les plages privées — sans quoi un accès
   * par tunnel ou depuis un autre poste affiche une page morte.
   */
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "::1",
    ...lanIpv4,
    "192.168.*.*",
    "10.*.*.*",
    "172.*.*.*",
    "*.local",
  ],
  /*
   * L'optimiseur d'images Next.js refuse par défaut les qualités hors de sa
   * liste autorisée (400 sur q=85 → placeholder à la place de la photo).
   * On autorise explicitement les qualités utilisées par AssetImage.
   */
  images: {
    qualities: [75, 80, 85, 100],
  },
  async headers() {
    const securityHeaders = [
      { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      // same-origin-allow-popups préserve la compatibilité avec les popups Google OAuth
      { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
      { key: "Cross-Origin-Resource-Policy", value: "same-site" },
      ...(isProd
        ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
        : []),
    ];
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    // Le relais `/api/v1` → API est une commodité de DÉVELOPPEMENT : il
    // permet d'ouvrir le site depuis n'importe quelle origine (localhost,
    // adresse réseau, tunnel) sans deviner l'hôte du backend.
    //
    // En production il n'existe pas : le site et l'API sont deux hôtes
    // distincts derrière le reverse proxy, le navigateur appelle l'API
    // directement (CORS), et le trafic API ne transite pas par Next — un
    // incident du frontend n'interdit pas de vendre.
    if (isProd) return [];
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiProxyTarget}/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/boutique/:slug",
        destination: "/b/:slug",
        permanent: true,
      },
      {
        source: "/dashboard",
        destination: "/vendeur",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
