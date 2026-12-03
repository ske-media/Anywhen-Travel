import { cn } from "./cn";

export interface DealScoreGaugeProps {
  /** 0-100, ou null si inconnu. */
  value: number | null;
  /** Nom accessible, ex. « Deal Score ». */
  label: string;
  /** Texte sous la valeur, ex. « Exceptionnel ». */
  caption?: string;
  unit?: string;
  size?: number;
  tone?: "dark" | "light";
  className?: string;
}

/** Jauge en arc 0-100 (réf. 02). */
export function DealScoreGauge({
  value,
  label,
  caption,
  unit,
  size = 168,
  tone = "dark",
  className,
}: DealScoreGaugeProps) {
  const r = 70;
  const cx = 84;
  const cy = 84;
  // Demi-arc ouvert vers le bas : de 180° à 0°.
  const len = Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  const angle = Math.PI * (1 - v / 100);
  const kx = cx + r * Math.cos(angle);
  const ky = cy - r * Math.sin(angle);
  const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value ?? undefined}
      aria-valuetext={value == null ? "—" : `${v}${caption ? `, ${caption}` : ""}`}
      className={cn("relative inline-block max-w-full", className)}
      style={{ width: size, aspectRatio: "168 / 104" }}
    >
      <svg viewBox="0 0 168 104" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <path
          d={d}
          fill="none"
          strokeWidth="2"
          strokeDasharray="3 5"
          className={tone === "dark" ? "stroke-white/20" : "stroke-black/15"}
        />
        <path
          d={d}
          fill="none"
          stroke="var(--lime-400)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(len * v) / 100} ${len}`}
          className="aw-gauge-arc"
        />
        {value != null && (
          <>
            <circle cx={kx} cy={ky} r="7" fill="var(--lime-400)" opacity="0.3" />
            <circle cx={kx} cy={ky} r="3.5" fill="var(--lime-400)" />
          </>
        )}
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <span className="font-display text-[34px] leading-10 font-light tabular-nums">
          {value == null ? "—" : v}
        </span>
        {unit && <span className="ml-0.5 text-[13px] opacity-60">{unit}</span>}
        {caption && <p className="-mt-0.5 text-[13px] leading-[18px] opacity-70">{caption}</p>}
      </div>
    </div>
  );
}
