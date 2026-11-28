/**
 * ZennShop Design System — Centralized Tokens (60 / 30 / 10)
 *
 * 60% Surfaces neutres : Paper (#f6f8fb) & Surface (#ffffff) sur les vues
 *     commerciales/applicatives ; Midnight (#070f1a) sur l'ancre éditoriale.
 * 30% Structure & Typographie : Ink (#0b1626 -> #4d5f79) et hairlines (#e7ebf2).
 * 10% Accent & Sémantique : Or soutenu (#7d6a42 / #c4b697), Vert (#2d6a4f),
 *     Terracotta (#c87a5a), Erreur (#c2413a).
 */
export const ZENN_TOKENS = {
  colors: {
    surfaces: {
      paper: "#f6f8fb",
      surface: "#ffffff",
      ivory: "#f5f0eb",
      midnight: "#070f1a",
      midnightRaised: "#0b1626",
    },
    ink: {
      primary: "#0b1626",
      secondary: "#34465f",
      muted: "#66758c",
      hairline: "#e7ebf2",
    },
    accent: {
      goldStrong: "#7d6a42",
      goldMid: "#a8936f",
      goldLight: "#c4b697",
      goldWash: "#f7f2e8",
    },
    semantic: {
      success: "#2d6a4f",
      successBg: "#e4f1ea",
      warning: "#9a5b13",
      warningBg: "#fef3c7",
      error: "#c2413a",
      errorBg: "#fdeeec",
      info: "#1d4ed8",
      infoBg: "#dbeafe",
    },
  },
  spacing: {
    xs: "4px",
    sm: "8px",
    md: "16px",
    lg: "24px",
    xl: "32px",
    "2xl": "48px",
    "3xl": "64px",
  },
  radii: {
    control: "10px",
    card: "14px",
    panel: "18px",
  },
  typography: {
    sans: "var(--font-manrope), ui-sans-serif, system-ui, sans-serif",
    display: "var(--font-fraunces), ui-serif, Georgia, serif",
    mono: "var(--font-jetbrains), ui-monospace, monospace",
  },
  motion: {
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    fast: "150ms",
    base: "220ms",
  },
} as const;
