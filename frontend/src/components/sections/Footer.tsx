"use client";

import Link from "next/link";
import Container from "@/components/ui/Container";
import { useTranslation } from "@/lib/i18n";
import { PreferenceSelector } from "@/components/shared/PreferenceSelector";
import { ZennShopLogo } from "@/components/brand/ZennShopLogo";

// Canal de contact officiel
const SUPPORT_EMAIL = "contact@zennshop.com";

export default function Footer() {
  const { t } = useTranslation();

  const footerLinks = [
    {
      title: t.footer.platform,
      links: [
        { label: t.navbar.marketplace, href: "/marketplace" },
        { label: t.footer.search, href: "/recherche" },
        { label: "Téléphones et smartphones", href: "/categorie/telephones-et-smartphones" },
        { label: "Informatique", href: "/categorie/informatique" },
        { label: t.navbar.pricing, href: "/tarifs" },
      ],
    },
    {
      title: t.footer.stores,
      links: [
        { label: t.footer.openStore, href: "/inscription?role=seller" },
        { label: t.navbar.sellerSpace, href: "/connexion" },
        { label: "Livraisons", href: "/livraisons" },
      ],
    },
    {
      title: t.footer.clients,
      links: [
        { label: t.navbar.clientSpace, href: "/connexion" },
        { label: t.navbar.register, href: "/inscription?role=client" },
        { label: "Protection des transactions (48h)", href: "/legal/protection-transactions" },
        { label: "Contact", href: "/contact" },
      ],
    },
    {
      title: "Informations légales",
      links: [
        { label: "Centre juridique", href: "/legal" },
        { label: "Mentions légales", href: "/legal/mentions-legales" },
        { label: "CGU & CGV", href: "/legal/cgv" },
        { label: "Confidentialité & KYC", href: "/legal/confidentialite" },
        { label: "Contrat vendeur", href: "/legal/contrat-vendeur" },
        { label: "Livraison & remboursements", href: "/legal/remboursements" },
        { label: "Litiges & produits interdits", href: "/legal/litiges" },
      ],
    },
  ];

  return (
    <footer className="relative w-full overflow-hidden border-t border-white/10 bg-midnight-950 text-white">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gold-400/35"
      />

      <Container size="full" className="relative">
        {/* ——— Grille principale ——— */}
        <div className="grid gap-12 py-14 lg:grid-cols-12">
          {/* Marque */}
          <div className="lg:col-span-4">
            <Link
              href="/"
              className="inline-flex w-fit items-center"
              aria-label="ZennShop"
            >
              <ZennShopLogo
                variant="horizontal"
                tone="dark"
                className="h-10 w-auto sm:h-11"
              />
            </Link>

            <p className="mt-6 max-w-sm text-base leading-relaxed text-ivory-50/55">
              {t.footer.description}
            </p>

            {/* Contact réel — e-mail de la plateforme */}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="mt-6 inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-ivory-50/75 transition-all duration-300 hover:border-gold-400/40 hover:bg-gold-400/10 hover:text-gold-300"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect
                  x="2"
                  y="4"
                  width="20"
                  height="16"
                  rx="2"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <path
                  d="m22 7-10 6L2 7"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {SUPPORT_EMAIL}
            </a>
          </div>

          {/* Colonnes de liens */}
          <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-4 lg:col-span-8 lg:pl-6">
            {footerLinks.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-gold-300">
                  {column.title}
                </h3>
                <ul className="mt-5 flex flex-col gap-3">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="group relative w-fit text-sm text-ivory-50/60 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-midnight-950 hover:text-gold-300"
                      >
                        <span className="relative">
                          {link.label}
                          {/* Soulignement doré qui glisse */}
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-gradient-to-r from-gold-400 to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                          />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        {/* ——— Barre finale avec sélecteurs de préférences ——— */}
        <div className="flex flex-col items-center justify-between gap-5 border-t border-white/10 py-8 sm:flex-row">
          <p className="order-3 text-center text-xs text-ivory-50/40 sm:order-1 sm:text-left">
            © {new Date().getFullYear()} ZennShop. {t.footer.rightsReserved}
          </p>

          <div className="order-1 flex flex-wrap items-center justify-center gap-4 sm:gap-5 sm:order-2">
            <Link
              href="/legal/mentions-legales"
              className="text-xs text-ivory-50/50 transition-colors duration-200 hover:text-gold-300"
            >
              Mentions légales
            </Link>
            <Link
              href="/legal/cgu"
              className="text-xs text-ivory-50/50 transition-colors duration-200 hover:text-gold-300"
            >
              CGU
            </Link>
            <Link
              href="/legal/cgv"
              className="text-xs text-ivory-50/50 transition-colors duration-200 hover:text-gold-300"
            >
              CGV
            </Link>
            <Link
              href="/legal/confidentialite"
              className="text-xs text-ivory-50/50 transition-colors duration-200 hover:text-gold-300"
            >
              Confidentialité
            </Link>
            <Link
              href="/legal/cookies"
              className="text-xs text-ivory-50/50 transition-colors duration-200 hover:text-gold-300"
            >
              Politique cookies
            </Link>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new Event("open-cookie-settings"));
                }
              }}
              className="cursor-pointer text-xs text-ivory-50/50 transition-colors duration-200 hover:text-gold-300"
            >
              {t.footer.cookies}
            </button>
          </div>

          <div className="order-2 sm:order-3">
            <PreferenceSelector variant="footer" />
          </div>
        </div>
      </Container>
    </footer>
  );
}
