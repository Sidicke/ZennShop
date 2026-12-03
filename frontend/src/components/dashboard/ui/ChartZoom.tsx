"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/dashboard/icons";

/**
 * Bouton « agrandir » + vue plein écran d'un graphique.
 * ---------------------------------------------------------------------------
 * Certains graphiques sont plus larges ou plus denses que leur cadre : on ne
 * voit pas tout. Le bouton ouvre le graphique en plein écran, où il prend
 * toute la place — et peut respirer davantage (le contenu reçoit l'état
 * `expanded` pour adapter sa hauteur).
 *
 * La vue plein écran est montée dans un portail (`document.body`) : elle
 * n'est donc jamais tronquée par le cadre de la carte, et l'échappement
 * ferme toujours la vue.
 */
export function ChartZoom({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Contenu du graphique ; reçoit `expanded` pour adapter sa hauteur. */
  children: (expanded: boolean) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [expanded]);

  const button = (
    <button
      type="button"
      onClick={() => setExpanded(true)}
      aria-label={`Agrandir le graphique « ${title} »`}
      title="Agrandir"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-500 transition-colors hover:border-gold-soft hover:text-gold-strong"
    >
      <Icon name="expand" size={13} />
    </button>
  );

  if (!mounted) return button;

  return (
    <>
      {button}
      {expanded
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              className="fixed inset-0 z-[200] overflow-auto bg-ivory-50/97 backdrop-blur-sm"
            >
              <div className="mx-auto flex min-h-full max-w-[1500px] flex-col px-4 py-6 sm:px-8">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-ink-950">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="mt-1 text-sm text-ink-500">{subtitle}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink-700 shadow-sm transition-all hover:border-gold-mid hover:text-gold-strong"
                  >
                    <Icon name="x" size={14} /> Fermer
                    <span className="font-mono text-[10px] text-ink-400">Échap</span>
                  </button>
                </div>
                <div className="flex-1 rounded-2xl border border-line bg-surface p-6 shadow-sm shadow-ink-950/[0.03]">
                  {children(true)}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
