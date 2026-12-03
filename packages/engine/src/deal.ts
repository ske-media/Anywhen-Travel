import { DEAL_SCORE } from "@anywhen/config";

export type DealLabel = "exceptional" | "veryGood" | "good" | null;

/** SPEC.md §9.7.5 */
export function dealLabel(score: number | null): DealLabel {
  if (score === null) return null;
  if (score >= DEAL_SCORE.labels.exceptional) return "exceptional";
  if (score >= DEAL_SCORE.labels.veryGood) return "veryGood";
  if (score >= DEAL_SCORE.labels.good) return "good";
  return null;
}

/** Tranche de délai avant départ (fare_history.lead_bucket) : 0:0-13, 1:14-44, 2:45-89, 3:90-179, 4:180+. */
export function leadBucket(daysBeforeDeparture: number): 0 | 1 | 2 | 3 | 4 {
  const d = Math.max(0, Math.floor(daysBeforeDeparture));
  const i = DEAL_SCORE.leadBucketUpperDays.findIndex((upper) => d < upper);
  return (i === -1 ? 4 : i) as 0 | 1 | 2 | 3 | 4;
}

/** Nombre de jours entiers entre deux dates AAAA-MM-JJ (UTC). */
export function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  return Math.round((Date.parse(`${toIsoDate}T00:00:00Z`) - Date.parse(`${fromIsoDate}T00:00:00Z`)) / 86_400_000);
}
