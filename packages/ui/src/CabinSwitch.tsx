"use client";

import { ToggleGroup } from "radix-ui";
import { cn } from "./cn";

export interface CabinOption<T extends string> {
  value: T;
  label: string;
}

/** Segmenté Éco / Premium / Business (réf. 04). */
export function CabinSwitch<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: CabinOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => {
        if (v) onChange(v as T);
      }}
      aria-label={label}
      className={cn(
        "inline-flex h-12 items-center gap-1 rounded-pill border border-glass-border bg-bg-elevated p-1",
        className,
      )}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          className="h-10 rounded-pill px-4 text-[15px] font-medium text-text-muted transition-colors duration-150 hover:text-text data-[state=on]:bg-lime-400 data-[state=on]:text-on-lime"
        >
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
