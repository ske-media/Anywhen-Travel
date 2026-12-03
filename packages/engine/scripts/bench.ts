/**
 * Benchmark du mode « known » (SPEC.md §9.9, §17) : cluster de 7 aéroports, fenêtre de 90 jours,
 * snapshot synthétique d'au moins 500 000 quotes dont un sous-ensemble pertinent. Cible : < 400 ms.
 * Lancement : pnpm --filter @anywhen/engine bench
 */
import { ENGINE } from "@anywhen/config";
import type { SearchConstraints } from "@anywhen/contracts";
import { search, type GraphSnapshot, type SnapshotAirport, type SnapshotQuote } from "../src/index";

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261203);
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
const iso = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);

const NOW = "2026-12-03T08:00:00Z";
const DAY0 = Math.floor(Date.UTC(2027, 1, 1) / 86_400_000);
const WINDOW = 90;
const CLUSTER = ["GVA", "LYS", "MXP", "ZRH", "BSL", "TRN", "BRN"];
const DESTS = ["BKK", "DMK"];
const CARRIERS = ["TG", "EK", "QR", "LX", "TK", "EY", "AY", "U2"];

const airports: Record<string, SnapshotAirport> = {};
const add = (iata: string, cityCode: string, country: string, region: string, lat: number, lon: number) => {
  airports[iata] = { iata, name: iata, city: cityCode, cityCode, country, region, lat, lon, timezone: "UTC" };
};
CLUSTER.forEach((c, i) => add(c, c, i < 4 ? "CH" : "FR", "europe-west", 46 + i * 0.3, 6 + i * 0.5));
DESTS.forEach((d) => add(d, "BKK", "TH", "asia-southeast", 13.7, 100.7));
// 300 autres aéroports pour les quotes hors sujet.
const OTHERS: string[] = [];
for (let i = 0; i < 300; i++) {
  const code = `X${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`;
  OTHERS.push(code);
  add(code, code, `C${i % 40}`, `region-${i % 8}`, int(-50, 60), int(-120, 140));
}

let id = 1;
const quotes: SnapshotQuote[] = [];
const q = (origin: string, destination: string, dep: number, ret: number | null, price: number, cabin: SnapshotQuote["cabin"] = "economy") => {
  const carrier = CARRIERS[int(0, CARRIERS.length - 1)] as string;
  quotes.push({
    id: id++,
    origin,
    destination,
    departDate: iso(dep),
    returnDate: ret === null ? null : iso(ret),
    cabin,
    carriers: [carrier],
    stops: int(0, 2),
    durationMin: int(650, 1100),
    departTime: `${String(int(6, 22)).padStart(2, "0")}:${String(int(0, 5) * 10).padStart(2, "0")}`,
    priceCents: price,
    origPrice: price / 100,
    origCurrency: "CHF",
    baggageIncluded: carrier !== "U2",
    market: "ch",
    source: "travelpayouts",
    observedAt: "2026-12-03T02:00:00Z",
    verified: false,
    expiresAt: "2026-12-04T02:00:00Z",
  });
};

// Sous-ensemble pertinent : 7 origines × 2 destinations × 90 jours.
for (const o of CLUSTER) {
  const bias = o === "GVA" ? 6000 : o === "MXP" ? -9000 : int(-4000, 4000);
  for (const d of DESTS) {
    for (let day = DAY0; day < DAY0 + WINDOW; day++) {
      for (let k = 0; k < 3; k++) q(o, d, day, null, int(28000, 52000) + Math.round(bias / 2));
      for (let stay = 7; stay <= 14; stay++) for (let k = 0; k < 2; k++) q(o, d, day, day + stay, int(55000, 98000) + bias);
    }
    for (let day = DAY0 + 7; day < DAY0 + WINDOW + 14; day++) for (let k = 0; k < 3; k++) q(d, o, day, null, int(28000, 52000) + Math.round(bias / 2));
  }
}
const relevant = quotes.length;
// Même route, autre cabine (écartées par le filtre cabine).
for (let i = 0; i < 20_000; i++) q(CLUSTER[int(0, 6)] as string, DESTS[int(0, 1)] as string, DAY0 + int(0, WINDOW - 1), null, int(150000, 400000), "business");
// Départs du cluster vers d'autres destinations, puis bruit complet.
for (let i = 0; i < 120_000; i++) q(CLUSTER[int(0, 6)] as string, OTHERS[int(0, 299)] as string, DAY0 + int(-30, 200), rnd() < 0.5 ? null : DAY0 + int(201, 230), int(5000, 150000));
while (quotes.length < 520_000) q(OTHERS[int(0, 299)] as string, OTHERS[int(0, 299)] as string, DAY0 + int(-30, 200), rnd() < 0.5 ? null : DAY0 + int(201, 230), int(5000, 150000));
// Ordre aléatoire, comme un chargement réel.
for (let i = quotes.length - 1; i > 0; i--) {
  const j = int(0, i);
  [quotes[i], quotes[j]] = [quotes[j] as SnapshotQuote, quotes[i] as SnapshotQuote];
}

