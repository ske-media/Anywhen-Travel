import { z } from "zod";
import { absolutizeAviasalesLink } from "./links";
import { ProviderError } from "./types";
import type { CallContext, Cabin, FareProvider, FareQuery, NormalizedFare } from "./types";

/**
 * Adaptateur Travelpayouts / Aviasales Data API (SPEC.md §7.3) : prix en cache, gratuits.
 *
 * État de la vérification de la doc (détail dans SPEC.md §21) :
 *  - confirmé : `GET /aviasales/v3/prices_for_dates` (paramètres et forme de la réponse),
 *    existence de `get_latest_prices` et `grouped_prices`, HTTP 429 + en-têtes `X-Rate-Limit*` ;
 *  - NON vérifié : paramètres exacts de `grouped_prices` et `get_latest_prices`, `trip_class`,
 *    paramètre `market`, devise CHF acceptée. Aucun appel réel n'a pu être fait depuis l'environnement de dev.
 * L'API de recherche live d'Aviasales n'est PAS utilisée (réservée aux projets ≥ 50 000 MAU).
 */

/** Taux de change : 1 unité de devise = X CHF (table `fx_rates`). Clés en majuscules. */
export type FxTable = Readonly<Record<string, number>>;

export const TRAVELPAYOUTS_BASE_URL = "https://api.travelpayouts.com";

export interface TravelpayoutsOptions {
  token: string;
  /** Table de change, ou fonction qui la fournit (relue à chaque appel). */
  fx: FxTable | (() => FxTable | Promise<FxTable>);
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  /** Marqueur d'affiliation ajouté aux liens profonds. */
  marker?: string;
  now?: () => number;
  timeoutMs?: number;
  /** Nombre de résultats demandés par appel (max documenté : 1000). */
  limit?: number;
}

const num = z.number().finite();
const optNum = num.nullish();
const optStr = z.string().nullish();

/** Élément de `prices_for_dates` et de `grouped_prices` (forme confirmée pour le premier). */
export const pricesForDatesItemSchema = z.object({
  origin: z.string(),
  destination: z.string(),
  origin_airport: optStr,
  destination_airport: optStr,
  price: num.positive(),
  airline: optStr,
  flight_number: z.union([z.string(), z.number()]).nullish(),
  departure_at: z.string(),
  return_at: optStr,
  transfers: optNum,
  return_transfers: optNum,
  duration: optNum,
  duration_to: optNum,
  duration_back: optNum,
  link: optStr,
});
export type PricesForDatesItem = z.infer<typeof pricesForDatesItemSchema>;

/** Élément de `get_latest_prices` (forme héritée de `/v2/prices/latest`, NON vérifiée pour la v3). */
export const latestPricesItemSchema = z.object({
  origin: z.string(),
  destination: z.string(),
  value: num.positive(),
  trip_class: optNum,
  depart_date: z.string(),
  return_date: optStr,
  number_of_changes: optNum,
  found_at: optStr,
  duration: optNum,
  gate: optStr,
});
export type LatestPricesItem = z.infer<typeof latestPricesItemSchema>;

const envelopeSchema = z.object({
  success: z.boolean().optional(),
  data: z.unknown(),
  currency: z.string().optional(),
  error: z.unknown().optional(),
});

/** `trip_class` Travelpayouts : 0 éco, 1 business, 2 first. Pas de premium économie. */
export const TRIP_CLASS: Partial<Record<Cabin, 0 | 1 | 2>> = { economy: 0, business: 1, first: 2 };
const CABIN_BY_TRIP_CLASS: Record<number, Cabin> = { 0: "economy", 1: "business", 2: "first" };

export interface NormalizeContext {
  currency: string;
  fx: FxTable;
  adults: number;
  cabin: Cabin;
  market?: string;
  marker?: string;
  /** Instant de l'appel (ms) : sert de date d'observation quand l'API n'en donne pas. */
  now: number;
}

