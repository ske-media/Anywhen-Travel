import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Itinerary } from "@anywhen/contracts";

export interface RouteMonthPoint {
  /** Mois de départ 1-12 */
  month: number;
  p25: number;
  p50: number;
  p75: number;
  n: number;
}

export interface RouteHistory {
  routeKey: string;
  tripType: "ow" | "rt";
  points: RouteMonthPoint[];
}

/**
 * Historique de prix de la route principale de l'itinéraire, par mois de départ (§12.2).
 * Lu dans `fare_history` (niveau aéroports), toutes tranches de délai confondues (médiane pondérée par n).
 */
export async function loadRouteHistory(supabase: SupabaseClient, it: Itinerary, cabin: string): Promise<RouteHistory | null> {
  const flights = it.directions.outbound.filter((l) => l.kind === "flight");
  const first = flights[0];
  const last = flights[flights.length - 1];
  if (!first || !last) return null;
  const routeKey = `${first.from}-${last.to}`;
  const { data, error } = await supabase
    .from("fare_history")
    .select("month,lead_bucket,trip_type,n,p25,p50,p75")
    .eq("route_key", routeKey)
    .eq("route_level", 1)
    .eq("cabin", cabin)
    .limit(200);
  if (error) throw new Error(`fare_history: ${error.message}`);
  const rows = data ?? [];
  // Aller-retour si l'historique en a, sinon aller simple (prix d'un sens).
  const tripType: "ow" | "rt" = rows.some((r) => r.trip_type === "rt") && it.directions.inbound ? "rt" : "ow";
  const byMonth = new Map<number, { n: number; p25: number; p50: number; p75: number }>();
  for (const r of rows) {
    if (r.trip_type !== tripType || r.p50 == null) continue;
    const n = Number(r.n);
    const acc = byMonth.get(Number(r.month)) ?? { n: 0, p25: 0, p50: 0, p75: 0 };
    acc.n += n;
    acc.p25 += Number(r.p25 ?? r.p50) * n;
    acc.p50 += Number(r.p50) * n;
    acc.p75 += Number(r.p75 ?? r.p50) * n;
    byMonth.set(Number(r.month), acc);
  }
  const points = [...byMonth.entries()]
    .map(([month, a]) => ({ month, n: a.n, p25: Math.round(a.p25 / a.n), p50: Math.round(a.p50 / a.n), p75: Math.round(a.p75 / a.n) }))
    .sort((a, b) => a.month - b.month);
  return points.length ? { routeKey, tripType, points } : null;
}
