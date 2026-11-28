import type { MetadataRoute } from "next";
import { absoluteUrl, SEO_CONFIG } from "@/lib/seo/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/marketplace",
          "/produit/",
          "/boutique/",
          "/b/",
          "/categorie/",
          "/tarifs",
          "/contact",
          "/livraisons",
        ],
        disallow: [
          "/admin",
          "/espace-vendeur",
          "/espace-client",
          "/mon-compte",
          "/vendeur",
          "/dashboard",
          "/onboarding",
          "/connexion",
          "/inscription",
          "/mot-de-passe-oublie",
          "/checkout",
          "/recu",
          "/verification-recu",
          "/api/",
        ],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: SEO_CONFIG.siteUrl,
  };
}
