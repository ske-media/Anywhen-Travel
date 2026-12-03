import { readFileSync } from "node:fs";
import type { JobContext } from "./index";

/**
 * SQL d'agrégation `fare_quotes` → `fare_history`, sans paramètre et rejouable.
 * Source : apps/worker/src/sql/build-history.sql (exécutable tel quel sur n'importe quelle base Anywhen).
 */
export const BUILD_HISTORY_SQL = readFileSync(new URL("../sql/build-history.sql", import.meta.url), "utf8");

/** Job `build-history` (SPEC.md §8) : percentiles par route (3 niveaux), cabine, mois, délai et type de trajet. */
export async function runBuildHistory(ctx: Pick<JobContext, "pool" | "log">): Promise<{ rows: number }> {
  const res = await ctx.pool.query(BUILD_HISTORY_SQL);
  const rows = res.rowCount ?? 0;
  ctx.log.info({ job: "build-history", rows }, "historique des prix recalculé");
  return { rows };
}
