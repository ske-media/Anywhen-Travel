import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ENGINE } from "@anywhen/config";
import type { SearchConstraints } from "@anywhen/contracts";
import type {
  GraphSnapshot,
  SnapshotAirport,
  SnapshotCluster,
  SnapshotGroundLink,
  SnapshotHistoryRow,
  SnapshotQuote,
} from "@anywhen/engine";
import { AIRPORT_COLUMNS, cleanAirport, type AirportRow } from "./places";

const DAY_MS = 86_400_000;
const REFERENCE_PAD_DAYS = ENGINE.referenceDateWindowDays;
export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

interface ClusterData {
  cluster: SnapshotCluster;
  groundLinks: SnapshotGroundLink[];
  baggageFees: GraphSnapshot["baggageFees"];
}

// Référentiel quasi statique : cache mémoire (§9.3 « rechargé toutes les 15 min »).
const clusterCache = new Map<string, { at: number; data: ClusterData }>();
const REFERENCE_TTL_MS = 15 * 60_000;

async function loadCluster(supabase: SupabaseClient, clusterId: string): Promise<ClusterData> {
  const hit = clusterCache.get(clusterId);
  if (hit && Date.now() - hit.at < REFERENCE_TTL_MS) return hit.data;
  const [c, members, links, fees] = await Promise.all([
    supabase.from("clusters").select("id,home_iata").eq("id", clusterId).maybeSingle(),
    supabase.from("cluster_airports").select("iata").eq("cluster_id", clusterId),
    supabase.from("ground_links").select("from_code,to_code,mode,duration_min,price_cents").limit(2000),
    supabase.from("baggage_fees").select("carrier,checked_fee_cents,cabin_fee_cents").limit(1000),
  ]);
  const err = c.error ?? members.error ?? links.error ?? fees.error;
  if (err) throw new Error(`référentiel: ${err.message}`);
  if (!c.data) throw new Error(`cluster inconnu: ${clusterId}`);
  const data: ClusterData = {
    cluster: {
      id: String(c.data.id),
      homeIata: String(c.data.home_iata).trim(),
      airports: (members.data ?? []).map((m) => String(m.iata).trim()),
    },
    groundLinks: (links.data ?? []).map((l) => ({
      from: String(l.from_code).trim(),
      to: String(l.to_code).trim(),
      mode: l.mode as SnapshotGroundLink["mode"],
      durationMin: Number(l.duration_min),
      priceCents: l.price_cents == null ? null : Number(l.price_cents),
    })),
    baggageFees: Object.fromEntries(
      (fees.data ?? []).map((f) => [
        String(f.carrier).trim(),
        { checkedFeeCents: Number(f.checked_fee_cents), cabinFeeCents: Number(f.cabin_fee_cents) },
      ]),
    ),
  };
  clusterCache.set(clusterId, { at: Date.now(), data });
  return data;
}

const toSnapshotAirport = (a: AirportRow): SnapshotAirport => ({
  iata: a.iata,
  name: a.name,
  city: a.city,
  cityCode: a.city_code,
  country: a.country,
  region: a.region,
  lat: a.lat,
  lon: a.lon,
  timezone: a.timezone,
});

const hhmm = (t: unknown): string | null => (typeof t === "string" && t.length >= 5 ? t.slice(0, 5) : null);

function toQuote(r: Record<string, unknown>): SnapshotQuote {
  return {
    id: Number(r.id),
    origin: String(r.origin).trim(),
    destination: String(r.destination).trim(),
    departDate: String(r.depart_date),
    returnDate: r.return_date ? String(r.return_date) : null,
    cabin: r.cabin as SnapshotQuote["cabin"],
    carriers: Array.isArray(r.carriers) ? r.carriers.map((c) => String(c).trim()) : [],
    stops: Number(r.stops ?? 0),
    durationMin: r.duration_min == null ? null : Number(r.duration_min),
    departTime: hhmm(r.depart_time),
    arriveTime: hhmm(r.arrive_time),
    arriveDayOffset: r.arrive_day_offset == null ? null : Number(r.arrive_day_offset),
    priceCents: Number(r.price_cents),
    origPrice: Number(r.orig_price),
    origCurrency: String(r.orig_currency).trim(),
    baggageIncluded: r.baggage_included == null ? null : Boolean(r.baggage_included),
    market: r.market ? String(r.market).trim() : null,
    source: String(r.source),
    sourceRef: r.source_ref ? String(r.source_ref) : null,
    observedAt: new Date(String(r.observed_at)).toISOString(),
    verified: Boolean(r.verified),
    expiresAt: new Date(String(r.expires_at)).toISOString(),
  };
}

