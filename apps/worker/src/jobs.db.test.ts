import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { parseWorkerEnv } from "@anywhen/config";
import { createPool } from "@anywhen/db";
import type { Pool } from "@anywhen/db";
import { daysBetween, leadBucket } from "@anywhen/engine";
import { MemoryUsageSink, MockProvider, ProviderRegistry } from "@anywhen/providers";
import type { FareProvider } from "@anywhen/providers";
import { runPlan, upsertFares } from "./ingest";
import { runBuildHistory } from "./jobs/build-history";
import { runIngestClusterRoutes } from "./jobs/ingest-cluster-routes";
import { runIngestDemand } from "./jobs/ingest-demand";
import { runPruneQuotes } from "./jobs/prune-quotes";
import { createLogger } from "./logger";
import { createRegistry } from "./providers";

/**
 * Exécution réelle des jobs contre le Postgres de test local, avec MockProvider (aucun appel réseau).
 * Les tables écrites vivent dans un schéma jetable placé devant `public` dans le search_path :
 * la base partagée n'est jamais modifiée. Sans base joignable, la suite est ignorée.
 */
const BASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:54329/anywhen";
const SCHEMA = `worker_test_${process.pid}`;

async function reachable(): Promise<boolean> {
  const client = new pg.Client({ connectionString: BASE_URL, connectionTimeoutMillis: 1500 });
  try {
    await client.connect();
    await client.query("select 1 from fare_quotes limit 0");
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

const hasDb = await reachable();
const log = createLogger("silent");

describe.skipIf(!hasDb)("jobs d'ingestion contre Postgres (MockProvider)", () => {
  let pool: Pool;
  const registry = new ProviderRegistry({ usage: new MemoryUsageSink(), liveAllowed: false, dailyLiveBudgetChf: 0 });
  registry.register(new MockProvider({ id: "travelpayouts" }), { ratePerSec: 10_000, burst: 10_000 });
  const ctx = () => ({ pool, log, registry });

  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: BASE_URL });
    await admin.connect();
    await admin.query(`create schema ${SCHEMA}`);
    for (const t of ["fare_quotes", "fare_history", "searches", "cluster_airports", "destinations_meta"]) {
      await admin.query(`create table ${SCHEMA}.${t} (like public.${t} including all)`);
    }
    // Plan réduit : 2 aéroports du cluster × 3 destinations (les fixtures couvrent GVA et ZRH → BKK).
    await admin.query(`insert into ${SCHEMA}.cluster_airports (cluster_id, iata) values ('gva','GVA'), ('gva','ZRH')`);
    await admin.query(`insert into ${SCHEMA}.destinations_meta (city_code, country) values ('BKK','TH'), ('TYO','JP'), ('GVA','CH')`);
    await admin.end();
    const url = new URL(BASE_URL);
    url.searchParams.set("options", `-c search_path=${SCHEMA},public`);
    pool = createPool(url.toString(), { applicationName: "anywhen-worker-test" });
  });

  afterAll(async () => {
    await pool?.end();
    const admin = new pg.Client({ connectionString: BASE_URL });
    await admin.connect();
    await admin.query(`drop schema if exists ${SCHEMA} cascade`);
    await admin.end();
  });

  const count = async (table: string) => Number((await pool.query(`select count(*)::int as n from ${table}`)).rows[0].n);

  it("ingest-cluster-routes : insère les prix des fixtures, expires_at à 48 h", async () => {
    const stats = await runIngestClusterRoutes(ctx());
    // 2 origines × 2 destinations (GVA → GVA exclu… ZRH → GVA gardé) : GVA→BKK,TYO ; ZRH→BKK,TYO,GVA = 5 routes
    expect(stats.planned).toBe(5 * 12 * 2 * 2);
    expect(stats).toMatchObject({ done: stats.planned, failed: 0 });
    expect(stats.inserted).toBeGreaterThan(0);
    expect(await count("fare_quotes")).toBe(stats.inserted);
    const check = await pool.query(
      `select count(*) filter (where expires_at - observed_at <> interval '48 hours')::int as bad_ttl,
              count(*) filter (where source <> 'travelpayouts' or price_cents <= 0 or orig_currency is null)::int as bad_row,
              count(distinct cabin)::int as cabins, count(*) filter (where return_date is null)::int as ow
       from fare_quotes`,
    );
    expect(check.rows[0]).toMatchObject({ bad_ttl: 0, bad_row: 0, cabins: 2 });
    expect(check.rows[0].ow).toBeGreaterThan(0);
    // Rien n'a fui dans la table partagée.
    expect(Number((await pool.query("select count(*)::int as n from public.fare_quotes where source_ref like 'mock:%' and observed_at > now() - interval '1 minute'")).rows[0].n)).toBe(0);
  });

  it("idempotence : rejouer l'ingestion ne crée aucune ligne", async () => {
    const before = await count("fare_quotes");
    const stats = await runIngestClusterRoutes(ctx());
    expect(stats.inserted).toBe(0);
    expect(stats.refreshed).toBeGreaterThan(0);
    expect(await count("fare_quotes")).toBe(before);
  });

  it("ingest-demand : rafraîchit les routes cherchées ces 7 derniers jours", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const inSixMonths = new Date(Date.now() + 180 * 86_400_000).toISOString().slice(0, 10);
    const constraints = { mode: "known", origins: { cluster: "gva", includeNearby: true, maxGroundMin: 300 }, destinations: { airports: ["BKK"], includeNearby: false }, dates: { departFrom: today, departTo: inSixMonths, stayMinDays: 7, stayMaxDays: 21 }, cabin: "economy" };
    await pool.query("insert into searches (mode, constraints) values ('known', $1), ('known', $1)", [JSON.stringify(constraints)]);
    await pool.query("insert into searches (mode, constraints, created_at) values ('known', $1, now() - interval '9 days')", [JSON.stringify({ ...constraints, destinations: { airports: ["NRT"], includeNearby: false } })]);
    const stats = await runIngestDemand(ctx());
    expect(stats.planned).toBeGreaterThanOrEqual(2 * 6); // GVA et ZRH → BKK, au moins 6 mois ; NRT trop ancien
    expect(stats.planned).toBeLessThanOrEqual(2 * 7);
    expect(stats).toMatchObject({ failed: 0, inserted: 0 });
    expect(stats.refreshed).toBeGreaterThan(0);
  });

  it("build-history : agrégats cohérents aux 3 niveaux de route", async () => {
    const { rows } = await runBuildHistory(ctx());
    expect(rows).toBeGreaterThan(0);
    expect(await count("fare_history")).toBe(rows);

    const levels = await pool.query<{ route_level: number; keys: string[]; n: number }>(
      "select route_level, array_agg(distinct route_key order by route_key) as keys, sum(n)::int as n from fare_history group by 1 order by 1",
    );
    const total = await count("fare_quotes");
    expect(levels.rows.map((r) => r.route_level)).toEqual([1, 2, 3]);
    expect(levels.rows.map((r) => r.n)).toEqual([total, total, total]); // chaque prix compte une fois par niveau
    expect(levels.rows[0]!.keys).toContain("GVA-BKK");
    expect(levels.rows[1]!.keys).toContain("CH-TH");
    expect(levels.rows[2]!.keys).toContain("europe-west>asia-southeast");

    const order = await pool.query("select count(*)::int as bad from fare_history where not (min_cents <= p05 and p05 <= p10 and p10 <= p25 and p25 <= p50 and p50 <= p75) or n < 1 or month not between 1 and 12 or lead_bucket not between 0 and 4");
    expect(order.rows[0].bad).toBe(0);

    // Une clé recalculée à la main, avec leadBucket() du moteur : même n, même min, même médiane.
    const quotes = await pool.query<{ depart_date: string; observed: string; price_cents: number }>(
      `select depart_date, (observed_at at time zone 'UTC')::date as observed, price_cents
       from fare_quotes where origin = 'GVA' and destination = 'BKK' and cabin = 'economy' and return_date is not null`,
    );
    const groups = new Map<string, number[]>();
    for (const q of quotes.rows) {
      const key = `${Number(q.depart_date.slice(5, 7))}|${leadBucket(daysBetween(q.observed, q.depart_date))}`;
      groups.set(key, [...(groups.get(key) ?? []), q.price_cents]);
    }
    const history = await pool.query<{ month: number; lead_bucket: number; n: number; min_cents: number; p50: number }>(
      "select month, lead_bucket, n, min_cents, p50 from fare_history where route_key = 'GVA-BKK' and route_level = 1 and cabin = 'economy' and trip_type = 'rt'",
    );
    expect(history.rows.length).toBe(groups.size);
    expect(groups.size).toBeGreaterThan(0);
    for (const h of history.rows) {
      const prices = groups.get(`${h.month}|${h.lead_bucket}`)!.sort((a, b) => a - b);
      const mid = (prices.length - 1) / 2;
      const median = Math.round((prices[Math.floor(mid)]! + prices[Math.ceil(mid)]!) / 2);
      expect([h.n, h.min_cents]).toEqual([prices.length, prices[0]]);
      expect(Math.abs(h.p50 - median)).toBeLessThanOrEqual(1);
    }
  });

  it("build-history est rejouable (upsert)", async () => {
    const before = await count("fare_history");
    await runBuildHistory(ctx());
    expect(await count("fare_history")).toBe(before);
  });

  it("prune-quotes : supprime seulement les prix expirés depuis plus de 30 jours", async () => {
    const before = await count("fare_quotes");
    await pool.query("update fare_quotes set expires_at = now() - interval '31 days' where id in (select id from fare_quotes order by id limit 7)");
    await pool.query("update fare_quotes set expires_at = now() - interval '29 days' where id in (select id from fare_quotes order by id desc limit 5)");
    expect(await runPruneQuotes(ctx())).toEqual({ deleted: 7 });
    expect(await count("fare_quotes")).toBe(before - 7);
    expect(await count("fare_history")).toBeGreaterThan(0); // l'historique survit à la purge
  });

  it("un fournisseur en panne n'arrête pas le plan ; le coupe-circuit, si", async () => {
    const failing: FareProvider = { id: "travelpayouts", kind: "cache", costPerCallMicroChf: 0, search: () => Promise.reject(new Error("panne")), health: () => Promise.resolve(false) };
    const broken = new ProviderRegistry({ usage: new MemoryUsageSink(), liveAllowed: false, dailyLiveBudgetChf: 0, sleep: async () => {}, maxAttempts: 1, breakerFailures: 3 });
    broken.register(failing, { ratePerSec: 10_000, burst: 10_000 });
    const requests = Array.from({ length: 10 }, (_, i) => ({ origin: "GVA", destination: "BKK", month: `2027-${String(i + 1).padStart(2, "0")}`, cabin: "economy" as const, oneWay: false }));
    const stats = await runPlan("test", requests, { pool, log, registry: broken, currency: "CHF" });
    expect(stats).toMatchObject({ done: 0, failed: 4, stopped: "circuit_open" });
  });

  it("l'heure limite arrête le plan proprement", async () => {
    const stats = await runPlan("test", [{ origin: "GVA", destination: "BKK", month: "2027-01", cabin: "economy", oneWay: false }], { pool, log, registry, currency: "CHF", deadlineMs: Date.now() - 1 });
    expect(stats).toMatchObject({ done: 0, stopped: "deadline" });
  });

  it("upsertFares accepte un lot vide", async () => {
    expect(await upsertFares(pool, [])).toEqual({ inserted: 0, refreshed: 0 });
  });

  it("createRegistry : MockProvider par défaut, et les jobs passent par lui", async () => {
    const env = parseWorkerEnv({ NODE_ENV: "test", DATABASE_URL: BASE_URL, TRAVELPAYOUTS_TOKEN: "jeton-ignore-en-test" });
    const reg = createRegistry({ pool, env, log, usage: new MemoryUsageSink() });
    expect(reg.get("travelpayouts")).toBeInstanceOf(MockProvider);
  });
});
