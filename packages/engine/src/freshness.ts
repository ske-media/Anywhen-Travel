import { CONFIDENCE_LEVELS, FRESHNESS } from "@anywhen/config";
import type { FreshnessTier } from "@anywhen/config";

export type ConfidenceLevel = "high" | "medium" | "low";

/**
 * SPEC.md §7.1 : conf(t) = conf0 × exp(−âge_h / τ).
 * Le niveau froid (estimation historique) n'a pas de décroissance.
 */
export function confidenceAt(tier: FreshnessTier, ageHours: number): number {
  const { conf0, tauHours } = FRESHNESS[tier];
  if (tauHours === null) return conf0;
  return conf0 * Math.exp(-Math.max(0, ageHours) / tauHours);
}

export function confidenceLevel(confidence: number): ConfidenceLevel {
  if (confidence >= CONFIDENCE_LEVELS.high) return "high";
  if (confidence >= CONFIDENCE_LEVELS.medium) return "medium";
  return "low";
}

/** Date d'expiration d'un prix observé, ou null pour le niveau froid. */
export function expiresAt(tier: FreshnessTier, observedAt: Date): Date | null {
  const { ttlMin } = FRESHNESS[tier];
  return ttlMin === null ? null : new Date(observedAt.getTime() + ttlMin * 60_000);
}

export function tierForSource(source: string, verified: boolean): FreshnessTier {
  if (verified || source === "serpapi" || source === "duffel") return "hot";
  if (source === "seats_aero") return "warmAward";
  return "warm";
}
