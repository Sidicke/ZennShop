import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * ZennShop Design System — Primitives centralisées (60 / 30 / 10)
 * Grille 4px, contrastes WCAG 2.2 AA, zéro slop décoratif.
 */

export function DsButton({
  children,
  variant = "primary",
  size = "md",
  className,
  href,
  type = "button",
  disabled,
  onClick,
  ariaLabel,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "dark" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
  href?: string;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const base =
    "zenn-focus-ring inline-flex items-center justify-center gap-2 rounded-[10px] font-semibold transition-colors duration-200 disabled:pointer-events-none disabled:opacity-50";
  const variants = {
    primary: "bg-gold-400 text-midnight-950 hover:bg-gold-300 border border-gold-500/30",
    secondary: "bg-surface text-ink-950 border border-line hover:bg-ink-50 hover:border-ink-200",
    dark: "bg-midnight-950 text-ivory-50 hover:bg-midnight-800 border border-midnight-950",
    ghost: "bg-transparent text-ink-700 hover:bg-ink-100/70 hover:text-ink-950",
    danger: "bg-red-600 text-white hover:bg-red-700 border border-red-600",
  };
  const sizes = {
    sm: "min-h-[36px] px-3 text-xs",
    md: "min-h-[44px] px-5 text-sm",
    lg: "min-h-[48px] px-6 text-base",
  };
  const classes = cn(base, variants[variant], sizes[size], className);
  if (href) {
    return (
      <Link href={href} className={classes} aria-label={ariaLabel} onClick={onClick}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}

export function DsBadge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "gold" | "success" | "warning" | "danger" | "info";
  className?: string;
}) {
  const tones = {
    neutral: "bg-ink-100 text-ink-800 border-line",
    gold: "bg-gold-wash text-gold-strong border-gold-soft",
    success: "bg-green-100 text-green-700 border-green-700/15",
    warning: "bg-amber-50 text-amber-800 border-amber-300/60",
    danger: "bg-red-100 text-red-600 border-red-600/15",
    info: "bg-blue-100 text-blue-700 border-blue-600/15",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function DsCard({
  children,
  className,
  padding = "md",
}: {
  children: ReactNode;
  className?: string;
  padding?: "none" | "sm" | "md" | "lg";
}) {
  const paddings = {
    none: "",
    sm: "p-4",
    md: "p-5",
    lg: "p-6",
  };
  return (
    <div
      className={cn(
        "rounded-[14px] border border-line bg-surface shadow-[var(--shadow-card)]",
        paddings[padding],
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DsAlert({
  title,
  description,
  tone = "info",
  className,
}: {
  title: string;
  description?: string;
  tone?: "info" | "success" | "warning" | "danger";
  className?: string;
}) {
  const tones = {
    info: "border-blue-600/20 bg-blue-100/50 text-ink-950",
    success: "border-green-700/20 bg-green-100/60 text-ink-950",
    warning: "border-amber-500/30 bg-amber-50 text-ink-950",
    danger: "border-red-600/25 bg-red-100/70 text-ink-950",
  };
  return (
    <div role="alert" className={cn("rounded-[10px] border p-4 text-sm", tones[tone], className)}>
      <p className="font-semibold">{title}</p>
      {description ? <p className="mt-1 text-ink-700">{description}</p> : null}
    </div>
  );
}

export function DsSkeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-[10px] bg-ink-100", className)} />;
}

export function DsEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[14px] border border-line bg-surface p-8 text-center">
      <p className="font-display text-lg font-semibold text-ink-950">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-600">{description}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function DsPagination({
  page,
  totalPages,
  buildHref,
}: {
  page: number;
  totalPages: number;
  buildHref: (targetPage: number) => string;
}) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).slice(
    Math.max(0, page - 3),
    Math.min(totalPages, page + 2),
  );

  return (
    <nav aria-label="Pagination" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {page > 1 ? (
        <Link
          href={buildHref(page - 1)}
          className="zenn-focus-ring inline-flex min-h-[40px] items-center rounded-[10px] border border-line bg-surface px-3.5 text-sm font-medium text-ink-900 hover:bg-ink-50"
        >
          Précédent
        </Link>
      ) : null}
      {pages.map((p) => (
        <Link
          key={p}
          href={buildHref(p)}
          aria-current={p === page ? "page" : undefined}
          className={cn(
            "zenn-focus-ring inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[10px] border px-3 font-mono text-sm tabular-nums",
            p === page
              ? "border-midnight-950 bg-midnight-950 font-semibold text-ivory-50"
              : "border-line bg-surface text-ink-800 hover:bg-ink-50",
          )}
        >
          {p}
        </Link>
      ))}
      {page < totalPages ? (
        <Link
          href={buildHref(page + 1)}
          className="zenn-focus-ring inline-flex min-h-[40px] items-center rounded-[10px] border border-line bg-surface px-3.5 text-sm font-medium text-ink-900 hover:bg-ink-50"
        >
          Suivant
        </Link>
      ) : null}
    </nav>
  );
}
