import type { SearchConstraints } from "@anywhen/contracts";
import type { GraphSnapshot, SnapshotAirport, SnapshotHistoryRow, SnapshotQuote } from "../snapshot";

/** Horloge des tests : le moteur ne lit jamais l'heure système. */
export const NOW = "2026-12-03T08:00:00Z";

const apt = (
  iata: string,
  name: string,
  city: string,
  cityCode: string,
  country: string,
  region: string,
  lat: number,
  lon: number,
  timezone: string,
): SnapshotAirport => ({ iata, name, city, cityCode, country, region, lat, lon, timezone });

export const AIRPORTS: Record<string, SnapshotAirport> = {
  GVA: apt("GVA", "Genève", "Genève", "GVA", "CH", "europe-west", 46.24, 6.11, "Europe/Zurich"),
  ZRH: apt("ZRH", "Zurich", "Zurich", "ZRH", "CH", "europe-west", 47.46, 8.55, "Europe/Zurich"),
  LYS: apt("LYS", "Lyon-Saint-Exupéry", "Lyon", "LYS", "FR", "europe-west", 45.73, 5.08, "Europe/Paris"),
  MXP: apt("MXP", "Milan-Malpensa", "Milan", "MIL", "IT", "europe-south", 45.63, 8.72, "Europe/Rome"),
  BKK: apt("BKK", "Bangkok-Suvarnabhumi", "Bangkok", "BKK", "TH", "asia-southeast", 13.69, 100.75, "Asia/Bangkok"),
  DMK: apt("DMK", "Bangkok-Don Mueang", "Bangkok", "BKK", "TH", "asia-southeast", 13.91, 100.6, "Asia/Bangkok"),
  HKT: apt("HKT", "Phuket", "Phuket", "HKT", "TH", "asia-southeast", 8.11, 98.31, "Asia/Bangkok"),
  LIS: apt("LIS", "Lisbonne", "Lisbonne", "LIS", "PT", "europe-south", 38.77, -9.13, "Europe/Lisbon"),
};

let nextId = 1;

/** Quote de test : économie, directe, observée il y a 2 h, valable 24 h. Prix en centimes CHF par adulte. */
export function quote(
  origin: string,
  destination: string,
  departDate: string,
  priceCents: number,
  over: Partial<SnapshotQuote> = {},
): SnapshotQuote {
  return {
    id: nextId++,
    origin,
    destination,
    departDate,
    returnDate: null,
    cabin: "economy",
    carriers: ["LX"],
    stops: 0,
    durationMin: 660,
    priceCents,
    origPrice: priceCents / 100,
    origCurrency: "CHF",
    baggageIncluded: true,
    market: "ch",
    source: "travelpayouts",
    observedAt: "2026-12-03T06:00:00Z",
    verified: false,
    expiresAt: "2026-12-04T06:00:00Z",
    ...over,
  };
}

export function snapshot(quotes: SnapshotQuote[], over: Partial<GraphSnapshot> = {}): GraphSnapshot {
  return {
    now: NOW,
    quotes,
    airports: AIRPORTS,
    clusters: { gva: { id: "gva", homeIata: "GVA", airports: ["GVA", "LYS", "MXP", "ZRH"] } },
    groundLinks: [
      { from: "GVA", to: "MXP", mode: "train", durationMin: 240, priceCents: 4500 },
      { from: "GVA", to: "LYS", mode: "bus", durationMin: 120, priceCents: null },
      { from: "ZRH", to: "GVA", mode: "car", durationMin: 170, priceCents: 9000 },
    ],
    history: [],
    baggageFees: { U2: { checkedFeeCents: 3500, cabinFeeCents: 0 } },
    ...over,
  };
}

type Over = Partial<Omit<SearchConstraints, "origins" | "dates" | "destinations">> & {
  origins?: Partial<SearchConstraints["origins"]>;
  dates?: Partial<SearchConstraints["dates"]>;
  destinations?: Partial<NonNullable<SearchConstraints["destinations"]>>;
};

/** Contraintes de test : cluster de Genève → Bangkok, départ le 10 mars 2027, 14 nuits, 1 adulte. */
export function constraints(over: Over = {}): SearchConstraints {
  const { origins, dates, destinations, ...rest } = over;
  return {
    mode: "known",
    origins: { cluster: "gva", includeNearby: true, maxGroundMin: 300, ...origins },
    destinations: { cities: ["BKK"], includeNearby: false, ...destinations },
    dates: { departFrom: "2027-03-10", departTo: "2027-03-10", stayMinDays: 14, stayMaxDays: 14, ...dates },
    travelers: { adults: 1 },
    cabin: "economy",
    stopovers: { maxLong: 0, minNights: 1, maxNights: 3, countStayCost: false },
    allowSelfTransfer: false,
    maxStopsPerDirection: 2,
    bags: { cabin: 1, checked: 0 },
    nationalities: ["CH"],
    prefs: { avoidOvernightAirport: false, avoidLowCostWithoutBag: false, likesStopovers: false },
    ...rest,
  };
}

export function historyRow(routeKey: string, routeLevel: 1 | 2 | 3, over: Partial<SnapshotHistoryRow> = {}): SnapshotHistoryRow {
  return {
    routeKey,
    routeLevel,
    cabin: "economy",
    month: 3,
    leadBucket: 3,
    tripType: "rt",
    n: 400,
    minCents: 45000,
    p05: 50000,
    p10: 55000,
    p25: 65000,
    p50: 80000,
    p75: 95000,
    ...over,
  };
}
