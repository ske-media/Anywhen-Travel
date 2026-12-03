import type { ReactNode } from "react";
import { cn } from "./cn";

export interface FeatureTileProps {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  active?: boolean;
  tone?: "light" | "dark";
  className?: string;
}

/** Tuile d'info (réf. 01 « Features »). Active = inclinée et teintée bleu ciel. */
export function FeatureTile({ icon, title, subtitle, active, tone = "light", className }: FeatureTileProps) {
  return (
    <div
      className={cn(
        "flex aspect-square min-w-0 flex-col justify-between rounded-lg p-3 transition-transform duration-240 ease-out-soft",
        active
          ? "rotate-[4deg] bg-[#cfe2f5] text-ink"
          : tone === "light"
            ? "border border-white/50 bg-white/55 text-ink"
            : "border border-glass-border bg-bg-elevated text-text",
        className,
      )}
    >
      <span
        className={cn(
          "grid size-8 place-items-center rounded-full [&>svg]:size-4",
          tone === "dark" && !active ? "bg-white/10" : "bg-white",
        )}
        aria-hidden
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[14px] leading-5 font-medium">{title}</p>
        {subtitle && (
          <p
            className={cn(
              "truncate text-[13px] leading-[18px]",
              tone === "dark" && !active ? "text-text-muted" : "text-ink/65",
            )}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
