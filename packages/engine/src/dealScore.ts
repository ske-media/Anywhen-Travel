import { DEAL_SCORE } from "@anywhen/config";
import type { SearchConstraints } from "@anywhen/contracts";
import type { SnapshotHistoryRow } from "./snapshot";

type Cabin = SearchConstraints["cabin"];

export interface DistributionQuery {
  /** Clés de route par niveau : aéroports (« GVA-BKK »), pays (« CH-TH »), régions (« europe-west>asia-southeast »). */
  routeKeys: [string | null, string | null, string | null];
  cabin: Cabin;
  month: number;
  leadBucket: number;
  tripType: "ow" | "rt";
}

export type HistoryIndex = Map<string, SnapshotHistoryRow>;

const keyOf = (routeKey: string, level: number, cabin: string, month: number, lead: number, trip: string) =>
  `${level}|${routeKey}|${cabin}|${month}|${lead}|${trip}`;

export function indexHistory(rows: readonly SnapshotHistoryRow[]): HistoryIndex {
  const idx: HistoryIndex = new Map();
  for (const r of rows) idx.set(keyOf(r.routeKey, r.routeLevel, r.cabin, r.month, r.leadBucket, r.tripType), r);
  return idx;
}

/**
 * §9.7.1 : distribution de référence. On remonte aéroports → pays → région tant que n < 30.
 * Si aucun niveau n'atteint 30, on prend le niveau disponible le plus fourni (la confiance n/200 le reflète).
 */
export function pickDistribution(index: HistoryIndex, q: DistributionQuery): SnapshotHistoryRow | null {
  let best: SnapshotHistoryRow | null = null;
  for (let level = 1; level <= 3; level++) {
    const routeKey = q.routeKeys[level - 1];
    if (!routeKey) continue;
    const row = index.get(keyOf(routeKey, level, q.cabin, q.month, q.leadBucket, q.tripType));
    if (!row || row.n <= 0) continue;
    if (row.n >= DEAL_SCORE.minSamplesPerLevel) return row;
    if (!best || row.n > best.n) best = row;
  }
  return best;
}

/** §9.7.2 : percentile (0-1) du prix dans la distribution, par interpolation linéaire entre les quantiles connus. */
export function percentileOf(priceCents: number, d: SnapshotHistoryRow): number | null {
  const pts: [number, number][] = [];
  const add = (p: number, v: number | null) => {
    if (v === null) return;
    const last = pts[pts.length - 1];
    // Les quantiles doivent croître ; on ignore un point incohérent.
    if (last && v < last[1]) return;
    pts.push([p, v]);
  };
  add(0, d.minCents);
  add(0.05, d.p05);
  add(0.1, d.p10);
  add(0.25, d.p25);
  add(0.5, d.p50);
  add(0.75, d.p75);
  if (pts.length === 0) return null;
  const first = pts[0] as [number, number];
  if (priceCents <= first[1]) return first[0];
  for (let i = 1; i < pts.length; i++) {
    const [p0, v0] = pts[i - 1] as [number, number];
    const [p1, v1] = pts[i] as [number, number];
    if (priceCents <= v1) return v1 === v0 ? p1 : p0 + ((priceCents - v0) / (v1 - v0)) * (p1 - p0);
  }
  // Au-delà du dernier quantile connu : on prolonge la dernière pente, plafonnée à 1.
  const [pn, vn] = pts[pts.length - 1] as [number, number];
  if (pts.length === 1) return Math.min(1, pn + 0.25);
  const [pm, vm] = pts[pts.length - 2] as [number, number];
  if (vn === vm) return 1;
  return Math.min(1, pn + ((priceCents - vn) / (vn - vm)) * (pn - pm));
}

export interface DealScoreResult {
  dealScore: number | null;
  dealConfidence: number;
  distribution: SnapshotHistoryRow | null;
}

/** §9.7.3-4 : dealScore = round(100 × (1 − p)) ; confiance = min(1, n/200) × confiance du prix. */
export function computeDealScore(
  priceCentsPerAdult: number,
  distribution: SnapshotHistoryRow | null,
  priceConfidence: number,
): DealScoreResult {
  if (!distribution) return { dealScore: null, dealConfidence: 0, distribution: null };
  const p = percentileOf(priceCentsPerAdult, distribution);
  if (p === null) return { dealScore: null, dealConfidence: 0, distribution };
  const dealScore = Math.max(0, Math.min(100, Math.round(100 * (1 - p))));
  const dealConfidence = Math.min(1, distribution.n / DEAL_SCORE.fullConfidenceSamples) * priceConfidence;
  return { dealScore, dealConfidence, distribution };
}
