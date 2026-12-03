import { describe, expect, it } from "vitest";
import { leadBucket } from "./deal";
import { computeDealScore, indexHistory, percentileOf, pickDistribution } from "./dealScore";
import { confidenceAt } from "./freshness";
import { search } from "./search";
import { constraints, historyRow, quote, snapshot } from "./testing/fixtures";

const query = { routeKeys: ["GVA-BKK", "CH-TH", "europe-west>asia-southeast"] as [string, string, string], cabin: "economy" as const, month: 3, leadBucket: 3, tripType: "rt" as const };

describe("Deal Score — choix de la distribution (§9.7.1)", () => {
  it("prend le niveau aéroports quand n ≥ 30", () => {
    const idx = indexHistory([historyRow("GVA-BKK", 1, { n: 30 }), historyRow("CH-TH", 2, { n: 500 })]);
    expect(pickDistribution(idx, query)!.routeLevel).toBe(1);
  });
  it("remonte au pays, puis à la région, si n < 30", () => {
    const rows = [historyRow("GVA-BKK", 1, { n: 29 }), historyRow("CH-TH", 2, { n: 12 }), historyRow("europe-west>asia-southeast", 3, { n: 900 })];
    expect(pickDistribution(indexHistory(rows), query)!.routeLevel).toBe(3);
    expect(pickDistribution(indexHistory(rows.slice(0, 2).concat(historyRow("CH-TH", 2, { n: 80 }))), query)!.routeLevel).toBe(2);
  });
  it("à défaut de niveau suffisant, garde le plus fourni ; null s'il n'y a rien", () => {
    const idx = indexHistory([historyRow("GVA-BKK", 1, { n: 8 }), historyRow("CH-TH", 2, { n: 20 })]);
    expect(pickDistribution(idx, query)!.n).toBe(20);
    expect(pickDistribution(idx, { ...query, cabin: "business" })).toBeNull();
    expect(pickDistribution(idx, { ...query, month: 4 })).toBeNull();
    expect(pickDistribution(idx, { ...query, tripType: "ow" })).toBeNull();
    expect(pickDistribution(indexHistory([historyRow("GVA-BKK", 1, { n: 0 })]), { ...query, routeKeys: ["GVA-BKK", null, null] })).toBeNull();
  });
});

describe("Deal Score — percentile et score (§9.7.2-4)", () => {
  const d = historyRow("GVA-BKK", 1);
  it("interpole entre les quantiles", () => {
    expect(percentileOf(40000, d)).toBe(0);
    expect(percentileOf(45000, d)).toBe(0);
    expect(percentileOf(50000, d)).toBeCloseTo(0.05);
    expect(percentileOf(52500, d)).toBeCloseTo(0.075);
    expect(percentileOf(63000, d)).toBeCloseTo(0.22);
    expect(percentileOf(80000, d)).toBeCloseTo(0.5);
    expect(percentileOf(87500, d)).toBeCloseTo(0.625);
    // Au-delà de p75 : pente prolongée, plafonnée à 1.
    expect(percentileOf(101000, d)).toBeCloseTo(0.85);
    expect(percentileOf(500000, d)).toBe(1);
  });
  it("tolère les quantiles manquants ou incohérents", () => {
    expect(percentileOf(70000, historyRow("x", 1, { minCents: null, p05: null, p10: null, p25: 60000, p50: 80000, p75: null }))).toBeCloseTo(0.375);
    expect(percentileOf(70000, historyRow("x", 1, { minCents: null, p05: null, p10: null, p25: null, p50: null, p75: null }))).toBeNull();
    expect(percentileOf(90000, historyRow("x", 1, { minCents: null, p05: null, p10: null, p25: null, p50: 80000, p75: null }))).toBe(0.75);
    expect(percentileOf(90000, historyRow("x", 1, { p50: 95000, p75: 95000 }))).toBeCloseTo(0.25 + (25 / 30) * 0.25);
    expect(percentileOf(99000, historyRow("x", 1, { p50: 95000, p75: 95000 }))).toBe(1);
    // p10 < p05 : point ignoré.
    expect(percentileOf(60000, historyRow("x", 1, { p10: 1000 }))).toBeCloseTo(0.05 + (10000 / 15000) * 0.2);
  });
  it("dealScore = round(100 × (1 − p)), confiance = min(1, n/200) × confiance du prix", () => {
    expect(computeDealScore(63000, d, 0.8)).toMatchObject({ dealScore: 78, dealConfidence: 0.8 });
    expect(computeDealScore(63000, { ...d, n: 50 }, 0.8).dealConfidence).toBeCloseTo(0.2);
    expect(computeDealScore(40000, d, 1).dealScore).toBe(100);
    expect(computeDealScore(999999, d, 1).dealScore).toBe(0);
    expect(computeDealScore(63000, null, 1)).toEqual({ dealScore: null, dealConfidence: 0, distribution: null });
    expect(computeDealScore(1, historyRow("x", 1, { minCents: null, p05: null, p10: null, p25: null, p50: null, p75: null }), 1).dealScore).toBeNull();
  });
});

