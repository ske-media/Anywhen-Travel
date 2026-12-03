import { COST, DEAL_SCORE, ENGINE } from "@anywhen/config";
import type { Itinerary, Leg, LeverId, SearchConstraints, Ticket } from "@anywhen/contracts";
import { daysBetween, leadBucket } from "./deal";
import { computeDealScore, indexHistory, pickDistribution, type HistoryIndex } from "./dealScore";
import { confidenceAt, tierForSource } from "./freshness";
import { groundPrice, haversineKm } from "./ground";
import { labelSearch, pathOf, type EdgeOut, type Label, type LabelSearchOutput } from "./labelSearch";
import { mmrOrder, type MmrItem } from "./mmr";
import type {
  GraphSnapshot,
  SearchOutput,
  SearchReference,
  SnapshotGroundLink,
  SnapshotHistoryRow,
  SnapshotQuote,
} from "./snapshot";
import { dayOf, flightTimes, formatChf, formatDurationFr, isoOfDay, stableHash, weekdayOfDay } from "./util";

/** Levée pour les modes explore et stopover, qui arrivent en phases 2 et 3. */
export class UnsupportedModeError extends Error {
  readonly code = "UNSUPPORTED_MODE";
  readonly mode: string;
  constructor(mode: string) {
    super(`Mode de recherche « ${mode} » non supporté en phase 1 (seul « known » l'est).`);
    this.name = "UnsupportedModeError";
    this.mode = mode;
  }
}

/** Leviers réellement implémentés en phase 1. Les autres ne sont jamais déclarés appliqués. */
export const PHASE1_LEVERS = ["L01_flexDates", "L02_nearbyAirports", "L04_splitOneWays"] as const;

interface GroundInfo {
  home: string;
  mode: SnapshotGroundLink["mode"];
  durationMin: number;
  /** Prix d'un trajet simple pour tout le groupe. */
  priceCents: number;
  estimated: boolean;
}

interface OriginInfo {
  iata: string;
  ground: GroundInfo | null;
}

/** Quote préparée : jours entiers, coût pour tout le groupe. */
interface PQ {
  q: SnapshotQuote;
  /** Jour du (premier) vol. */
  depDay: number;
  /** Jour du retour pour un billet aller-retour. */
  retDay: number | null;
  /** Aéroport côté origine (départ de l'aller, arrivée du retour). */
  originApt: string;
  /** Aéroport côté destination. */
  destApt: string;
  destCity: string;
  /** Durée d'un sens, estimée si inconnue. */
  duration: number;
  ticketsCents: number;
  bagsCents: number;
}

type QuoteIndex = Map<string, Map<number, PQ[]>>;

type Payload =
  | { t: "go"; origin: OriginInfo }
  | { t: "ow"; pq: PQ }
  | { t: "rt"; pq: PQ }
  | { t: "ret"; pq: PQ }
  | { t: "home"; origin: OriginInfo }
  | { t: "end" };

interface Ctx {
  snapshot: GraphSnapshot;
  c: SearchConstraints;
  nowMs: number;
  today: string;
  pax: number;
  roundTrip: boolean;
  stayMin: number;
  stayMax: number;
  depFrom: number;
  depTo: number;
  retLatest: number;
  origins: Map<string, OriginInfo>;
  originSet: Set<string>;
  homes: Set<string>;
  primaryHome: string;
  cityAirports: Map<string, string[]>;
  outOW: QuoteIndex;
  rt: QuoteIndex;
  retOW: QuoteIndex;
  poolSize: number;
  history: HistoryIndex;
  on: Record<(typeof PHASE1_LEVERS)[number], boolean>;
}

interface RunOpts {
  origins: ReadonlySet<string>;
  /** Autorise les couples d'allers simples pour un aller-retour (L04). */
  split: boolean;
  depFrom: number;
  depTo: number;
  stayMin: number;
  stayMax: number;
  retFrom: number;
  retTo: number;
  destCity?: string;
  k: number;
  maxCost?: number;
}

interface Candidate {
  go: OriginInfo;
  back: OriginInfo | null;
  out: PQ;
  ret: PQ | null;
  isRt: boolean;
  depDay: number;
  retDay: number | null;
  destApt: string;
  destCity: string;
  ticketsCents: number;
  bagsCents: number;
  groundCents: number;
  totalCents: number;
}

const SOURCE = "S";
const SINK = "T";

function cityOf(snapshot: GraphSnapshot, iata: string): string {
  return snapshot.airports[iata]?.cityCode ?? iata;
}

/* ------------------------------------------------------------------ résolution */

