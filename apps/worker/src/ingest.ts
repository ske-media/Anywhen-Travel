import { expiresAt } from "@anywhen/engine";
import { ProviderError } from "@anywhen/providers";
import type { Cabin, FareQuery, NormalizedFare, ProviderRegistry } from "@anywhen/providers";
import type { Pool } from "@anywhen/db";
import type { Logger } from "./logger";

/** Logique commune aux jobs d'ingestion (SPEC.md §8). Les fonctions sans `pool` sont pures. */

export interface IngestRequest {
  origin: string;
  destination: string;
  /** AAAA-MM */
  month: string;
  cabin: Cabin;
  oneWay: boolean;
}

/** Les `count` prochains mois (AAAA-MM), mois courant inclus. `today` au format AAAA-MM-JJ. */
export function monthsAhead(today: string, count: number): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 + i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export interface ClusterOrigin {
  iata: string;
  /** Code ville de l'aéroport : on ne cherche pas GVA → GVA. */
  cityCode?: string | null;
}

/**
 * Plan de `ingest-cluster-routes` : aéroports du cluster × destinations × mois × cabines × (AR, aller simple).
 * Ordre : mois d'abord, pour que les mois proches de toutes les routes passent avant les mois lointains.
 */
export function planClusterRequests(input: {
  origins: ClusterOrigin[];
  destinations: string[];
  months: string[];
  cabins: readonly Cabin[];
}): IngestRequest[] {
  const out: IngestRequest[] = [];
  const seen = new Set<string>();
  for (const month of input.months) {
    for (const cabin of input.cabins) {
      for (const oneWay of [false, true]) {
        for (const o of input.origins) {
          const origin = o.iata.trim().toUpperCase();
          for (const d of input.destinations) {
            const destination = d.trim().toUpperCase();
            if (destination === origin || destination === o.cityCode?.trim().toUpperCase()) continue;
            const key = `${origin}|${destination}|${month}|${cabin}|${oneWay}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ origin, destination, month, cabin, oneWay });
          }
        }
      }
    }
  }
  return out;
}

/** Décale le début du plan : si la nuit ne suffit pas, ce ne sont pas toujours les mêmes routes qui sautent. */
export function rotatePlan<T>(plan: T[], offset: number): T[] {
  if (plan.length === 0) return plan;
  const k = ((Math.trunc(offset) % plan.length) + plan.length) % plan.length;
  return [...plan.slice(k), ...plan.slice(0, k)];
}

export function toFareQuery(r: IngestRequest, currency: string, market?: string): FareQuery {
  return { origin: r.origin, destination: r.destination, departMonth: r.month, oneWay: r.oneWay, cabin: r.cabin, adults: 1, currency, ...(market ? { market } : {}) };
}

/** Clé d'idempotence du §8 : (source, origin, destination, depart_date, return_date, cabin, carriers, price). */
export function fareKey(f: NormalizedFare): string {
  return [f.source, f.origin, f.destination, f.departDate, f.returnDate ?? "", f.cabin, f.carriers.join(","), f.priceCents].join("|");
}

export interface QuoteRow {
  origin: string;
  destination: string;
  depart_date: string;
  return_date: string | null;
  cabin: Cabin;
  carriers: string[];
  stops: number;
  duration_min: number | null;
  depart_time: string | null;
  arrive_time: string | null;
  segments: unknown;
  price_cents: number;
  orig_price: number;
  orig_currency: string;
  baggage_included: boolean | null;
  market: string | null;
  source: string;
  source_ref: string | null;
  observed_at: string;
  expires_at: string;
}

const IATA = /^[A-Z]{3}$/;
const CARRIER = /^[A-Z0-9]{2}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^\d{2}:\d{2}$/;

/**
 * Tarifs normalisés → lignes `fare_quotes` : lignes invalides écartées, doublons de clé fusionnés
 * (on garde l'observation la plus récente), `expires_at` selon le niveau tiède du §7.1.
 */
export function toQuoteRows(fares: NormalizedFare[]): QuoteRow[] {
  const byKey = new Map<string, NormalizedFare>();
  for (const f of fares) {
    if (!IATA.test(f.origin) || !IATA.test(f.destination) || !ISO_DAY.test(f.departDate)) continue;
    if (f.returnDate !== undefined && !ISO_DAY.test(f.returnDate)) continue;
    if (!Number.isInteger(f.priceCents) || f.priceCents <= 0 || !(f.origPrice > 0)) continue;
    if (!/^[A-Z]{3}$/.test(f.origCurrency) || Number.isNaN(Date.parse(f.observedAt))) continue;
    const clean = { ...f, carriers: f.carriers.filter((c) => CARRIER.test(c)) };
    const key = fareKey(clean);
    const prev = byKey.get(key);
    if (!prev || prev.observedAt < clean.observedAt) byKey.set(key, clean);
  }
  return [...byKey.values()].map((f) => {
    const observed = new Date(f.observedAt);
    return {
      origin: f.origin,
      destination: f.destination,
      depart_date: f.departDate,
      return_date: f.returnDate ?? null,
      cabin: f.cabin,
      carriers: f.carriers,
      stops: f.stops,
      duration_min: f.durationMin ?? null,
      depart_time: f.departTime && HHMM.test(f.departTime) ? f.departTime : null,
      arrive_time: f.arriveTime && HHMM.test(f.arriveTime) ? f.arriveTime : null,
      segments: f.segments ?? null,
      price_cents: f.priceCents,
      orig_price: f.origPrice,
      orig_currency: f.origCurrency,
      baggage_included: f.baggageIncluded ?? null,
      market: f.market && /^[a-zA-Z]{2}$/.test(f.market) ? f.market.toLowerCase() : null,
      source: f.source,
      source_ref: f.sourceRef ?? null,
      observed_at: observed.toISOString(),
      // Niveau tiède (§7.1) : les prix en cache expirent 48 h après leur observation.
      expires_at: (expiresAt("warm", observed) ?? observed).toISOString(),
    };
  });
}

/** Upsert sur la clé d'idempotence (§8). Rejouer la même ingestion ne crée aucune ligne. */
export const UPSERT_QUOTES_SQL = `
insert into fare_quotes (origin, destination, depart_date, return_date, cabin, carriers, stops, duration_min,
  depart_time, arrive_time, segments, price_cents, orig_price, orig_currency, baggage_included, market,
  source, source_ref, observed_at, expires_at)
select r.origin, r.destination, r.depart_date, r.return_date, r.cabin, r.carriers::char(2)[], r.stops, r.duration_min,
  r.depart_time, r.arrive_time, r.segments, r.price_cents, r.orig_price, r.orig_currency, r.baggage_included, r.market,
  r.source, r.source_ref, r.observed_at, r.expires_at
from jsonb_to_recordset($1::jsonb) as r(origin char(3), destination char(3), depart_date date, return_date date,
  cabin cabin, carriers text[], stops smallint, duration_min int, depart_time time, arrive_time time, segments jsonb,
  price_cents int, orig_price numeric(12,2), orig_currency char(3), baggage_included boolean, market char(2),
  source fare_source, source_ref text, observed_at timestamptz, expires_at timestamptz)
on conflict (source, origin, destination, depart_date, return_date, cabin, carriers, price_cents) do update set
  observed_at = greatest(fare_quotes.observed_at, excluded.observed_at),
  expires_at = greatest(fare_quotes.expires_at, excluded.expires_at),
  source_ref = coalesce(excluded.source_ref, fare_quotes.source_ref),
  stops = excluded.stops,
  duration_min = coalesce(excluded.duration_min, fare_quotes.duration_min),
  depart_time = coalesce(excluded.depart_time, fare_quotes.depart_time),
  market = coalesce(excluded.market, fare_quotes.market)
returning (xmax = 0) as inserted`;

export async function upsertFares(pool: Pool, fares: NormalizedFare[]): Promise<{ inserted: number; refreshed: number }> {
  const rows = toQuoteRows(fares);
  if (rows.length === 0) return { inserted: 0, refreshed: 0 };
  const res = await pool.query<{ inserted: boolean }>(UPSERT_QUOTES_SQL, [JSON.stringify(rows)]);
  const inserted = res.rows.filter((r) => r.inserted).length;
  return { inserted, refreshed: res.rows.length - inserted };
}

export interface IngestStats {
  planned: number;
  done: number;
  failed: number;
  fares: number;
  inserted: number;
  refreshed: number;
  /** Raison de l'arrêt anticipé, s'il y en a un. */
  stopped?: "deadline" | "circuit_open" | "budget_exceeded" | "unknown_provider" | "aborted";
}

export interface RunPlanDeps {
  pool: Pool;
  log: Logger;
  registry: ProviderRegistry;
  providerId?: string;
  currency: string;
  market?: string;
  /** Heure limite (ms epoch) : le plan s'arrête proprement, le reste passera au prochain passage. */
  deadlineMs?: number;
  now?: () => number;
  signal?: AbortSignal;
}

const STOP_CODES = new Set(["circuit_open", "budget_exceeded", "unknown_provider", "live_not_allowed", "aborted"]);

/**
 * Exécute un plan, requête après requête, toujours à travers le ProviderRegistry :
 * c'est son seau à jetons qui étale les appels et fait respecter la limite de débit.
 * Une requête en échec n'arrête pas le plan ; un coupe-circuit ouvert, si.
 */
export async function runPlan(job: string, requests: IngestRequest[], deps: RunPlanDeps): Promise<IngestStats> {
  const now = deps.now ?? Date.now;
  const providerId = deps.providerId ?? "travelpayouts";
  const stats: IngestStats = { planned: requests.length, done: 0, failed: 0, fares: 0, inserted: 0, refreshed: 0 };
  for (const r of requests) {
    if (deps.signal?.aborted) {
      stats.stopped = "aborted";
      break;
    }
    if (deps.deadlineMs !== undefined && now() >= deps.deadlineMs) {
      stats.stopped = "deadline";
      break;
    }
    try {
      const fares = await deps.registry.search(providerId, toFareQuery(r, deps.currency, deps.market), deps.signal ? { signal: deps.signal } : {});
      const { inserted, refreshed } = await upsertFares(deps.pool, fares);
      stats.done += 1;
      stats.fares += fares.length;
      stats.inserted += inserted;
      stats.refreshed += refreshed;
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      stats.failed += 1;
      if (STOP_CODES.has(err.code)) {
        stats.stopped = err.code === "live_not_allowed" ? "unknown_provider" : (err.code as IngestStats["stopped"]);
        deps.log.warn({ job, code: err.code, request: r }, "ingestion interrompue");
        break;
      }
      deps.log.debug({ job, code: err.code, request: r }, "requête en échec, on continue");
    }
  }
  deps.log.info({ job, ...stats }, "ingestion terminée");
  return stats;
}
