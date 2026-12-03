import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Slot } from "radix-ui";
import { cn } from "./cn";

export interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "white";
  size?: "lg" | "md";
  icon?: ReactNode;
  fullWidth?: boolean;
  loading?: boolean;
  /** Rend l'enfant (ex. un lien) avec le style du bouton. */
  asChild?: boolean;
}

const variants = {
  primary:
    "bg-lime-300 text-on-lime hover:bg-lime-400 active:scale-[0.99] disabled:bg-lime-300/40 disabled:text-on-lime/60",
  secondary:
    "border border-glass-border bg-transparent text-text hover:bg-white/5 disabled:text-text-faint",
  white: "bg-white text-ink hover:bg-white/90 disabled:bg-white/50",
} as const;

export function PillButton({
  variant = "primary",
  size = "lg",
  icon,
  fullWidth,
  loading,
  asChild,
  className,
  children,
  disabled,
  ...rest
}: PillButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      className={cn(
        "inline-flex items-center justify-center gap-2.5 rounded-pill font-ui font-medium transition-[background-color,transform,opacity] duration-150 ease-out-soft disabled:cursor-not-allowed",
        size === "lg" ? "h-14 px-7 text-[16px]" : "h-11 px-5 text-[15px]",
        fullWidth && "w-full",
        variants[variant],
        className,
      )}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <span className="aw-spinner" aria-hidden /> : icon}
          {children}
        </>
      )}
    </Comp>
  );
}
