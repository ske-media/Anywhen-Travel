import type { Pool } from "@anywhen/db";
import type { Logger } from "../logger";
import { runFxRates } from "./fx-rates";

export interface JobContext {
  pool: Pool;
  log: Logger;
}

export interface JobDefinition {
  name: string;
  /** Expression cron, au fuseau Europe/Zurich (SPEC.md §8). Absent = job à la demande. */
  cron?: string;
  handler: (ctx: JobContext, data: unknown) => Promise<unknown>;
}

export const TIME_ZONE = "Europe/Zurich";

/**
 * Un fichier par job (SPEC.md §8). Phase 0 : fx-rates seulement.
 * Phase 1 : ingest-cluster-routes, ingest-demand, build-history, prune-quotes.
 */
export const JOBS: JobDefinition[] = [{ name: "fx-rates", cron: "0 6 * * *", handler: (ctx) => runFxRates(ctx) }];
