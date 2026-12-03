import { DEFAULTS, INGESTION } from "@anywhen/config";
import type { Cabin } from "@anywhen/providers";
import { monthsAhead, runPlan } from "../ingest";
import type { IngestRequest, IngestStats } from "../ingest";
import type { JobContext } from "./index";

const IATA = /^[A-Z]{3}$/;
const CABINS = new Set<string>(["economy", "premium", "business", "first"]);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

/**
 * Routes les plus cherchées → plan de rafraîchissement. Fonction pure.
 * Lit `searches.constraints` (§9.1) avec tolérance : une recherche mal formée est ignorée, pas fatale.
 * Poids = nombre de recherches. La pondération par volatilité du §8 n'est pas encore faite (SPEC.md §21).
 */
export function planDemandRequests(input: {
  searches: unknown[];
  clusterAirports: ReadonlyMap<string, readonly string[]>;
  today: string;
  topRoutes: number;
  monthsMax: number;
}): IngestRequest[] {
  const allowed = new Set(monthsAhead(input.today, input.monthsMax));
  const routes = new Map<string, { origin: string; destination: string; cabin: Cabin; oneWay: boolean; weight: number; months: Set<string> }>();
  for (const raw of input.searches) {
    const c = obj(raw);
    const o = obj(c.origins);
    const d = obj(c.destinations);
    const dates = obj(c.dates);
    if (typeof c.cabin !== "string" || !CABINS.has(c.cabin)) continue;
    const cabin = c.cabin as Cabin;
    const origins = new Set([...strings(o.airports), ...(typeof o.cluster === "string" ? (input.clusterAirports.get(o.cluster) ?? []) : [])].map((s) => s.toUpperCase()).filter((s) => IATA.test(s)));
    const destinations = new Set([...strings(d.airports), ...strings(d.cities)].map((s) => s.toUpperCase()).filter((s) => IATA.test(s)));
    const from = typeof dates.departFrom === "string" ? dates.departFrom.slice(0, 7) : "";
    const to = typeof dates.departTo === "string" ? dates.departTo.slice(0, 7) : from;
    const months = [...allowed].filter((m) => m >= from && m <= to);
    if (origins.size === 0 || destinations.size === 0 || months.length === 0) continue;
    const oneWay = dates.stayMinDays === undefined && dates.stayMaxDays === undefined && dates.returnLatest === undefined;
    for (const origin of origins) {
      for (const destination of destinations) {
        if (origin === destination) continue;
        const key = `${origin}|${destination}|${cabin}|${oneWay}`;
        const route = routes.get(key) ?? { origin, destination, cabin, oneWay, weight: 0, months: new Set<string>() };
        route.weight += 1;
        for (const m of months) route.months.add(m);
        routes.set(key, route);
      }
    }
  }
  const top = [...routes.entries()]
    .sort(([ka, a], [kb, b]) => b.weight - a.weight || ka.localeCompare(kb))
    .slice(0, input.topRoutes)
    .map(([, r]) => r);
  return top.flatMap((r) => [...r.months].sort().map((month) => ({ origin: r.origin, destination: r.destination, month, cabin: r.cabin, oneWay: r.oneWay })));
}

/** Job `ingest-demand` (SPEC.md §8) : rafraîchit les routes les plus cherchées des 7 derniers jours. */
export async function runIngestDemand(ctx: JobContext): Promise<IngestStats> {
  const now = Date.now();
  const searches = await ctx.pool.query<{ constraints: unknown }>(
    `select constraints from searches
     where created_at > now() - make_interval(days => $1) and mode <> 'explore'
     order by created_at desc limit 5000`,
    [INGESTION.demandWindowDays],
  );
  const clusters = await ctx.pool.query<{ cluster_id: string; iata: string }>("select cluster_id, iata::text as iata from cluster_airports");
  const clusterAirports = new Map<string, string[]>();
  for (const row of clusters.rows) clusterAirports.set(row.cluster_id, [...(clusterAirports.get(row.cluster_id) ?? []), row.iata]);
  const requests = planDemandRequests({
    searches: searches.rows.map((r) => r.constraints),
    clusterAirports,
    today: new Date(now).toISOString().slice(0, 10),
    topRoutes: INGESTION.demandTopRoutes,
    monthsMax: INGESTION.monthsAhead,
  });
  // Job horaire : il doit avoir fini avant le passage suivant.
  return runPlan("ingest-demand", requests, { pool: ctx.pool, log: ctx.log, registry: ctx.registry, currency: DEFAULTS.currency, market: INGESTION.market, deadlineMs: now + 50 * 60_000 });
}
