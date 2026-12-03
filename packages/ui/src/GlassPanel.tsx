import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export interface GlassPanelProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "dark" | "light";
}

/** Panneau en verre dépoli (réf. 01, 02). */
export function GlassPanel({ variant = "dark", className, ...rest }: GlassPanelProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-glass-border backdrop-blur-(--glass-blur)",
        variant === "dark" ? "bg-glass-dark text-text" : "bg-glass-light text-ink",
        className,
      )}
      {...rest}
    />
  );
}
