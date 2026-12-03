import { EnvError, liveProvidersAllowed, parseWorkerEnv } from "@anywhen/config";
import { createPool } from "@anywhen/db";
import { PgBoss } from "pg-boss";
import { JOBS, TIME_ZONE } from "./jobs/index";
import type { JobContext } from "./jobs/index";
import { createLogger } from "./logger";
import { createRegistry } from "./providers";

/**
 * Worker Anywhen : ingestion, vérifications live, alertes, précalculs (SPEC.md §5, §8).
 *   pnpm --filter @anywhen/worker start              → service long-running (pg-boss)
 *   pnpm --filter @anywhen/worker start --run <job>  → exécute un job une fois et sort
 */
async function main() {
  let env;
  try {
    env = parseWorkerEnv(process.env);
  } catch (err) {
    if (err instanceof EnvError) {
      console.error(`${err.message}\nVoir .env.example et docs/guide-cles-api.md.`);
      process.exit(1);
    }
    throw err;
  }
  const log = createLogger(env.LOG_LEVEL);
  const pool = createPool(env.DATABASE_URL, { applicationName: "anywhen-worker" });
  const ctx: JobContext = { pool, log, registry: createRegistry({ pool, env, log }) };

  const runIndex = process.argv.indexOf("--run");
  if (runIndex !== -1) {
    const name = process.argv[runIndex + 1];
    const job = JOBS.find((j) => j.name === name);
    if (!job) {
      log.error({ job: name, known: JOBS.map((j) => j.name) }, "job inconnu");
      await pool.end();
      process.exit(1);
    }
    try {
      const result = await job.handler(ctx, {});
      log.info({ job: job.name, result }, "job terminé");
    } finally {
      await pool.end();
    }
    return;
  }

  const boss = new PgBoss({ connectionString: env.DATABASE_URL, schema: "pgboss", application_name: "anywhen-pgboss" });
  boss.on("error", (err) => log.error({ err }, "erreur pg-boss"));
  await boss.start();

  for (const job of JOBS) {
    // `exclusive` : un seul job en file ou actif à la fois par queue (pas de doublon, §8).
    await boss.createQueue(job.name, {
      policy: "exclusive",
      retryLimit: 2,
      retryBackoff: true,
      ...(job.expireInSeconds ? { expireInSeconds: job.expireInSeconds } : {}),
    });
    if (job.cron) await boss.schedule(job.name, job.cron, {}, { tz: TIME_ZONE });
    await boss.work(job.name, async (jobs) => {
      for (const j of jobs) {
        const started = Date.now();
        try {
          await job.handler(ctx, j.data);
          log.info({ job: job.name, id: j.id, ms: Date.now() - started }, "job terminé");
        } catch (err) {
          log.error({ job: job.name, id: j.id, err }, "job en échec");
          throw err;
        }
      }
    });
  }

  log.info(
    { jobs: JOBS.map((j) => ({ name: j.name, cron: j.cron })), liveProviders: liveProvidersAllowed(env), tz: TIME_ZONE },
    "worker démarré",
  );

  let stopping = false;
  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    log.info({ signal }, "arrêt du worker");
    await boss.stop({ graceful: true, timeout: 20_000 });
    await pool.end();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
