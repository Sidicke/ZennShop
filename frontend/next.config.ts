import type { NextConfig } from "next";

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

const connectSources = [
  "'self'",
  ...(apiOrigin ? [apiOrigin] : []),
  ...(!isProd ? ["http://localhost:3000", "http://127.0.0.1:3000", "http://127.0.0.1:3100", "ws://localhost:3000", "ws://127.0.0.1:3000", "ws://127.0.0.1:3100"] : []),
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
