import { useId } from "react";
import { cn } from "./cn";
import { axisLabelIndexes, priceChartScale, type ChartBand } from "./priceChartScale";

export interface PricePoint {
  /** Étiquette courte de l'axe, ex. « 14 mars ». */
  label: string;
  value: number;
  /** Le point choisi (date de l'itinéraire) : barre citron. */
  highlight?: boolean;
}

export interface PriceChartProps {
  points: PricePoint[];
  /** Formate une valeur pour les étiquettes et le tableau accessible, ex. « 498 CHF ». */
  formatValue: (value: number) => string;
  /** Description lue par les lecteurs d'écran. */
  ariaLabel: string;
  /** Fourchette habituelle (p25–p75). */
  band?: ChartBand | null;
  /** Prix médian (p50) : ligne pointillée. */
  median?: number | null;
  /** Légendes visibles et en-têtes du tableau accessible (déjà traduites). */
  labels?: { band?: string; median?: string; date?: string; price?: string };
  /** Nombre maximal d'étiquettes sous l'axe. */
  maxAxisLabels?: number;
  className?: string;
}

const W = 320;
const H = 150;
const TOP = 22;
const BOTTOM = 22;
const PLOT_H = H - TOP - BOTTOM;

/** Historique de prix en barres (réf. 02) : SVG pur, responsive, sans dépendance. */
export function PriceChart({
  points,
  formatValue,
  ariaLabel,
  band,
  median,
  labels,
  maxAxisLabels = 5,
  className,
}: PriceChartProps) {
  const titleId = useId();
  if (points.length === 0) return null;

  const scale = priceChartScale(
    [...points.map((p) => p.value), ...(median != null ? [median] : [])],
    band,
  );
  const y = (v: number) => TOP + PLOT_H * (1 - scale.ratio(v));
  const step = W / points.length;
  const barW = Math.max(2, Math.min(18, step * 0.62));
  const axis = new Set(axisLabelIndexes(points.length, maxAxisLabels));
  const hi = points.findIndex((p) => p.highlight);

  return (
    <figure className={cn("relative m-0 min-w-0", className)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={titleId}
        className="block h-auto w-full overflow-visible"
      >
        <title id={titleId}>{ariaLabel}</title>
        {band && (
          <rect
            x={0}
            y={y(band.high)}
            width={W}
            height={Math.max(1, y(band.low) - y(band.high))}
            rx={6}
            fill="var(--lime-400)"
            opacity={0.1}
          />
        )}
        {median != null && (
          <line
            x1={0}
            x2={W}
            y1={y(median)}
            y2={y(median)}
            stroke="var(--text-muted)"
            strokeWidth={1}
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {points.map((p, i) => {
          const cx = step * i + step / 2;
          const top = y(p.value);
          return (
            <g key={`${p.label}-${i}`}>
              <rect
                x={cx - barW / 2}
                y={top}
                width={barW}
                height={Math.max(2, TOP + PLOT_H - top)}
                rx={Math.min(barW / 2, 5)}
                fill={p.highlight ? "var(--lime-400)" : "var(--text)"}
                opacity={p.highlight ? 1 : 0.26}
              />
              {axis.has(i) && (
                <text
                  x={cx}
                  y={H - 6}
                  textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
                  dx={i === 0 ? -barW / 2 : i === points.length - 1 ? barW / 2 : 0}
                  fontSize={10}
                  fill={p.highlight ? "var(--text)" : "var(--text-muted)"}
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
        {hi >= 0 && (
          <text
            x={Math.min(W - 2, Math.max(2, step * hi + step / 2))}
            y={Math.max(11, y((points[hi] as PricePoint).value) - 7)}
            textAnchor={
              hi < points.length * 0.15 ? "start" : hi > points.length * 0.85 ? "end" : "middle"
            }
            fontSize={11}
            fontWeight={600}
            fill="var(--lime-400)"
          >
            {formatValue((points[hi] as PricePoint).value)}
          </text>
        )}
      </svg>

      {(band || median != null) && (labels?.band || labels?.median) && (
        <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] leading-4 text-text-muted">
          {band && labels?.band && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[3px] bg-lime-400/25" aria-hidden />
              {labels.band} · {formatValue(band.low)} – {formatValue(band.high)}
            </span>
          )}
          {median != null && labels?.median && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t border-dashed border-text-muted" aria-hidden />
              {labels.median} · {formatValue(median)}
            </span>
          )}
        </figcaption>
      )}

      <div className="sr-only top-0 left-0">
        <table>
          <caption>{ariaLabel}</caption>
          <thead>
            <tr>
              <th scope="col">{labels?.date ?? "Date"}</th>
              <th scope="col">{labels?.price ?? "Prix"}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={`${p.label}-${i}`} aria-current={p.highlight ? "true" : undefined}>
                <th scope="row">{p.label}</th>
                <td>{formatValue(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