function toHistory(r: Record<string, unknown>): SnapshotHistoryRow {
  const n = (v: unknown) => (v == null ? null : Number(v));
  return {
    routeKey: String(r.route_key),
    routeLevel: Number(r.route_level) as 1 | 2 | 3,
    cabin: r.cabin as SnapshotHistoryRow["cabin"],
    month: Number(r.month),
    leadBucket: Number(r.lead_bucket),
    tripType: r.trip_type as "ow" | "rt",
    n: Number(r.n),
    p05: n(r.p05),
    p10: n(r.p10),
    p25: n(r.p25),
    p50: n(r.p50),
    p75: n(r.p75),
    minCents: n(r.min_cents),
  };
}

/** Clés `fare_history` des trois niveaux (§9.7), dans les deux sens. */
export function historyKeys(origins: SnapshotAirport[], dests: SnapshotAirport[]): string[] {
  const keys = new Set<string>();
  for (const o of origins) {
    for (const d of dests) {
      keys.add(`${o.iata}-${d.iata}`).add(`${d.iata}-${o.iata}`);
      keys.add(`${o.country}-${d.country}`).add(`${d.country}-${o.country}`);
      if (o.region && d.region) keys.add(`${o.region}>${d.region}`).add(`${d.region}>${o.region}`);
    }
  }
  return [...keys];
}

export interface LoadedSnapshot {
  snapshot: GraphSnapshot;
  /** Vrai si au moins un prix vient du jeu de démonstration (source_ref 'demo'). */
  demo: boolean;
}

/**
 * Charge depuis Supabase (clé publique) tout ce dont le moteur a besoin pour UNE recherche « Je sais où ».
 * Le moteur reste pur : aucune I/O chez lui.
 */
export async function loadSnapshot(
  supabase: SupabaseClient,
  c: SearchConstraints,
  destAirports: AirportRow[],
  now = new Date(),
): Promise<LoadedSnapshot> {
  const clusterId = c.origins.cluster ?? "gva";
  const ref = await loadCluster(supabase, clusterId);
  const originCodes = c.origins.airports?.length
    ? c.origins.airports
    : c.origins.includeNearby
      ? ref.cluster.airports
      : [ref.cluster.homeIata];

  const { data: originRows, error: oErr } = await supabase
    .from("airports")
    .select(AIRPORT_COLUMNS)
    .in("iata", [...new Set([...originCodes, ref.cluster.homeIata])]);
  if (oErr) throw new Error(`airports: ${oErr.message}`);
  const origins = (originRows ?? []).map(cleanAirport).map(toSnapshotAirport);
  const dests = destAirports.map(toSnapshotAirport);

  const roundTrip = c.dates.stayMinDays !== undefined || c.dates.stayMaxDays !== undefined;
  const stayMin = c.dates.stayMinDays ?? 0;
  const stayMax = c.dates.stayMaxDays ?? stayMin;
  const keys = historyKeys(origins, dests);
  const chunks: string[][] = [];
  for (let i = 0; i < keys.length; i += 120) chunks.push(keys.slice(i, i + 120));

  const [quotesRes, ...historyRes] = await Promise.all([
    supabase.rpc("api_search_quotes", {
      p_origins: origins.map((o) => o.iata),
      p_dests: dests.map((d) => d.iata),
      // ± 3 jours : la référence §9.8 compare aux mêmes dates ± 3 jours.
      p_out_from: addDays(c.dates.departFrom, -REFERENCE_PAD_DAYS),
      p_out_to: addDays(c.dates.departTo, REFERENCE_PAD_DAYS),
      p_in_from: roundTrip ? addDays(c.dates.departFrom, stayMin - REFERENCE_PAD_DAYS) : null,
      // + 6 : marge de la référence, plus l'aller qui peut arriver un ou deux jours après le départ.
      p_in_to: roundTrip ? addDays(c.dates.departTo, stayMax + 2 * REFERENCE_PAD_DAYS) : null,
      p_cabin: c.cabin,
    }),
    ...chunks.map((k) => supabase.from("fare_history").select("*").in("route_key", k).eq("cabin", c.cabin).limit(5000)),
  ]);
  if (quotesRes.error) throw new Error(`api_search_quotes: ${quotesRes.error.message}`);
  const rawQuotes = (quotesRes.data ?? []) as Record<string, unknown>[];
  const history: SnapshotHistoryRow[] = [];
  for (const h of historyRes) {
    if (h.error) throw new Error(`fare_history: ${h.error.message}`);
    for (const r of h.data ?? []) history.push(toHistory(r));
  }

  const airports: Record<string, SnapshotAirport> = {};
  for (const a of [...origins, ...dests]) airports[a.iata] = a;

  return {
    snapshot: {
      now: now.toISOString(),
      quotes: rawQuotes.map(toQuote),
      airports,
      clusters: { [ref.cluster.id]: ref.cluster },
      groundLinks: ref.groundLinks,
      history,
      baggageFees: ref.baggageFees,
    },
    demo: rawQuotes.some((q) => q.source_ref === "demo"),
  };
}
