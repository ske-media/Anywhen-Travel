import type { ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "good" | "warning" | "danger" | "info" | "neutral";

const tones: Record<BadgeTone, string> = {
  good: "bg-good/15 text-good border-good/30",
  warning: "bg-warning/15 text-warning border-warning/30",
  danger: "bg-danger/15 text-danger border-danger/35",
  info: "bg-info/15 text-info border-info/30",
  neutral: "bg-white/8 text-text-muted border-glass-border",
};

/** Variante lisible sur une carte d'embarquement colorée. */
const onPass = "border-transparent bg-black/85 text-white";

export function Badge({
  tone = "neutral",
  icon,
  solid,
  className,
  children,
}: {
  tone?: BadgeTone;
  icon?: ReactNode;
  /** Fond noir opaque, pour poser le badge sur une couleur vive. */
  solid?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-pill border px-2.5 text-[12px] leading-none font-medium whitespace-nowrap [&>svg]:size-3.5",
        solid ? onPass : tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
