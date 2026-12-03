import { INGESTION, liveProvidersAllowed } from "@anywhen/config";
import type { WorkerEnv } from "@anywhen/config";
import type { Pool } from "@anywhen/db";
import { MockProvider, ProviderRegistry, TravelpayoutsProvider } from "@anywhen/providers";
import type { FxTable, UsageSink } from "@anywhen/providers";
import type { Logger } from "./logger";
import { PgUsageSink } from "./usage-sink";

/** Derniers taux connus par devise (table fx_rates) : 1 unité = X CHF. */
export async function loadFxTable(pool: Pool): Promise<FxTable> {
  const res = await pool.query<{ currency: string; rate: string }>(
    "select distinct on (currency) currency, rate_to_chf::text as rate from fx_rates order by currency, date desc",
  );
  const table: Record<string, number> = { CHF: 1 };
  for (const row of res.rows) table[row.currency.trim().toUpperCase()] = Number(row.rate);
  return table;
}

/** Table de change relue au plus toutes les 10 minutes. */
export function cachedFx(pool: Pool, ttlMs = 10 * 60_000, now: () => number = Date.now): () => Promise<FxTable> {
  let cache: { at: number; table: FxTable } | null = null;
  return async () => {
    if (!cache || now() - cache.at > ttlMs) cache = { at: now(), table: await loadFxTable(pool) };
    return cache.table;
  };
}

/** Le vrai adaptateur Travelpayouts n'est branché que si un jeton est présent, et jamais en test. */
export function shouldUseRealTravelpayouts(env: Pick<WorkerEnv, "NODE_ENV" | "TRAVELPAYOUTS_TOKEN">): boolean {
  return env.NODE_ENV !== "test" && !!env.TRAVELPAYOUTS_TOKEN;
}

/**
 * Registre des fournisseurs du worker (SPEC.md §7.2). Par défaut : MockProvider (fixtures, aucun appel réseau).
 * Travelpayouts est gratuit, donc pas soumis à ALLOW_LIVE_PROVIDERS, mais reste derrière le registre.
 */
export function createRegistry(deps: { pool: Pool; env: WorkerEnv; log: Logger; usage?: UsageSink }): ProviderRegistry {
  const { pool, env, log } = deps;
  const registry = new ProviderRegistry({
    usage: deps.usage ?? new PgUsageSink(pool),
    liveAllowed: liveProvidersAllowed(env),
    dailyLiveBudgetChf: env.DAILY_LIVE_BUDGET_CHF,
  });
  const real = shouldUseRealTravelpayouts(env);
  registry.register(
    real
      ? new TravelpayoutsProvider({ token: env.TRAVELPAYOUTS_TOKEN!, fx: cachedFx(pool), ...(env.TRAVELPAYOUTS_MARKER ? { marker: env.TRAVELPAYOUTS_MARKER } : {}) })
      : new MockProvider({ id: "travelpayouts" }),
    { ratePerSec: INGESTION.travelpayoutsRatePerSec, burst: INGESTION.travelpayoutsBurst },
  );
  log.info({ travelpayouts: real ? "réel" : "mock (fixtures)" }, "fournisseurs enregistrés");
  return registry;
}
