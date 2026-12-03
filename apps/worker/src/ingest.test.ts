import { describe, expect, it } from "vitest";
import { FRESHNESS, INGESTION } from "@anywhen/config";
import type { NormalizedFare } from "@anywhen/providers";
import { fareKey, monthsAhead, planClusterRequests, rotatePlan, toFareQuery, toQuoteRows } from "./ingest";
import { planDemandRequests } from "./jobs/ingest-demand";
import { JOBS } from "./jobs/index";
import { shouldUseRealTravelpayouts } from "./providers";

const fare = (over: Partial<NormalizedFare> = {}): NormalizedFare => ({
  origin: "GVA",
  destination: "BKK",
  departDate: "2027-03-14",
  returnDate: "2027-03-28",
  cabin: "economy",
  carriers: ["QR"],
  stops: 1,
  priceCents: 61200,
  origPrice: 612,
  origCurrency: "CHF",
  source: "travelpayouts",
  observedAt: "2026-12-03T10:00:00.000Z",
  ...over,
});

describe("monthsAhead", () => {
  it("12 mois à partir du mois courant, passage d'année compris", () => {
    const m = monthsAhead("2026-12-03", 12);
    expect(m).toHaveLength(12);
    expect([m[0], m[1], m[11]]).toEqual(["2026-12", "2027-01", "2027-11"]);
  });
});

describe("planClusterRequests", () => {
  const plan = planClusterRequests({
    origins: [{ iata: "GVA", cityCode: "GVA" }, { iata: "LHR", cityCode: "LON" }],
    destinations: ["BKK", "LON", "GVA", "BKK"],
    months: ["2026-12", "2027-01"],
    cabins: ["economy", "business"],
  });
  it("origines × destinations × mois × cabines × (AR, aller simple), sans doublon ni route vers soi-même", () => {
    // GVA → BKK, LON ; LHR → BKK, GVA (pas LHR → LON : même ville)
    expect(plan).toHaveLength(4 * 2 * 2 * 2);
    expect(plan.some((r) => r.origin === "LHR" && r.destination === "LON")).toBe(false);
    expect(plan.some((r) => r.origin === r.destination)).toBe(false);
    expect(new Set(plan.map((r) => JSON.stringify(r))).size).toBe(plan.length);
  });
  it("les mois proches passent en premier", () => {
    expect(plan.slice(0, 16).every((r) => r.month === "2026-12")).toBe(true);
  });
  it("le plan complet du cluster tient dans le débit prévu sur deux nuits au plus", () => {
    const full = 4 * 163 * INGESTION.monthsAhead * INGESTION.cabins.length * 2;
    const perNight = INGESTION.nightlyMaxMinutes * 60 * INGESTION.travelpayoutsRatePerSec;
    expect(full / perNight).toBeLessThanOrEqual(2);
  });
  it("devient une requête fournisseur mensuelle, 1 adulte", () => {
    expect(toFareQuery(plan[0]!, "CHF", "ch")).toEqual({ origin: "GVA", destination: "BKK", departMonth: "2026-12", oneWay: false, cabin: "economy", adults: 1, currency: "CHF", market: "ch" });
  });
});

describe("rotatePlan", () => {
  it("décale sans perdre d'élément", () => {
    expect(rotatePlan([1, 2, 3, 4], 1)).toEqual([2, 3, 4, 1]);
    expect(rotatePlan([1, 2, 3, 4], 6)).toEqual([3, 4, 1, 2]);
    expect(rotatePlan([], 3)).toEqual([]);
  });
});

