import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export interface CategoryChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: ReactNode;
  active?: boolean;
}

/** Pilule verre avec pastille d'icône ronde ; actif = fond blanc (réf. 01). */
export function CategoryChip({ icon, active, className, children, ...rest }: CategoryChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active ?? false}
      className={cn(
        "inline-flex h-12 shrink-0 items-center gap-2.5 rounded-pill pr-5 text-[15px] font-medium transition-colors duration-150",
        icon ? "pl-1.5" : "pl-5",
        active
          ? "bg-white text-ink"
          : "border border-glass-border bg-white/20 text-white backdrop-blur-md hover:bg-white/30",
        className,
      )}
      {...rest}
    >
      {icon && (
        <span
          className={cn(
            "grid size-9 place-items-center rounded-full [&>svg]:size-[18px]",
            active ? "bg-info/30 text-ink" : "bg-white text-ink",
          )}
          aria-hidden
        >
          {icon}
        </span>
      )}
      {children}
    </button>
  );
}