function resolveOrigins(snapshot: GraphSnapshot, c: SearchConstraints, nearby: boolean, pax: number) {
  const cluster = c.origins.cluster ? snapshot.clusters[c.origins.cluster] : undefined;
  const homes = new Set<string>();
  if (cluster) homes.add(cluster.homeIata);
  for (const a of c.origins.airports ?? []) homes.add(a);
  const origins = new Map<string, OriginInfo>();
  for (const h of homes) origins.set(h, { iata: h, ground: null });
  const primaryHome = cluster?.homeIata ?? c.origins.airports?.[0] ?? "";

  if (nearby && homes.size > 0) {
    // Meilleur trajet sol (le plus court) entre un aéroport principal et chaque aéroport voisin.
    const best = new Map<string, { link: SnapshotGroundLink; home: string }>();
    for (const link of snapshot.groundLinks) {
      let home: string | null = null;
      let other: string | null = null;
      if (homes.has(link.from) && !homes.has(link.to)) [home, other] = [link.from, link.to];
      else if (homes.has(link.to) && !homes.has(link.from)) [home, other] = [link.to, link.from];
      if (!home || !other || link.durationMin > c.origins.maxGroundMin) continue;
      const cur = best.get(other);
      if (!cur || link.durationMin < cur.link.durationMin) best.set(other, { link, home });
    }
    for (const [iata, { link, home }] of best) {
      const a = snapshot.airports[home];
      const b = snapshot.airports[iata];
      const km = a && b ? haversineKm(a, b) : 0;
      const price = groundPrice(link, km);
      origins.set(iata, {
        iata,
        ground: {
          home,
          mode: link.mode,
          durationMin: Math.max(1, Math.round(link.durationMin)),
          // Voiture : un véhicule pour le groupe ; sinon un billet par voyageur.
          priceCents: link.mode === "car" ? price.priceCents : price.priceCents * pax,
          estimated: price.estimated,
        },
      });
    }
  }
  return { homes, origins, primaryHome };
}