describe("toQuoteRows", () => {
  it("clé d'idempotence du §8", () => {
    expect(fareKey(fare())).toBe("travelpayouts|GVA|BKK|2027-03-14|2027-03-28|economy|QR|61200");
  });
  it("fusionne les doublons en gardant l'observation la plus récente", () => {
    const rows = toQuoteRows([fare(), fare({ observedAt: "2026-12-03T12:00:00.000Z" }), fare({ priceCents: 70000 })]);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.observed_at).toBe("2026-12-03T12:00:00.000Z");
  });
  it("expires_at = observation + durée du niveau tiède (§7.1)", () => {
    const row = toQuoteRows([fare()])[0]!;
    expect(Date.parse(row.expires_at) - Date.parse(row.observed_at)).toBe(FRESHNESS.warm.ttlMin * 60_000);
  });
  it("aller simple → return_date null ; champs absents → null", () => {
    const row = toQuoteRows([fare({ returnDate: undefined })])[0]!;
    expect([row.return_date, row.duration_min, row.depart_time, row.baggage_included, row.market]).toEqual([null, null, null, null, null]);
  });
  it("écarte les lignes invalides et les codes compagnie inexploitables", () => {
    expect(toQuoteRows([fare({ priceCents: 0 }), fare({ origin: "GENEVE" }), fare({ departDate: "bientôt" }), fare({ observedAt: "?" })])).toEqual([]);
    expect(toQuoteRows([fare({ carriers: ["QR", "Qatar"] })])[0]!.carriers).toEqual(["QR"]);
  });
});

describe("planDemandRequests", () => {
  const clusterAirports = new Map([["gva", ["GVA", "LYS"]]]);
  const search = (over: Record<string, unknown> = {}) => ({
    mode: "known",
    origins: { cluster: "gva", includeNearby: true, maxGroundMin: 300 },
    destinations: { cities: ["BKK"], includeNearby: false },
    dates: { departFrom: "2027-02-10", departTo: "2027-03-20", stayMinDays: 10, stayMaxDays: 16 },
    cabin: "economy",
    ...over,
  });
  const base = { clusterAirports, today: "2026-12-03", topRoutes: 10, monthsMax: 12 };

  it("développe le cluster et les mois de la fenêtre de départ", () => {
    const plan = planDemandRequests({ ...base, searches: [search()] });
    expect(plan).toEqual([
      { origin: "GVA", destination: "BKK", month: "2027-02", cabin: "economy", oneWay: false },
      { origin: "GVA", destination: "BKK", month: "2027-03", cabin: "economy", oneWay: false },
      { origin: "LYS", destination: "BKK", month: "2027-02", cabin: "economy", oneWay: false },
      { origin: "LYS", destination: "BKK", month: "2027-03", cabin: "economy", oneWay: false },
    ]);
  });
  it("classe par volume et garde les N premières routes", () => {
    const tyo = search({ origins: { airports: ["GVA"] }, destinations: { airports: ["NRT"] }, cabin: "business", dates: { departFrom: "2027-05-01", departTo: "2027-05-31" } });
    const plan = planDemandRequests({ ...base, topRoutes: 1, searches: [search(), tyo, tyo] });
    expect(plan).toEqual([{ origin: "GVA", destination: "NRT", month: "2027-05", cabin: "business", oneWay: true }]);
  });
  it("ignore les recherches mal formées, hors fenêtre ou sans destination", () => {
    const plan = planDemandRequests({
      ...base,
      searches: [null, "x", {}, search({ cabin: "luxe" }), search({ destinations: undefined }), search({ dates: { departFrom: "2029-01-01", departTo: "2029-01-31" } })],
    });
    expect(plan).toEqual([]);
  });
});

describe("déclaration des jobs", () => {
  it("les jobs de la phase 1 sont déclarés avec leur horaire", () => {
    const byName = Object.fromEntries(JOBS.map((j) => [j.name, j.cron]));
    expect(byName).toMatchObject({ "fx-rates": "0 6 * * *", "ingest-cluster-routes": "0 1 * * *", "build-history": "30 5 * * *" });
    expect(Object.keys(byName)).toEqual(expect.arrayContaining(["ingest-demand", "prune-quotes"]));
  });
  it("le vrai Travelpayouts n'est branché qu'avec un jeton, jamais en test", () => {
    expect(shouldUseRealTravelpayouts({ NODE_ENV: "development", TRAVELPAYOUTS_TOKEN: undefined })).toBe(false);
    expect(shouldUseRealTravelpayouts({ NODE_ENV: "test", TRAVELPAYOUTS_TOKEN: "x" })).toBe(false);
    expect(shouldUseRealTravelpayouts({ NODE_ENV: "production", TRAVELPAYOUTS_TOKEN: "x" })).toBe(true);
  });
});
