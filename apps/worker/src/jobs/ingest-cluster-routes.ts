import { DEFAULTS, INGESTION } from "@anywhen/config";
import { monthsAhead, planClusterRequests, rotatePlan, runPlan } from "../ingest";
import type { IngestRequest, IngestStats } from "../ingest";
import type { JobContext } from "./index";

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Lit les aéroports des clusters et les destinations suivies, puis construit le plan de la nuit. */
export async function loadClusterPlan(ctx: Pick<JobContext, "pool">, today: string): Promise<IngestRequest[]> {
  const origins = await ctx.pool.query<{ iata: string; city_code: string | null }>(
    `select distinct ca.iata::text as iata, a.city_code::text as city_code
     from cluster_airports ca left join airports a on a.iata = ca.iata order by 1`,
  );
  const destinations = await ctx.pool.query<{ city_code: string }>(
    "select city_code::text as city_code from destinations_meta order by city_code limit $1",
    [INGESTION.topDestinations],
  );
  return planClusterRequests({
    origins: origins.rows.map((r) => ({ iata: r.iata, cityCode: r.city_code })),
    destinations: destinations.rows.map((r) => r.city_code),
    months: monthsAhead(today, INGESTION.monthsAhead),
    cabins: INGESTION.cabins,
  });
}

/**
 * Job `ingest-cluster-routes` (SPEC.md §8) : chaque aéroport de cluster × chaque destination suivie
 * × 12 prochains mois, éco + business, AR + aller simple. Étalé par le seau à jetons du registre,
 * borné à la fenêtre 01:00-05:00 ; le plan tourne chaque nuit pour que le reliquat passe en premier.
 */
export async function runIngestClusterRoutes(ctx: JobContext, options: { maxMinutes?: number } = {}): Promise<IngestStats> {
  const now = Date.now();
  const plan = await loadClusterPlan(ctx, isoDay(now));
  const perNight = Math.floor(INGESTION.nightlyMaxMinutes * 60 * INGESTION.travelpayoutsRatePerSec);
  const night = Math.floor(now / 86_400_000);
  const requests = rotatePlan(plan, night * perNight);
  return runPlan("ingest-cluster-routes", requests, {
    pool: ctx.pool,
    log: ctx.log,
    registry: ctx.registry,
    currency: DEFAULTS.currency,
    market: INGESTION.market,
    deadlineMs: now + (options.maxMinutes ?? INGESTION.nightlyMaxMinutes) * 60_000,
  });
}