function resolveDestinations(snapshot: GraphSnapshot, c: SearchConstraints): Set<string> {
  const d = c.destinations;
  const out = new Set<string>();
  if (!d) return out;
  const cities = new Set(d.cities ?? []);
  const countries = new Set(d.countries ?? []);
  const regions = new Set(d.regions ?? []);
  const nearbyCities = new Set<string>();
  for (const a of d.airports ?? []) {
    out.add(a);
    // Phase 1 : « proches » à l'arrivée = aéroports de la même ville seulement.
    if (d.includeNearby) nearbyCities.add(cityOf(snapshot, a));
  }
  for (const a of Object.values(snapshot.airports)) {
    const city = a.cityCode ?? a.iata;
    if (
      cities.has(city) ||
      cities.has(a.iata) ||
      nearbyCities.has(city) ||
      countries.has(a.country) ||
      (a.region !== null && regions.has(a.region))
    ) {
      out.add(a.iata);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ contexte */

function push(index: QuoteIndex, key: string, day: number, pq: PQ) {
  let byDay = index.get(key);
  if (!byDay) index.set(key, (byDay = new Map()));
  const list = byDay.get(day);
  if (list) list.push(pq);
  else byDay.set(day, [pq]);
}

function buildContext(snapshot: GraphSnapshot, c: SearchConstraints): Ctx {
  const on = {
    L01_flexDates: c.levers?.L01_flexDates !== false,
    L02_nearbyAirports: c.levers?.L02_nearbyAirports !== false,
    L04_splitOneWays: c.levers?.L04_splitOneWays !== false,
  };
  const pax = c.travelers.adults + (c.travelers.children ?? 0);
  const { homes, origins, primaryHome } = resolveOrigins(
    snapshot,
    c,
    on.L02_nearbyAirports && c.origins.includeNearby,
    pax,
  );
  const dests = resolveDestinations(snapshot, c);
  const originSet = new Set(origins.keys());

  const roundTrip = c.dates.stayMinDays !== undefined || c.dates.stayMaxDays !== undefined;
  const userStayMin = c.dates.stayMinDays ?? c.dates.stayMaxDays ?? 0;
  const userStayMax = Math.max(userStayMin, c.dates.stayMaxDays ?? userStayMin);
  const depFrom = dayOf(c.dates.departFrom);
  // L01 désactivé : dates figées sur le début de fenêtre et la durée de séjour minimale.
  const depTo = on.L01_flexDates ? dayOf(c.dates.departTo) : depFrom;
  const stayMin = userStayMin;
  const stayMax = on.L01_flexDates ? userStayMax : userStayMin;
  const retLatest = c.dates.returnLatest ? dayOf(c.dates.returnLatest) : Infinity;

  const nowMs = Date.parse(snapshot.now);
  const W = ENGINE.referenceDateWindowDays;
  const weekdays = c.dates.weekdaysOnly?.length ? new Set(c.dates.weekdaysOnly) : null;
  const maxDur = c.maxTravelHoursPerDirection ? c.maxTravelHoursPerDirection * 60 : Infinity;
  const checked = c.bags.checked;

  const cityAirports = new Map<string, string[]>();
  for (const d of dests) {
    const city = cityOf(snapshot, d);
    const list = cityAirports.get(city);
    if (list) list.push(d);
    else cityAirports.set(city, [d]);
  }

  const outOW: QuoteIndex = new Map();
  const rt: QuoteIndex = new Map();
  const retOW: QuoteIndex = new Map();
  let poolSize = 0;

  for (const q of snapshot.quotes) {
    let kind: "out" | "rt" | "ret";
    if (originSet.has(q.origin) && dests.has(q.destination)) kind = q.returnDate ? "rt" : "out";
    else if (roundTrip && !q.returnDate && dests.has(q.origin) && originSet.has(q.destination)) kind = "ret";
    else continue;
    if (q.cabin !== c.cabin || q.stops > c.maxStopsPerDirection) continue;
    if (kind === "rt" && !roundTrip) continue;
    if (q.durationMin != null && q.durationMin > maxDur) continue;
    const depDay = dayOf(q.departDate);
    let retDay: number | null = null;
    if (kind === "ret") {
      if (depDay < depFrom - W || depDay > depTo + stayMax + 2 * W) continue;
    } else {
      if (depDay < depFrom - W || depDay > depTo + W) continue;
      if (weekdays && !weekdays.has(weekdayOfDay(depDay))) continue;
      if (kind === "rt") {
        retDay = dayOf(q.returnDate as string);
        if (retDay < depDay) continue;
      }
    }
    // Quote expirée : ignorée (§7.1).
    if (Date.parse(q.expiresAt) < nowMs) continue;

    const originApt = kind === "ret" ? q.destination : q.origin;
    const destApt = kind === "ret" ? q.origin : q.destination;
    let duration = q.durationMin ?? null;
    if (duration === null) {
      // Durée inconnue : estimation grossière (800 km/h + 30 min + 90 min par escale).
      const a = snapshot.airports[q.origin];
      const b = snapshot.airports[q.destination];
      duration = a && b ? Math.round((haversineKm(a, b) / 800) * 60 + 30 + q.stops * 90) : 0;
    }
    const directions = kind === "rt" ? 2 : 1;
    const carrier = q.carriers[0] ?? "";
    const bagFee = snapshot.baggageFees[carrier]?.checkedFeeCents ?? COST.defaultCheckedBagFeeCents;
    const pq: PQ = {
      q,
      depDay,
      retDay,
      originApt,
      destApt,
      destCity: cityOf(snapshot, destApt),
      duration: Math.max(0, Math.round(duration)),
      ticketsCents: q.priceCents * pax,
      bagsCents: q.baggageIncluded === false && checked > 0 ? checked * bagFee * directions : 0,
    };
    poolSize++;
    if (kind === "out") push(outOW, originApt, depDay, pq);
    else if (kind === "rt") push(rt, originApt, depDay, pq);
    else push(retOW, destApt, depDay, pq);
  }

  return {
    snapshot,
    c,
    nowMs,
    today: snapshot.now.slice(0, 10),
    pax,
    roundTrip,
    stayMin,
    stayMax,
    depFrom,
    depTo,
    retLatest,
    origins,
    originSet,
    homes,
    primaryHome,
    cityAirports,
    outOW,
    rt,
    retOW,
    poolSize,
    history: indexHistory(snapshot.history),
    on,
  };
}

/* ------------------------------------------------------------------ graphe temporel */

/**
 * Graphe temporel §9.3, construit paresseusement :
 *   S → o|APT (trajet sol éventuel) → d|DST|jour (aller simple) → h|APT|aller|retour|DST (retour simple) → T
 *   o|APT → h|APT|aller|retour|DST (billet aller-retour) ; h → T porte le trajet sol du retour.
 * Aller simple : d|DST|jour → T.
 */
function run(ctx: Ctx, o: RunOpts): LabelSearchOutput<Payload> {
  const edgeMemo = new Map<string, EdgeOut<Payload>[]>();
  const lbMemo = new Map<string, number>();

  const edgesOf = (node: string): EdgeOut<Payload>[] => {
    const hit = edgeMemo.get(node);
    if (hit) return hit;
    const edges: EdgeOut<Payload>[] = [];
    if (node === SOURCE) {
      for (const iata of o.origins) {
        const origin = ctx.origins.get(iata);
        if (!origin) continue;
        edges.push({
          to: `o|${iata}`,
          cost: origin.ground?.priceCents ?? 0,
          duration: origin.ground?.durationMin ?? 0,
          discomfort: 0,
          payload: { t: "go", origin },
        });
      }
    } else if (node.startsWith("o|")) {
      const apt = node.slice(2);
      const ow = ctx.roundTrip && !o.split ? undefined : ctx.outOW.get(apt);
      const rts = ctx.roundTrip ? ctx.rt.get(apt) : undefined;
      for (let day = o.depFrom; day <= o.depTo; day++) {
        for (const pq of ow?.get(day) ?? []) {
          if (o.destCity && pq.destCity !== o.destCity) continue;
          edges.push({
            to: `d|${pq.destApt}|${day}`,
            cost: pq.ticketsCents + pq.bagsCents,
            duration: pq.duration,
            discomfort: pq.q.stops,
            payload: { t: "ow", pq },
          });
        }
        for (const pq of rts?.get(day) ?? []) {
          const r = pq.retDay as number;
          if (o.destCity && pq.destCity !== o.destCity) continue;
          if (r < day + o.stayMin || r > day + o.stayMax || r < o.retFrom || r > o.retTo) continue;
          edges.push({
            to: `h|${apt}|${day}|${r}|${pq.destApt}`,
            cost: pq.ticketsCents + pq.bagsCents,
            duration: pq.duration * 2,
            discomfort: pq.q.stops * 2,
            payload: { t: "rt", pq },
          });
        }
      }
    } else if (node.startsWith("d|")) {
      const [, dst, dayStr] = node.split("|") as [string, string, string];
      const day = Number(dayStr);
      if (!ctx.roundTrip) {
        edges.push({ to: SINK, cost: 0, duration: 0, discomfort: 0, payload: { t: "end" } });
      } else {
        const from = Math.max(day + o.stayMin, o.retFrom);
        const to = Math.min(day + o.stayMax, o.retTo);
        // Retour depuis n'importe quel aéroport de la ville d'arrivée.
        for (const apt of ctx.cityAirports.get(cityOf(ctx.snapshot, dst)) ?? [dst]) {
          const byDay = ctx.retOW.get(apt);
          if (!byDay) continue;
          for (let r = from; r <= to; r++) {
            for (const pq of byDay.get(r) ?? []) {
              if (!o.origins.has(pq.originApt)) continue;
              edges.push({
                to: `h|${pq.originApt}|${day}|${r}|${dst}`,
                cost: pq.ticketsCents + pq.bagsCents,
                duration: pq.duration,
                discomfort: pq.q.stops,
                payload: { t: "ret", pq },
              });
            }
          }
        }
      }
    } else if (node.startsWith("h|")) {
      const origin = ctx.origins.get(node.split("|")[1] as string) as OriginInfo;
      edges.push({
        to: SINK,
        cost: origin.ground?.priceCents ?? 0,
        duration: origin.ground?.durationMin ?? 0,
        discomfort: 0,
        payload: { t: "home", origin },
      });
    }
    edgeMemo.set(node, edges);
    return edges;
  };

  // Borne inférieure = coût minimal jusqu'au puits (Dijkstra inverse ; ici le graphe est un DAG en couches,
  // donc une programmation dynamique mémoïsée donne le même résultat).
  const lowerBound = (node: string): number => {
    if (node === SINK) return 0;
    const hit = lbMemo.get(node);
    if (hit !== undefined) return hit;
    let best = Infinity;
    for (const e of edgesOf(node)) {
      const v = e.cost + lowerBound(e.to);
      if (v < best) best = v;
    }
    lbMemo.set(node, best);
    return best;
  };

  return labelSearch<Payload>({
    source: SOURCE,
    sink: SINK,
    outgoing: (l) => edgesOf(l.node),
    lowerBound,
    maxExpansions: ENGINE.maxExpansions,
    k: o.k,
    alpha: ENGINE.durationWeightCentsPerMin,
    maxCost: o.maxCost,
  });
}

function toCandidate(label: Label<Payload>): Candidate | null {
  let go: OriginInfo | null = null;
  let back: OriginInfo | null = null;
  let out: PQ | null = null;
  let ret: PQ | null = null;
  let isRt = false;
  for (const p of pathOf(label)) {
    if (p.t === "go") go = p.origin;
    else if (p.t === "home") back = p.origin;
    else if (p.t === "ow") out = p.pq;
    else if (p.t === "ret") ret = p.pq;
    else if (p.t === "rt") {
      out = p.pq;
      isRt = true;
    }
  }
  if (!go || !out) return null;
  const ticketsCents = out.ticketsCents + (ret?.ticketsCents ?? 0);
  const bagsCents = out.bagsCents + (ret?.bagsCents ?? 0);
  const groundCents = (go.ground?.priceCents ?? 0) + (back?.ground?.priceCents ?? 0);
  return {
    go,
    back,
    out,
    ret,
    isRt,
    depDay: out.depDay,
    retDay: isRt ? out.retDay : (ret?.depDay ?? null),
    destApt: out.destApt,
    destCity: out.destCity,
    ticketsCents,
    bagsCents,
    groundCents,
    totalCents: ticketsCents + bagsCents + groundCents,
  };
}

/* ------------------------------------------------------------------ itinéraire */

function ticketOf(pq: PQ, legIndexes: number[], pax: number): Ticket {
  const q = pq.q;
  return {
    id: `q${q.id}`,
    legIndexes,
    priceCents: pq.ticketsCents,
    origPrice: q.origPrice * pax,
    origCurrency: q.origCurrency,
    carriers: q.carriers,
    source: q.source,
    ...(q.market ? { market: q.market } : {}),
    baggageIncluded: q.baggageIncluded ?? null,
    observedAt: q.observedAt,
    verified: q.verified,
  };
}

/** Distribution d'un sens (ou d'un aller-retour) entre deux aéroports, avec repli pays → région et essai par code ville. */
function lookupDistribution(
  ctx: Ctx,
  from: string,
  to: string,
  day: number,
  tripType: "ow" | "rt",
): SnapshotHistoryRow | null {
  const { snapshot } = ctx;
  const a = snapshot.airports[from];
  const b = snapshot.airports[to];
  const base = {
    cabin: ctx.c.cabin,
    month: Number(isoOfDay(day).slice(5, 7)),
    leadBucket: leadBucket(daysBetween(ctx.today, isoOfDay(day))),
    tripType,
  };
  const countryKey = a && b ? `${a.country}-${b.country}` : null;
  const regionKey = a?.region && b?.region ? `${a.region}>${b.region}` : null;
  const first = pickDistribution(ctx.history, { ...base, routeKeys: [`${from}-${to}`, countryKey, regionKey] });
  if (first && first.routeLevel === 1 && first.n >= DEAL_SCORE.minSamplesPerLevel) return first;
  // Deuxième essai au niveau 1 avec les codes ville (ex. GVA-LON) avant de garder le repli.
  const cityKey = `${cityOf(snapshot, from)}-${cityOf(snapshot, to)}`;
  if (cityKey === `${from}-${to}`) return first;
  const second = pickDistribution(ctx.history, { ...base, routeKeys: [cityKey, null, null] });
  if (second && (!first || second.n >= DEAL_SCORE.minSamplesPerLevel)) return second;
  return first;
}

const addQ = (x: number | null, y: number | null) => (x === null || y === null ? null : x + y);

/**
 * Distribution de référence d'un itinéraire (§9.7.1), vue depuis l'aéroport principal.
 * Aller-retour sans historique « rt » : on compose les distributions « ow » des deux sens
 * (somme des quantiles, n = le plus petit des deux). Si un seul sens est connu, il est compté deux fois.
 */
function distributionFor(ctx: Ctx, destApt: string, depDay: number, retDay: number | null): SnapshotHistoryRow | null {
  const home = ctx.primaryHome;
  if (!ctx.roundTrip) return lookupDistribution(ctx, home, destApt, depDay, "ow");
  const rt = lookupDistribution(ctx, home, destApt, depDay, "rt");
  if (rt) return rt;
  const out = lookupDistribution(ctx, home, destApt, depDay, "ow");
  const back = lookupDistribution(ctx, destApt, home, retDay ?? depDay, "ow");
  const a = out ?? back;
  const b = back ?? out;
  if (!a || !b) return null;
  return {
    routeKey: a === b ? `2x(${a.routeKey})` : `${a.routeKey}+${b.routeKey}`,
    routeLevel: Math.max(a.routeLevel, b.routeLevel) as 1 | 2 | 3,
    cabin: a.cabin,
    month: a.month,
    leadBucket: a.leadBucket,
    tripType: "rt",
    n: Math.min(a.n, b.n),
    minCents: addQ(a.minCents, b.minCents),
    p05: addQ(a.p05, b.p05),
    p10: addQ(a.p10, b.p10),
    p25: addQ(a.p25, b.p25),
    p50: addQ(a.p50, b.p50),
    p75: addQ(a.p75, b.p75),
  };
}

function buildItinerary(ctx: Ctx, cand: Candidate): Itinerary {
  const { snapshot, pax } = ctx;
  const tz = (iata: string) => snapshot.airports[iata]?.timezone;
  const legs: Leg[] = [];
  const outbound: Leg[] = [];
  const inbound: Leg[] = [];
  const tickets: Ticket[] = [];

  if (cand.go.ground) {
    const g = cand.go.ground;
    const leg: Leg = {
      kind: "ground",
      from: g.home,
      to: cand.go.iata,
      mode: g.mode,
      durationMin: g.durationMin,
      priceCents: g.priceCents,
      ...(g.estimated ? { priceEstimated: true } : {}),
    };
    legs.push(leg);
    outbound.push(leg);
  }

  const oq = cand.out.q;
  const outIdx = legs.length;
  const outLeg: Leg = {
    kind: "flight",
    fareQuoteId: oq.id,
    from: oq.origin,
    to: oq.destination,
    ...flightTimes({
      day: cand.out.depDay,
      departTime: oq.departTime,
      arriveTime: oq.arriveTime,
      arriveDayOffset: oq.arriveDayOffset,
      durationMin: oq.durationMin,
      fromTz: tz(oq.origin),
      toTz: tz(oq.destination),
    }),
    carrier: oq.carriers[0] ?? "ZZ",
    cabin: oq.cabin,
    stops: oq.stops,
  };
  legs.push(outLeg);
  outbound.push(outLeg);

  if (cand.isRt) {
    // Billet aller-retour : les horaires du retour ne sont pas dans la quote → 00:00 le jour du retour.
    const leg: Leg = {
      kind: "flight",
      fareQuoteId: oq.id,
      from: oq.destination,
      to: oq.origin,
      ...flightTimes({ day: cand.retDay as number }),
      carrier: oq.carriers[0] ?? "ZZ",
      cabin: oq.cabin,
      stops: oq.stops,
    };
    legs.push(leg);
    inbound.push(leg);
    tickets.push(ticketOf(cand.out, [outIdx, outIdx + 1], pax));
  } else {
    tickets.push(ticketOf(cand.out, [outIdx], pax));
    if (cand.ret) {
      const rq = cand.ret.q;
      const leg: Leg = {
        kind: "flight",
        fareQuoteId: rq.id,
        from: rq.origin,
        to: rq.destination,
        ...flightTimes({
          day: cand.ret.depDay,
          departTime: rq.departTime,
          arriveTime: rq.arriveTime,
          arriveDayOffset: rq.arriveDayOffset,
          durationMin: rq.durationMin,
          fromTz: tz(rq.origin),
          toTz: tz(rq.destination),
        }),
        carrier: rq.carriers[0] ?? "ZZ",
        cabin: rq.cabin,
        stops: rq.stops,
      };
      tickets.push(ticketOf(cand.ret, [legs.length], pax));
      legs.push(leg);
      inbound.push(leg);
    }
  }

  if (cand.back?.ground) {
    const g = cand.back.ground;
    const leg: Leg = {
      kind: "ground",
      from: cand.back.iata,
      to: g.home,
      mode: g.mode,
      durationMin: g.durationMin,
      priceCents: g.priceCents,
      ...(g.estimated ? { priceEstimated: true } : {}),
    };
    legs.push(leg);
    inbound.push(leg);
  }

  // Fraîcheur : la plus ancienne observation et la confiance la plus faible parmi les billets (§7.1).
  let oldest = tickets[0]?.observedAt ?? snapshot.now;
  let confidence = 1;
  let verified = true;
  for (const t of tickets) {
    if (Date.parse(t.observedAt) < Date.parse(oldest)) oldest = t.observedAt;
    const ageH = (ctx.nowMs - Date.parse(t.observedAt)) / 3_600_000;
    confidence = Math.min(confidence, confidenceAt(tierForSource(t.source, t.verified), ageH));
    verified = verified && t.verified;
  }

  // Deal Score §9.7 : prix des billets seuls, par adulte, face à la route aéroport principal → destination.
  const perAdult = cand.out.q.priceCents + (cand.ret?.q.priceCents ?? 0);
  const deal = computeDealScore(perAdult, distributionFor(ctx, cand.destApt, cand.depDay, cand.retDay), confidence);

  const inboundFlight = cand.isRt ? cand.out.duration : (cand.ret?.duration ?? 0);
  const hasInbound = inbound.length > 0;
  const id = stableHash(
    JSON.stringify([
      legs.map((l) =>
        l.kind === "flight" ? [l.from, l.to, l.depart, l.carrier, l.fareQuoteId] : l.kind === "ground" ? [l.mode, l.from, l.to] : [l.kind],
      ),
      tickets.map((t) => [t.id, t.priceCents]),
      pax,
    ]),
  );

  return {
    id,
    legs,
    tickets,
    directions: { outbound, ...(hasInbound ? { inbound } : {}) },
    cost: {
      ticketsCents: cand.ticketsCents,
      bagsCents: cand.bagsCents,
      groundCents: cand.groundCents,
      forcedNightsCents: 0,
      riskPenaltyCents: 0,
      stopoverBonusCents: 0,
      stopoverStayCents: 0,
      totalCents: cand.totalCents,
      currency: "CHF",
    },
    durationMin: {
      outbound: (cand.go.ground?.durationMin ?? 0) + cand.out.duration,
      ...(hasInbound ? { inbound: inboundFlight + (cand.back?.ground?.durationMin ?? 0) } : {}),
    },
    dealScore: deal.dealScore,
    dealConfidence: deal.dealConfidence,
    levers: [],
    // Deux allers simples ne se suivent pas : aucune correspondance non protégée, donc aucun risque (§9.6).
    risk: { selfTransfer: false, minConnectionMin: 0, overnightAirport: false, score: 0 },
    freshness: { oldestObservedAt: oldest, verified, confidence },
    visas: [],
    explanation: [],
  };
}

/* ------------------------------------------------------------------ référence et attribution */

const MODE_FR: Record<SnapshotGroundLink["mode"], string> = {
  train: "train",
  bus: "bus",
  car: "voiture",
  shuttle: "navette",
};
const MONTHS_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function dateFr(day: number): string {
  const iso = isoOfDay(day);
  const d = Number(iso.slice(8, 10));
  return `${d === 1 ? "1er" : d} ${MONTHS_FR[Number(iso.slice(5, 7)) - 1]}`;
}

/** Répartit `total` au prorata de `raw` (entiers, somme exacte). Parts égales si tous les poids sont nuls. */
export function normalizeSavings(raw: readonly number[], total: number): number[] {
  if (raw.length === 0 || total <= 0) return raw.map(() => 0);
  const w = raw.map((r) => Math.max(0, r));
  const sum = w.reduce((a, b) => a + b, 0);
  const shares = w.map((r) => (sum > 0 ? Math.floor((total * r) / sum) : Math.floor(total / raw.length)));
  // Le reste d'arrondi va au levier le plus contributeur.
  const rest = total - shares.reduce((a, b) => a + b, 0);
  let top = 0;
  for (let i = 1; i < w.length; i++) if ((w[i] as number) > (w[top] as number)) top = i;
  shares[top] = (shares[top] as number) + rest;
  return shares;
}

interface Attribution {
  reference: SearchReference | null;
  levers: Itinerary["levers"];
  explanation: string[];
}

function makeAttributor(ctx: Ctx) {
  const W = ENGINE.referenceDateWindowDays;
  const refCache = new Map<string, SearchReference | null>();
  const cfCache = new Map<string, number | null>();

  const bestTotal = (key: string, opts: RunOpts): number | null => {
    if (cfCache.has(key)) return cfCache.get(key) as number | null;
    const best = run(ctx, opts).results[0];
    const v = best ? best.cost : null;
    cfCache.set(key, v);
    return v;
  };

  /** §9.8 : meilleur billet sans levier, aéroport principal → ville de destination, mêmes dates ± 3 jours. */
  const referenceFor = (cand: Candidate): SearchReference | null => {
    const key = `${cand.destCity}|${cand.depDay}|${cand.retDay}`;
    if (refCache.has(key)) return refCache.get(key) as SearchReference | null;
    let ref: SearchReference | null = null;
    const res = run(ctx, {
      origins: new Set([ctx.primaryHome]),
      split: false,
      depFrom: cand.depDay - W,
      depTo: cand.depDay + W,
      stayMin: 0,
      stayMax: Infinity,
      retFrom: (cand.retDay ?? cand.depDay) - W,
      retTo: (cand.retDay ?? cand.depDay) + W,
      destCity: cand.destCity,
      k: 1,
    }).results[0];
    const best = res ? toCandidate(res) : null;
    if (best) {
      ref = {
        totalCents: best.totalCents,
        origin: ctx.primaryHome,
        destination: best.destApt,
        basis: "quote",
        departDate: isoOfDay(best.depDay),
        returnDate: best.retDay === null ? null : isoOfDay(best.retDay),
      };
    } else {
      const d = distributionFor(ctx, cand.destApt, cand.depDay, cand.retDay);
      if (d && d.p50 !== null && ctx.primaryHome) {
        ref = { totalCents: d.p50 * ctx.pax, origin: ctx.primaryHome, destination: cand.destApt, basis: "history" };
      }
    }
    refCache.set(key, ref);
    return ref;
  };

  return (cand: Candidate): Attribution => {
    const reference = referenceFor(cand);
    const totalSaving = reference ? Math.max(0, reference.totalCents - cand.totalCents) : 0;

    const usesL02 = cand.go.ground !== null || (cand.back?.ground ?? null) !== null;
    const usesL04 = ctx.roundTrip && !cand.isRt;
    const stay = cand.retDay === null ? null : cand.retDay - cand.depDay;
    const usesL01 =
      ctx.on.L01_flexDates && (cand.depDay !== ctx.depFrom || (stay !== null && stay !== ctx.stayMin));

    // Fenêtre ± 3 jours autour des dates du résultat, bornée par la recherche de l'utilisateur.
    const near: Omit<RunOpts, "origins" | "split"> = {
      depFrom: Math.max(ctx.depFrom, cand.depDay - W),
      depTo: Math.min(ctx.depTo, cand.depDay + W),
      stayMin: ctx.stayMin,
      stayMax: ctx.stayMax,
      retFrom: (cand.retDay ?? cand.depDay) - W,
      retTo: Math.min(ctx.retLatest, (cand.retDay ?? cand.depDay) + W),
      destCity: cand.destCity,
      k: 1,
    };
    const nearKey = `${cand.destCity}|${cand.depDay}|${cand.retDay}`;

    const used: { id: LeverId; without: number | null }[] = [];
    if (usesL01) {
      used.push({
        id: "L01_flexDates",
        without: bestTotal(`L01|${cand.destCity}`, {
          origins: ctx.originSet,
          split: ctx.on.L04_splitOneWays,
          depFrom: ctx.depFrom,
          depTo: ctx.depFrom,
          stayMin: ctx.stayMin,
          stayMax: ctx.stayMin,
          retFrom: -Infinity,
          retTo: ctx.retLatest,
          destCity: cand.destCity,
          k: 1,
        }),
      });
    }
    if (usesL02) {
      used.push({
        id: "L02_nearbyAirports",
        without: bestTotal(`L02|${nearKey}`, { ...near, origins: ctx.homes, split: ctx.on.L04_splitOneWays }),
      });
    }
    if (usesL04) {
      used.push({
        id: "L04_splitOneWays",
        without: bestTotal(`L04|${nearKey}`, { ...near, origins: ctx.originSet, split: false }),
      });
    }

    // Sans solution quand le levier est coupé : le levier porte toute l'économie.
    const raw = used.map((u) => (u.without === null ? totalSaving : Math.max(0, u.without - cand.totalCents)));
    const savings = normalizeSavings(raw, totalSaving);

    const name = (iata: string) => ctx.snapshot.airports[iata]?.name ?? iata;
    const cityName = (iata: string) => ctx.snapshot.airports[iata]?.city ?? iata;
    const amount = (cents: number) => (cents >= 50 ? ` : −${formatChf(cents)} CHF` : "");
    const levers: Itinerary["levers"] = [];
    const explanation: string[] = [];

    used.forEach((u, i) => {
      const savingCents = savings[i] as number;
      let detail: string;
      let data: Record<string, string | number | boolean | null>;
      if (u.id === "L02_nearbyAirports") {
        const g = (cand.go.ground ?? cand.back?.ground) as GroundInfo;
        const outApt = cand.go.ground ? cand.go.iata : null;
        const backApt = cand.back?.ground ? cand.back.iata : null;
        const est = (cand.go.ground?.estimated ?? false) || (cand.back?.ground?.estimated ?? false);
        const what = outApt
          ? backApt && backApt !== outApt
            ? `Départ de ${name(outApt)}, retour à ${name(backApt)}`
            : `Départ de ${name(outApt)}`
          : `Retour à ${name(backApt as string)}`;
        const link = `${formatDurationFr(g.durationMin)} de ${MODE_FR[g.mode]} ${outApt ? "depuis" : "jusqu'à"} ${cityName(g.home)} inclus`;
        detail = `${what}${amount(savingCents)} (${link}${est ? ", prix du trajet estimé" : ""})`;
        data = {
          homeAirport: g.home,
          originAirport: outApt,
          returnAirport: backApt,
          groundMode: g.mode,
          groundMinutesOutbound: cand.go.ground?.durationMin ?? 0,
          groundMinutesInbound: cand.back?.ground?.durationMin ?? 0,
          groundCents: cand.groundCents,
          priceEstimated: est,
        };
      } else if (u.id === "L04_splitOneWays") {
        const a = cand.out.q.carriers[0] ?? null;
        const b = cand.ret?.q.carriers[0] ?? null;
        const same = a !== null && a === b;
        detail = `${same ? "Deux allers simples séparés" : "Deux allers simples sur deux compagnies"}${amount(savingCents)}`;
        data = { outboundCarrier: a, inboundCarrier: b, sameCarrier: same };
      } else {
        const ret = cand.retDay === null ? "" : `, retour le ${dateFr(cand.retDay)}`;
        detail = `Dates flexibles (départ le ${dateFr(cand.depDay)}${ret})${amount(savingCents)}`;
        data = {
          departDate: isoOfDay(cand.depDay),
          returnDate: cand.retDay === null ? null : isoOfDay(cand.retDay),
          anchorDepartDate: isoOfDay(ctx.depFrom),
          stayDays: stay,
        };
      }
      data.withoutLeverCents = u.without;
      levers.push({ id: u.id, savingCents, detail, data });
      explanation.push(detail);
    });

    // Les économies les plus fortes d'abord.
    const order = levers.map((_, i) => i).sort((a, b) => (levers[b]?.savingCents ?? 0) - (levers[a]?.savingCents ?? 0));
    const sortedExplanation = order.map((i) => explanation[i] as string);
    if (cand.bagsCents > 0) sortedExplanation.push(`Bagage en soute estimé : +${formatChf(cand.bagsCents)} CHF`);
    return { reference, levers: order.map((i) => levers[i] as Itinerary["levers"][number]), explanation: sortedExplanation };
  };
}

/* ------------------------------------------------------------------ entrée publique */

/**
 * Recherche d'itinéraires, mode « known » (SPEC.md §9). Fonction pure : aucune E/S, l'horloge est `snapshot.now`.
 * @throws UnsupportedModeError pour les modes « explore » et « stopover » (phases 2 et 3).
 */
export function search(snapshot: GraphSnapshot, constraints: SearchConstraints): SearchOutput {
  if (constraints.mode !== "known") throw new UnsupportedModeError(constraints.mode);
  const ctx = buildContext(snapshot, constraints);
  const empty: SearchOutput = {
    itineraries: [],
    reference: null,
    stats: { quotesConsidered: ctx.poolSize, candidates: 0, expansions: 0 },
  };
  if (ctx.originSet.size === 0 || ctx.poolSize === 0) return empty;

  const budget = constraints.budget?.maxTotalCents;
  const main = run(ctx, {
    origins: ctx.originSet,
    split: ctx.on.L04_splitOneWays,
    depFrom: ctx.depFrom,
    depTo: ctx.depTo,
    stayMin: ctx.stayMin,
    stayMax: ctx.stayMax,
    retFrom: -Infinity,
    retTo: ctx.retLatest,
    k: ENGINE.candidatesK,
    maxCost: budget === undefined ? undefined : budget * (constraints.budget?.perPerson ? ctx.pax : 1),
  });

  const built: { cand: Candidate; it: Itinerary; relevance: number }[] = [];
  for (const label of main.results) {
    const cand = toCandidate(label);
    if (cand) built.push({ cand, it: buildItinerary(ctx, cand), relevance: 0 });
  }
  if (built.length === 0) return { ...empty, stats: { ...empty.stats, expansions: main.expansions } };

  // §9.10 : pertinence = Deal Score pondéré par la confiance, complété par le rang de prix
  // (sinon un résultat sans historique ne serait jamais classé).
  let min = Infinity;
  let max = -Infinity;
  for (const b of built) {
    min = Math.min(min, b.cand.totalCents);
    max = Math.max(max, b.cand.totalCents);
  }
  for (const b of built) {
    const deal = b.it.dealScore === null ? 0 : (b.it.dealScore * b.it.dealConfidence) / 100;
    const price = max > min ? 1 - (b.cand.totalCents - min) / (max - min) : 1;
    b.relevance = ENGINE.rankDealWeight * deal + (1 - ENGINE.rankDealWeight) * price;
  }
  built.sort(
    (a, b) => b.relevance - a.relevance || a.cand.totalCents - b.cand.totalCents || (a.it.id < b.it.id ? -1 : 1),
  );

  const items: MmrItem[] = built.map((b) => ({
    relevance: b.relevance,
    destCity: b.cand.destCity,
    mainCarrier: b.cand.out.q.carriers[0] ?? "",
    departDay: b.cand.depDay,
    returnDay: b.cand.retDay,
  }));
  const attribute = makeAttributor(ctx);
  const itineraries = mmrOrder(items, ENGINE.displayedResults).map((i) => {
    const { cand, it } = built[i] as (typeof built)[number];
    const a = attribute(cand);
    return { ...it, levers: a.levers, explanation: a.explanation, ...(a.reference ? { reference: a.reference } : {}) };
  });

  return {
    itineraries,
    reference: itineraries[0]?.reference ?? null,
    stats: { quotesConsidered: ctx.poolSize, candidates: built.length, expansions: main.expansions },
  };
}
