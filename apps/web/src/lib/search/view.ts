import type { FlightLeg, Itinerary, Leg } from "@anywhen/contracts";

/** Aides d'affichage d'un itinéraire : pures, utilisables côté client comme côté serveur. */

export type Places = Record<string, { city: string; cityCode: string | null; country: string }>;

export const flightsOf = (legs: readonly Leg[]): FlightLeg[] => legs.filter((l): l is FlightLeg => l.kind === "flight");

/** Nombre d'escales d'un sens : escales internes à chaque vol + correspondances entre vols. */
export function stopsOf(legs: readonly Leg[]): number {
  const f = flightsOf(legs);
  return f.reduce((n, l) => n + ((l as FlightLeg & { stops?: number }).stops ?? 0), 0) + Math.max(0, f.length - 1);
}

export interface TripSummary {
  origin: string;
  destination: string;
  /** ISO local sans décalage (heure de l'aéroport). */
  departAt: string;
  returnAt: string | null;
  stopsOut: number;
  stopsIn: number | null;
  carriers: string[];
  /** Aéroport de départ réel du voyageur (avant trajet sol éventuel). */
  home: string;
}

export function summarize(it: Itinerary): TripSummary | null {
  const out = flightsOf(it.directions.outbound);
  const back = flightsOf(it.directions.inbound ?? []);
  const first = out[0];
  const last = out[out.length - 1];
  if (!first || !last) return null;
  const firstLeg = it.directions.outbound[0];
  return {
    origin: first.from,
    destination: last.to,
    departAt: first.depart,
    returnAt: back[0]?.depart ?? null,
    stopsOut: stopsOf(it.directions.outbound),
    stopsIn: it.directions.inbound ? stopsOf(it.directions.inbound) : null,
    carriers: [...new Set([...out, ...back].map((l) => l.carrier))],
    home: firstLeg?.kind === "ground" ? firstLeg.from : first.from,
  };
}

/** Date UTC à midi pour formater un jour local sans glissement de fuseau. */
export const dayDate = (localIso: string): Date => new Date(`${localIso.slice(0, 10)}T12:00:00Z`);
export const timeOf = (localIso: string): string => localIso.slice(11, 16);

export type DealLevel = "exceptional" | "veryGood" | "good" | "fair" | "unknown";
export function dealLevel(score: number | null, labels: { exceptional: number; veryGood: number; good: number }): DealLevel {
  if (score === null) return "unknown";
  if (score >= labels.exceptional) return "exceptional";
  if (score >= labels.veryGood) return "veryGood";
  if (score >= labels.good) return "good";
  return "fair";
}

export type SortKey = "recommended" | "price" | "duration" | "deal";
export function sortResults<T extends { rank: number; totalCents: number; dealScore: number | null; itinerary: Itinerary }>(
  results: readonly T[],
  key: SortKey,
): T[] {
  const list = [...results];
  const dur = (r: T) => r.itinerary.durationMin.outbound + (r.itinerary.durationMin.inbound ?? 0);
  if (key === "price") list.sort((a, b) => a.totalCents - b.totalCents || a.rank - b.rank);
  else if (key === "duration") list.sort((a, b) => dur(a) - dur(b) || a.totalCents - b.totalCents);
  else if (key === "deal") list.sort((a, b) => (b.dealScore ?? -1) - (a.dealScore ?? -1) || a.totalCents - b.totalCents);
  else list.sort((a, b) => a.rank - b.rank);
  return list;
}

/** Photo d'ambiance stable pour une destination (les photos par ville arrivent avec `hero_image_url`). */
const AMBIANCE = ["island", "beach", "lake", "highlands", "moss-valley", "iceland", "alps"] as const;
export function ambianceImage(code: string): string {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `/images/${AMBIANCE[h % AMBIANCE.length]}.jpg`;
}
