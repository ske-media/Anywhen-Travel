import { describe, expect, it } from "vitest";
import { normalizeSavings, search } from "./search";
import { constraints, historyRow, quote, snapshot } from "./testing/fixtures";

const RT = { returnDate: "2027-03-24" };

describe("attribution contrefactuelle (§9.8)", () => {
  it("désactive chaque levier utilisé un par un et normalise sur l'économie totale", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 90000, RT),
      quote("MXP", "BKK", "2027-03-10", 63000, RT),
      quote("MXP", "BKK", "2027-03-10", 25000, { carriers: ["TG"] }),
      quote("BKK", "MXP", "2027-03-24", 26000, { carriers: ["EK"] }),
      quote("GVA", "BKK", "2027-03-10", 40000),
      quote("BKK", "GVA", "2027-03-24", 41000),
    ];
    const best = search(snapshot(q), constraints()).itineraries[0]!;
    // 250 + 260 de billets + 90 de train = 600 ; référence 900 → 300 d'économie.
    expect(best.cost.totalCents).toBe(60000);
    expect(best.reference!.totalCents).toBe(90000);
    const l02 = best.levers.find((l) => l.id === "L02_nearbyAirports")!;
    const l04 = best.levers.find((l) => l.id === "L04_splitOneWays")!;
    // Sans L02 : deux allers simples depuis Genève = 810 (+210). Sans L04 : AR depuis Milan = 720 (+120).
    expect(l02.data!.withoutLeverCents).toBe(81000);
    expect(l04.data!.withoutLeverCents).toBe(72000);
    expect(l02.savingCents).toBe(19091);
    expect(l04.savingCents).toBe(10909);
    expect(l02.savingCents + l04.savingCents).toBe(best.reference!.totalCents - best.cost.totalCents);
    // Leviers et phrases triés par économie décroissante.
    expect(best.levers.map((l) => l.id)).toEqual(["L02_nearbyAirports", "L04_splitOneWays"]);
    expect(best.explanation).toEqual([
      "Départ de Milan-Malpensa : −191 CHF (4 h de train depuis Genève inclus)",
      "Deux allers simples sur deux compagnies : −109 CHF",
    ]);
  });

  it("n'affiche jamais d'économie négative et ne déclare que les leviers de la phase 1", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 50000, RT),
      quote("MXP", "BKK", "2027-03-10", 63000, RT),
      quote("LYS", "BKK", "2027-03-10", 30000),
      quote("BKK", "ZRH", "2027-03-24", 31000),
    ];
    const out = search(snapshot(q), constraints({ levers: { L05_selfTransfer: true, L13_errorFares: true } }));
    for (const it0 of out.itineraries) {
      for (const l of it0.levers) {
        expect(l.savingCents).toBeGreaterThanOrEqual(0);
        expect(["L01_flexDates", "L02_nearbyAirports", "L04_splitOneWays"]).toContain(l.id);
      }
      const sum = it0.levers.reduce((s, l) => s + l.savingCents, 0);
      expect(sum).toBe(it0.levers.length ? Math.max(0, it0.reference!.totalCents - it0.cost.totalCents) : 0);
      expect(it0.explanation.join(" ")).not.toMatch(/−0 CHF|--/);
    }
    // Départ de Lyon, retour à Zurich : phrase à deux aéroports.
    const openJaw = out.itineraries.find((i) => i.tickets.length === 2)!;
    expect(openJaw.explanation.join(" ")).toContain("Départ de Lyon-Saint-Exupéry, retour à Zurich");
  });

  it("référence par l'historique (p50 × voyageurs) quand aucun billet sans levier n'existe", () => {
    const q = [quote("MXP", "BKK", "2027-03-10", 30000, RT)];
    const out = search(snapshot(q, { history: [historyRow("CH-TH", 2, { n: 60 })] }), constraints({ travelers: { adults: 2 } }));
    const best = out.itineraries[0]!;
    expect(best.reference).toEqual({ totalCents: 160000, origin: "GVA", destination: "BKK", basis: "history" });
    expect(best.cost.totalCents).toBe(60000 + 18000);
    expect(best.levers).toEqual([expect.objectContaining({ id: "L02_nearbyAirports", savingCents: 82000 })]);
  });

  it("sans aucune référence : levier déclaré, économie 0, pas de montant", () => {
    const best = search(snapshot([quote("MXP", "BKK", "2027-03-10", 30000, RT)]), constraints()).itineraries[0]!;
    expect(best.reference).toBeUndefined();
    expect(best.levers).toEqual([expect.objectContaining({ id: "L02_nearbyAirports", savingCents: 0 })]);
    expect(best.explanation).toEqual(["Départ de Milan-Malpensa (4 h de train depuis Genève inclus)"]);
  });

  it("normalizeSavings : prorata entier, somme exacte, cas limites", () => {
    expect(normalizeSavings([21000, 12000], 30000)).toEqual([19091, 10909]);
    expect(normalizeSavings([1, 1, 1], 100)).toEqual([34, 33, 33]);
    expect(normalizeSavings([0, 0], 101)).toEqual([51, 50]);
    expect(normalizeSavings([-5, 10], 40)).toEqual([0, 40]);
    expect(normalizeSavings([5, 10], 0)).toEqual([0, 0]);
    expect(normalizeSavings([5, 10], -20)).toEqual([0, 0]);
    expect(normalizeSavings([], 50)).toEqual([]);
  });
});