describe("Deal Score — dans la recherche", () => {
  const RT = { returnDate: "2027-03-24" };
  const quotes = () => [quote("GVA", "BKK", "2027-03-10", 90000, RT), quote("MXP", "BKK", "2027-03-10", 63000, RT)];
  const lead = leadBucket(97);

  it("note le prix des billets seuls (hors trajet sol) face à la route aéroport principal → destination", () => {
    const out = search(snapshot(quotes(), { history: [historyRow("GVA-BKK", 1, { leadBucket: lead })] }), constraints());
    const milan = out.itineraries.find((i) => i.cost.totalCents === 72000)!;
    const direct = out.itineraries.find((i) => i.cost.totalCents === 90000)!;
    const conf = confidenceAt("warm", 2);
    expect(milan.dealScore).toBe(78);
    expect(milan.dealConfidence).toBeCloseTo(conf);
    expect(milan.freshness).toEqual({ oldestObservedAt: "2026-12-03T06:00:00Z", verified: false, confidence: conf });
    // 900 : entre p50 (800) et p75 (950) → p = 0,667.
    expect(direct.dealScore).toBe(33);
    expect(out.itineraries[0]).toBe(milan);
  });

  it("repli pays puis région, confiance réduite par n", () => {
    const history = [historyRow("GVA-BKK", 1, { leadBucket: lead, n: 5 }), historyRow("CH-TH", 2, { leadBucket: lead, n: 100, p10: 63000, p25: 70000 })];
    const milan = search(snapshot(quotes(), { history }), constraints()).itineraries[0]!;
    expect(milan.dealScore).toBe(90);
    expect(milan.dealConfidence).toBeCloseTo(0.5 * confidenceAt("warm", 2));
    const region = [historyRow("europe-west>asia-southeast", 3, { leadBucket: lead, n: 1000 })];
    expect(search(snapshot(quotes(), { history: region }), constraints()).itineraries[0]!.dealScore).toBe(78);
  });

  it("essaie le code ville au niveau 1 pour un aéroport secondaire", () => {
    const q = [quote("GVA", "DMK", "2027-03-10", 63000, RT)];
    const history = [historyRow("GVA-BKK", 1, { leadBucket: lead }), historyRow("CH-TH", 2, { leadBucket: lead, n: 20, p10: 63000, p25: 70000 })];
    expect(search(snapshot(q, { history }), constraints()).itineraries[0]!.dealScore).toBe(78);
  });

  it("null sans distribution ; cabine et mois font partie de la clé", () => {
    expect(search(snapshot(quotes()), constraints()).itineraries[0]).toMatchObject({ dealScore: null, dealConfidence: 0 });
    const wrong = [historyRow("GVA-BKK", 1, { leadBucket: lead, cabin: "business" }), historyRow("GVA-BKK", 1, { leadBucket: lead, month: 4 })];
    expect(search(snapshot(quotes(), { history: wrong }), constraints()).itineraries[0]!.dealScore).toBeNull();
  });

  it("aller-retour sans historique « rt » : compose les distributions « ow » des deux sens", () => {
    const ow = { leadBucket: lead, tripType: "ow" as const, minCents: 20000, p05: 22000, p10: 25000, p25: 30000, p50: 40000, p75: 50000 };
    const q = [quote("GVA", "BKK", "2027-03-10", 30000), quote("BKK", "GVA", "2027-03-24", 25000), quote("GVA", "BKK", "2027-03-10", 80000, RT)];
    // Retour : distribution propre au sens BKK → GVA, moins fournie (n = 100).
    const back = historyRow("BKK-GVA", 1, { ...ow, n: 100, minCents: 15000, p05: 18000, p10: 20000, p25: 25000, p50: 35000, p75: 45000 });
    const out = search(snapshot(q, { history: [historyRow("GVA-BKK", 1, ow), back] }), constraints({ levers: { L04_splitOneWays: true } }));
    const pair = out.itineraries[0]!;
    // 550 face à p25 = 300 + 250 = 550 → p = 0,25 ; n = min(400, 100).
    expect(pair.tickets).toHaveLength(2);
    expect(pair.dealScore).toBe(75);
    expect(pair.dealConfidence).toBeCloseTo(0.5 * confidenceAt("warm", 2));
    // Un seul sens connu : compté deux fois (p25 = 600 → 550 entre p10 = 500 et p25).
    const single = search(snapshot(q, { history: [historyRow("GVA-BKK", 1, ow)] }), constraints()).itineraries[0]!;
    expect(single.dealScore).toBe(83);
    // Seul le sens retour connu : idem.
    expect(search(snapshot(q, { history: [back] }), constraints()).itineraries[0]!.dealScore).toBe(69);
    // La référence « historique » utilise la même composition (p50 = 400 + 350).
    const noRt = search(snapshot(q.slice(0, 2), { history: [historyRow("GVA-BKK", 1, ow), back] }), constraints()).itineraries[0]!;
    expect(noRt.reference).toMatchObject({ basis: "history", totalCents: 75000 });
    // Un historique « rt » présent reste prioritaire.
    const withRt = search(snapshot(q, { history: [historyRow("GVA-BKK", 1, ow), historyRow("GVA-BKK", 1, { leadBucket: lead })] }), constraints()).itineraries[0]!;
    expect(withRt.dealScore).toBe(90);
  });

  it("un prix vérifié et récent a une confiance plus haute ; la plus faible des billets l'emporte", () => {
    const q = [
      quote("GVA", "LIS", "2027-03-10", 15000, { verified: true, source: "serpapi", observedAt: "2026-12-03T07:30:00Z" }),
      quote("LIS", "GVA", "2027-03-24", 15000, { observedAt: "2026-12-02T08:00:00Z" }),
    ];
    const it0 = search(snapshot(q), constraints({ destinations: { cities: ["LIS"] } })).itineraries[0]!;
    expect(it0.freshness.verified).toBe(false);
    expect(it0.freshness.oldestObservedAt).toBe("2026-12-02T08:00:00Z");
    expect(it0.freshness.confidence).toBeCloseTo(confidenceAt("warm", 24));
    const solo = search(snapshot(q.slice(0, 1)), constraints({ destinations: { cities: ["LIS"] }, dates: { stayMinDays: undefined, stayMaxDays: undefined } })).itineraries[0]!;
    expect(solo.freshness).toMatchObject({ verified: true, confidence: confidenceAt("hot", 0.5) });
  });
});
