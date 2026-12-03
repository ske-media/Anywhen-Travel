export interface ChartBand {
  low: number;
  high: number;
}

export interface ChartScale {
  min: number;
  max: number;
  /** Position verticale 0 (bas) à 1 (haut) d'une valeur, bornée. */
  ratio: (value: number) => number;
}

/**
 * Échelle verticale du PriceChart : couvre les points et la bande, avec une marge basse
 * pour que la barre la moins chère reste visible (jamais de hauteur nulle).
 */
export function priceChartScale(
  values: number[],
  band?: ChartBand | null,
  floorShare = 0.18,
): ChartScale {
  const all = values.filter((v) => Number.isFinite(v));
  if (band) all.push(band.low, band.high);
  if (all.length === 0) return { min: 0, max: 1, ratio: () => 0 };
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || Math.max(Math.abs(hi), 1) * 0.1;
  const min = Math.max(0, lo - (span * floorShare) / (1 - floorShare));
  const max = hi;
  const range = max - min || 1;
  return { min, max, ratio: (v) => Math.min(1, Math.max(0, (v - min) / range)) };
}

/** Au plus `maxLabels` étiquettes d'axe, réparties, premier et dernier inclus quand c'est possible. */
export function axisLabelIndexes(count: number, maxLabels: number): number[] {
  if (count <= 0 || maxLabels <= 0) return [];
  if (count <= maxLabels) return Array.from({ length: count }, (_, i) => i);
  if (maxLabels === 1) return [0];
  const out = new Set<number>();
  for (let i = 0; i < maxLabels; i++) out.add(Math.round((i * (count - 1)) / (maxLabels - 1)));
  return [...out].sort((a, b) => a - b);
}
