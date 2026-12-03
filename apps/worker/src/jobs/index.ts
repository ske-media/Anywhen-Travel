import { INGESTION } from "@anywhen/config";
import type { Pool } from "@anywhen/db";
import type { ProviderRegistry } from "@anywhen/providers";
import type { Logger } from "../logger";
import { runBuildHistory } from "./build-history";
import { runFxRates } from "./fx-rates";
import { runIngestClusterRoutes } from "./ingest-cluster-routes";
import { runIngestDemand } from "./ingest-demand";
import { runPruneQuotes } from "./prune-quotes";

export interface JobContext {
  pool: Pool;
  log: Logger;
  /** Seul chemin vers les fournisseurs de prix (SPEC.md §7.2). */
  registry: ProviderRegistry;
}

export interface JobDefinition {
  name: string;
  /** Expression cron, au fuseau Europe/Zurich (SPEC.md §8). Absent = job à la demande. */
  cron?: string;
  /** Durée maximale d'exécution avant que pg-boss ne considère le job comme perdu (défaut pg-boss : 15 min). */
  expireInSeconds?: number;
  handler: (ctx: JobContext, data: unknown) => Promise<unknown>;
}

export const TIME_ZONE = "Europe/Zurich";

/** Un fichier par job (SPEC.md §8). */
export const JOBS: JobDefinition[] = [
  { name: "fx-rates", cron: "0 6 * * *", handler: (ctx) => runFxRates(ctx) },
  {
    name: "ingest-cluster-routes",
    cron: "0 1 * * *",
    expireInSeconds: (INGESTION.nightlyMaxMinutes + 15) * 60,
    handler: (ctx) => runIngestClusterRoutes(ctx),
  },
  { name: "ingest-demand", cron: "20 * * * *", expireInSeconds: 55 * 60, handler: (ctx) => runIngestDemand(ctx) },
  { name: "build-history", cron: "30 5 * * *", expireInSeconds: 30 * 60, handler: (ctx) => runBuildHistory(ctx) },
  { name: "prune-quotes", cron: "45 5 * * *", expireInSeconds: 30 * 60, handler: (ctx) => runPruneQuotes(ctx) },
];
