"use client";

import { cn } from "./cn";

export interface DayOption {
  /** Identifiant stable, ex. « 2027-03-14 ». */
  key: string;
  /** Numéro du jour. */
  day: number;
  /** Jour court, ex. « mer. ». */
  weekday: string;
  /** Nom complet pour les lecteurs d'écran. */
  fullLabel?: string;
  disabled?: boolean;
}

/** Sélecteur de jours en pastilles ; actif = rond citron (réf. 02). */
export function DayPicker({
  days,
  value,
  onChange,
  label,
  tone = "dark",
  className,
}: {
  days: DayOption[];
  value: string | null;
  onChange: (key: string) => void;
  label: string;
  tone?: "dark" | "light";
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("flex gap-2 overflow-x-auto py-1 [scrollbar-width:none]", className)}
    >
      {days.map((d) => {
        const active = d.key === value;
        return (
          <button
            key={d.key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={d.fullLabel}
            disabled={d.disabled}
            onClick={() => onChange(d.key)}
            className={cn(
              "flex size-14 shrink-0 flex-col items-center justify-center rounded-full transition-colors duration-150 disabled:opacity-35",
              active
                ? "bg-lime-400 text-on-lime shadow-[0_0_24px_var(--lime-glow)]"
                : tone === "dark"
                  ? "bg-white/6 text-text hover:bg-white/12"
                  : "bg-white text-ink hover:bg-white/80",
            )}
          >
            <span className="text-[15px] leading-5 font-medium tabular-nums">{d.day}</span>
            <span className="text-[11px] leading-[14px] opacity-70">{d.weekday}</span>
          </button>
        );
      })}
    </div>
  );
}