/** Convertit un montant en centimes de CHF. Lève si le taux manque : pas de prix inventé. */
export function toChfCents(amount: number, currency: string, fx: FxTable): number {
  const cur = currency.toUpperCase();
  const rate = cur === "CHF" ? 1 : fx[cur];
  if (rate === undefined || !Number.isFinite(rate) || rate <= 0) {
    throw new ProviderError("upstream", "travelpayouts", `Taux de change absent pour ${cur}`);
  }
  return Math.round(amount * rate * 100);
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const datePart = (iso: string) => iso.slice(0, 10);
const timePart = (iso: string) => (/T\d{2}:\d{2}/.test(iso) ? iso.slice(11, 16) : undefined);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** `prices_for_dates` / `grouped_prices` → NormalizedFare. Fonction pure. null si la ligne est inexploitable. */
export function normalizePricesForDatesItem(raw: unknown, c: NormalizeContext): NormalizedFare | null {
  const parsed = pricesForDatesItemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const it = parsed.data;
  const departDate = datePart(it.departure_at);
  if (!ISO_DAY.test(departDate)) return null;
  const returnDate = it.return_at ? datePart(it.return_at) : undefined;
  const origin = (it.origin_airport ?? it.origin).toUpperCase();
  const destination = (it.destination_airport ?? it.destination).toUpperCase();
  if (origin.length !== 3 || destination.length !== 3) return null;
  const currency = c.currency.toUpperCase();
  const total = it.price * c.adults;
  const durationMin = it.duration_to ?? (returnDate ? undefined : it.duration) ?? undefined;
  const departTime = timePart(it.departure_at);
  return {
    origin,
    destination,
    departDate,
    ...(returnDate ? { returnDate } : {}),
    cabin: c.cabin,
    carriers: it.airline ? [it.airline.toUpperCase()] : [],
    stops: Math.max(0, Math.round(it.transfers ?? 0)),
    ...(durationMin && durationMin > 0 ? { durationMin: Math.round(durationMin) } : {}),
    ...(departTime ? { departTime } : {}),
    priceCents: toChfCents(total, currency, c.fx),
    origPrice: round2(total),
    origCurrency: currency,
    ...(c.market ? { market: c.market } : {}),
    source: "travelpayouts",
    ...(it.link ? { sourceRef: it.link, deepLink: absolutizeAviasalesLink(it.link, c.marker) } : {}),
    // L'API ne date pas chaque prix : au plus tôt l'instant de l'appel (le prix peut avoir jusqu'à 48 h).
    observedAt: new Date(c.now).toISOString(),
  };
}

/** `get_latest_prices` → NormalizedFare. Fonction pure. */
export function normalizeLatestPricesItem(raw: unknown, c: NormalizeContext): NormalizedFare | null {
  const parsed = latestPricesItemSchema.safeParse(raw);
  if (!parsed.success) return null;
  const it = parsed.data;
  if (!ISO_DAY.test(it.depart_date)) return null;
  const cabin = it.trip_class === null || it.trip_class === undefined ? c.cabin : CABIN_BY_TRIP_CLASS[it.trip_class];
  if (!cabin || cabin !== c.cabin) return null;
  const origin = it.origin.toUpperCase();
  const destination = it.destination.toUpperCase();
  if (origin.length !== 3 || destination.length !== 3) return null;
  const currency = c.currency.toUpperCase();
  const total = it.value * c.adults;
  const found = it.found_at ? Date.parse(it.found_at) : NaN;
  const returnDate = it.return_date && ISO_DAY.test(it.return_date) ? it.return_date : undefined;
  return {
    origin,
    destination,
    departDate: it.depart_date,
    ...(returnDate ? { returnDate } : {}),
    cabin,
    carriers: [],
    stops: Math.max(0, Math.round(it.number_of_changes ?? 0)),
    priceCents: toChfCents(total, currency, c.fx),
    origPrice: round2(total),
    origCurrency: currency,
    ...(c.market ? { market: c.market } : {}),
    source: "travelpayouts",
    ...(it.gate ? { sourceRef: `gate:${it.gate}` } : {}),
    observedAt: new Date(Number.isFinite(found) ? Math.min(found, c.now) : c.now).toISOString(),
  };
}

/** `data` est un tableau (prices_for_dates, get_latest_prices) ou un objet indexé par date (grouped_prices). */
function dataItems(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") return Object.values(data);
  return [];
}

export type TravelpayoutsEndpoint = "prices_for_dates" | "grouped_prices" | "get_latest_prices";

export interface TravelpayoutsRequest {
  endpoint: TravelpayoutsEndpoint;
  params: Record<string, string>;
}

/**
 * Choisit l'endpoint et les paramètres d'une requête. Fonction pure.
 *  - économie → `prices_for_dates` (jour ou mois) ;
 *  - business / first → `get_latest_prices` avec `trip_class` (seul endpoint v3 qui filtre la classe) ;
 *  - premium économie → null (non couvert par l'API).
 */
export function planTravelpayoutsRequest(q: FareQuery, limit = 1000): TravelpayoutsRequest | null {
  const tripClass = TRIP_CLASS[q.cabin];
  if (tripClass === undefined) return null;
  const currency = q.currency.toLowerCase();
  const common: Record<string, string> = { origin: q.origin.toUpperCase(), currency, limit: String(limit), page: "1" };
  if (q.destination) common.destination = q.destination.toUpperCase();
  if (q.market) common.market = q.market.toLowerCase();
  const period = q.departDate ?? q.departMonth;

  if (tripClass === 0) {
    const params: Record<string, string> = { ...common, one_way: String(q.oneWay), sorting: "price", unique: "false", direct: "false" };
    if (period) params.departure_at = period;
    if (!q.oneWay && q.returnDate) params.return_at = q.returnDate;
    return { endpoint: "prices_for_dates", params };
  }
  const params: Record<string, string> = { ...common, one_way: String(q.oneWay), sorting: "price", trip_class: String(tripClass) };
  if (period) {
    params.period_type = q.departDate ? "day" : "month";
    params.beginning_of_period = q.departDate ?? `${period}-01`;
  } else {
    params.period_type = "year";
  }
  return { endpoint: "get_latest_prices", params };
}

export class TravelpayoutsProvider implements FareProvider {
  readonly id = "travelpayouts" as const;
  readonly kind = "cache" as const;
  readonly costPerCallMicroChf = 0;
  private readonly fetchImpl: typeof fetch;
  private readonly baseUrl: string;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  private readonly limit: number;

  constructor(private readonly options: TravelpayoutsOptions) {
    if (!options.token) throw new Error("TRAVELPAYOUTS_TOKEN manquant");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.baseUrl = (options.baseUrl ?? TRAVELPAYOUTS_BASE_URL).replace(/\/$/, "");
    this.now = options.now ?? Date.now;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.limit = options.limit ?? 1000;
  }

  private async fx(): Promise<FxTable> {
    return typeof this.options.fx === "function" ? await this.options.fx() : this.options.fx;
  }

  /** Appel HTTP. Le jeton part dans l'en-tête `X-Access-Token`, jamais dans l'URL (donc jamais dans les logs). */
  private async call(req: TravelpayoutsRequest, ctx: CallContext): Promise<unknown[]> {
    const url = new URL(`${this.baseUrl}/aviasales/v3/${req.endpoint}`);
    for (const [k, v] of Object.entries(req.params)) url.searchParams.set(k, v);
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signal = ctx.signal ? AbortSignal.any([ctx.signal, timeout]) : timeout;
    let res: Response;
    try {
      res = await this.fetchImpl(url, { headers: { "X-Access-Token": this.options.token, Accept: "application/json" }, signal });
    } catch (err) {
      if (ctx.signal?.aborted) throw new ProviderError("aborted", this.id, "Appel annulé", { cause: err });
      const slow = timeout.aborted;
      throw new ProviderError("upstream", this.id, slow ? `Travelpayouts : délai dépassé (${this.timeoutMs} ms)` : "Travelpayouts : erreur réseau", { cause: err });
    }
    if (res.status === 429) {
      const retryAfter = res.headers.get("Retry-After");
      throw new ProviderError("rate_limited", this.id, `Travelpayouts : limite de débit atteinte (HTTP 429${retryAfter ? `, Retry-After ${retryAfter}` : ""})`);
    }
    if (!res.ok) throw new ProviderError("upstream", this.id, `Travelpayouts : HTTP ${res.status} sur ${req.endpoint}`);
    let body: unknown;
    try {
      body = await res.json();
    } catch (err) {
      throw new ProviderError("upstream", this.id, "Travelpayouts : réponse illisible (JSON attendu)", { cause: err });
    }
    const env = envelopeSchema.safeParse(body);
    if (!env.success) throw new ProviderError("upstream", this.id, "Travelpayouts : enveloppe de réponse inattendue");
    if (env.data.success === false) {
      throw new ProviderError("upstream", this.id, `Travelpayouts : ${typeof env.data.error === "string" ? env.data.error : "échec signalé par l'API"}`);
    }
    return dataItems(env.data.data);
  }

  private async context(q: FareQuery): Promise<NormalizeContext> {
    return {
      currency: q.currency,
      fx: await this.fx(),
      adults: q.adults,
      cabin: q.cabin,
      ...(q.market ? { market: q.market } : {}),
      ...(this.options.marker ? { marker: this.options.marker } : {}),
      now: this.now(),
    };
  }

  async search(q: FareQuery, ctx: CallContext = {}): Promise<NormalizedFare[]> {
    const req = planTravelpayoutsRequest(q, this.limit);
    if (!req) return [];
    const items = await this.call(req, ctx);
    const c = await this.context(q);
    const normalize = req.endpoint === "get_latest_prices" ? normalizeLatestPricesItem : normalizePricesForDatesItem;
    const out: NormalizedFare[] = [];
    for (const raw of items) {
      const fare = normalize(raw, c);
      if (!fare) continue;
      if (q.oneWay !== (fare.returnDate === undefined)) continue;
      out.push(fare);
    }
    return out;
  }

  /**
   * Meilleurs prix groupés par date de départ (`grouped_prices`), économie seulement.
   * Paramètres NON vérifiés dans la doc actuelle : à valider avec un vrai jeton avant usage en production.
   */
  async groupedPrices(q: FareQuery & { destination: string }, ctx: CallContext = {}): Promise<NormalizedFare[]> {
    if (q.cabin !== "economy") return [];
    const params: Record<string, string> = {
      origin: q.origin.toUpperCase(),
      destination: q.destination.toUpperCase(),
      currency: q.currency.toLowerCase(),
      group_by: "departure_at",
      direct: "false",
    };
    const period = q.departDate ?? q.departMonth;
    if (period) params.departure_at = period;
    if (q.market) params.market = q.market.toLowerCase();
    const items = await this.call({ endpoint: "grouped_prices", params }, ctx);
    const c = await this.context(q);
    return items.map((raw) => normalizePricesForDatesItem(raw, c)).filter((f): f is NormalizedFare => f !== null);
  }

  async health(): Promise<boolean> {
    try {
      await this.call({ endpoint: "prices_for_dates", params: { origin: "GVA", destination: "LON", currency: "chf", limit: "1" } }, {});
      return true;
    } catch {
      return false;
    }
  }
}
