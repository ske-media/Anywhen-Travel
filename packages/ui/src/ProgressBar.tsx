import { cn } from "./cn";

export function ProgressBar({
  value,
  max,
  label,
  showScale = true,
  className,
}: {
  value: number;
  max: number;
  label: string;
  showScale?: boolean;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="h-1.5 w-full overflow-hidden rounded-pill bg-white/80"
      >
        <div className="h-full rounded-pill bg-lime-400" style={{ width: `${pct}%` }} />
      </div>
      {showScale && (
        <div className={cn("relative mt-2 flex justify-between text-[13px] tabular-nums opacity-70")}>
          <span>0</span>
          {pct > 12 && pct < 88 && (
            <span className="absolute -translate-x-1/2 opacity-100" style={{ left: `${pct}%` }}>
              {value}
            </span>
          )}
          <span>{max}</span>
        </div>
      )}
    </div>
  );
}
