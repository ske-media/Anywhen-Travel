/**
 * pnpm seed            → écrit dans la base DATABASE_URL (idempotent)
 * pnpm --filter @anywhen/seed seed --sql [--small] → imprime le SQL au lieu de l'exécuter
 */
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { buildAirports } from "./airports";
import { buildPlan, toSqlScript, upsertSql } from "./plan";

const AIRPORTS_URL = "https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv";
const CACHE = join(dirname(fileURLToPath(import.meta.url)), "../.cache/airports.csv");
const CACHE_MAX_AGE_MS = 7 * 86_400_000;

async function loadAirportsCsv(): Promise<string> {
  try {
    const s = await stat(CACHE);
    if (Date.now() - s.mtimeMs < CACHE_MAX_AGE_MS) return await readFile(CACHE, "utf8");
  } catch {
    // pas de cache
  }
  console.error(`Téléchargement de ${AIRPORTS_URL} …`);
  const res = await fetch(AIRPORTS_URL);
  if (!res.ok) throw new Error(`OurAirports : HTTP ${res.status}`);
  const text = await res.text();
  await mkdir(dirname(CACHE), { recursive: true });
  await writeFile(CACHE, text);
  return text;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const airports = buildAirports(await loadAirportsCsv());
  const plan = buildPlan(airports, { small: args.has("--small") });

  if (args.has("--sql")) {
    console.log(toSqlScript(plan));
    return;
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL est requis (ou utilise --sql). Voir docs/guide-cles-api.md.");
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("begin");
    for (const step of plan) {
      const res = await client.query(upsertSql(step), [JSON.stringify(step.rows)]);
      console.log(`${step.table.padEnd(18)} ${String(step.rows.length).padStart(5)} lignes (${res.rowCount} écrites)`);
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
