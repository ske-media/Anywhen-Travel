import { INGESTION } from "@anywhen/config";
import type { JobContext } from "./index";

export const PRUNE_QUOTES_SQL = "delete from fare_quotes where expires_at < now() - make_interval(days => $1)";

/** Job `prune-quotes` (SPEC.md §8) : supprime les prix expirés depuis plus de 30 jours. */
export async function runPruneQuotes(ctx: Pick<JobContext, "pool" | "log">, afterDays: number = INGESTION.pruneAfterDays): Promise<{ deleted: number }> {
  const res = await ctx.pool.query(PRUNE_QUOTES_SQL, [afterDays]);
  const deleted = res.rowCount ?? 0;
  ctx.log.info({ job: "prune-quotes", deleted, afterDays }, "prix expirés supprimés");
  return { deleted };
}