const history: GraphSnapshot["history"] = [];
for (const tripType of ["ow", "rt"] as const) {
  for (let month = 1; month <= 12; month++) {
    for (let leadBucket = 0; leadBucket <= 4; leadBucket++) {
      const m = tripType === "rt" ? 2 : 1;
      history.push({ routeKey: "GVA-BKK", routeLevel: 1, cabin: "economy", month, leadBucket, tripType, n: 350, minCents: 26000 * m, p05: 30000 * m, p10: 33000 * m, p25: 38000 * m, p50: 44000 * m, p75: 52000 * m });
    }
  }
}

const snapshot: GraphSnapshot = {
  now: NOW,
  quotes,
  airports,
  clusters: { gva: { id: "gva", homeIata: "GVA", airports: CLUSTER } },
  groundLinks: CLUSTER.slice(1).map((to, i) => ({ from: "GVA", to, mode: "train" as const, durationMin: 90 + i * 35, priceCents: i % 2 ? null : 2500 + i * 800 })),
  history,
  baggageFees: { U2: { checkedFeeCents: 3500, cabinFeeCents: 0 } },
};

const constraints: SearchConstraints = {
  mode: "known",
  origins: { cluster: "gva", includeNearby: true, maxGroundMin: 300 },
  destinations: { cities: ["BKK"], includeNearby: true },
  dates: { departFrom: iso(DAY0), departTo: iso(DAY0 + WINDOW - 1), stayMinDays: 7, stayMaxDays: 14 },
  travelers: { adults: 2 },
  cabin: "economy",
  stopovers: { maxLong: 0, minNights: 1, maxNights: 3, countStayCost: false },
  allowSelfTransfer: false,
  maxStopsPerDirection: 2,
  bags: { cabin: 1, checked: 1 },
  nationalities: ["CH"],
  prefs: { avoidOvernightAirport: false, avoidLowCostWithoutBag: false, likesStopovers: false },
};

const RUNS = 15;
for (let i = 0; i < 3; i++) search(snapshot, constraints); // échauffement du JIT
const times: number[] = [];
let out = search(snapshot, constraints);
for (let i = 0; i < RUNS; i++) {
  const t0 = performance.now();
  out = search(snapshot, constraints);
  times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);
const t0 = performance.now();
search(snapshot, { ...constraints, levers: { L01_flexDates: false } });
const pinned = performance.now() - t0;

const ms = (x: number | undefined) => `${(x ?? 0).toFixed(1)} ms`;
const median = times[Math.floor(RUNS / 2)] as number;
console.log(`Snapshot : ${quotes.length} quotes (${relevant} sur la route cherchée), ${CLUSTER.length} aéroports de cluster, fenêtre ${WINDOW} jours, séjour 7-14 nuits`);
console.log(`Résultat : ${out.itineraries.length} itinéraires, ${out.stats.candidates} candidats, ${out.stats.quotesConsidered} quotes retenues, ${out.stats.expansions} expansions`);
console.log(`Meilleur : ${(out.itineraries[0]?.cost.totalCents ?? 0) / 100} CHF — ${out.itineraries[0]?.explanation.join(" ; ")}`);
console.log(`Mode known, ${RUNS} mesures : médiane ${ms(median)}, min ${ms(times[0])}, p95 ${ms(times[Math.floor(RUNS * 0.95)])}, max ${ms(times[RUNS - 1])}`);
console.log(`Dates figées (L01 coupé) : ${ms(pinned)}`);
console.log(`Cible §9.9 : < ${ENGINE.targetKnownSearchMs} ms → ${median < ENGINE.targetKnownSearchMs ? "TENUE" : "DÉPASSÉE"}`);
