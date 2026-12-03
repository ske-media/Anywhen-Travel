import { describe, expect, it } from "vitest";
import { mmrOrder, similarity, type MmrItem } from "./mmr";
import { search } from "./search";
import { constraints, quote, snapshot } from "./testing/fixtures";

const item = (relevance: number, over: Partial<MmrItem> = {}): MmrItem => ({ relevance, destCity: "BKK", mainCarrier: "TG", departDay: 100, returnDay: 114, ...over });

describe("MMR (§9.10)", () => {
  it("« trop proche » = même destination, même compagnie, dates à ± 2 jours", () => {
    expect(similarity(item(1), item(1, { departDay: 102, returnDay: 112 }))).toBe(1);
    expect(similarity(item(1), item(1, { departDay: 103 }))).toBe(0);
    expect(similarity(item(1), item(1, { returnDay: 117 }))).toBe(0);
    expect(similarity(item(1), item(1, { mainCarrier: "EK" }))).toBe(0);
    expect(similarity(item(1), item(1, { destCity: "HKT" }))).toBe(0);
    expect(similarity(item(1, { returnDay: null }), item(1, { returnDay: null }))).toBe(1);
  });

  it("λ = 0,7 : un quasi-doublon est rétrogradé derrière un résultat différent", () => {
    const items = [item(1.0), item(0.95, { departDay: 101 }), item(0.7, { mainCarrier: "EK" }), item(0.5, { destCity: "HKT" })];
    // 2e tour : 0,7×0,95 − 0,3 = 0,365 < 0,7×0,7 = 0,49.
    expect(mmrOrder(items, 4)).toEqual([0, 2, 1, 3]);
    expect(mmrOrder(items, 2)).toEqual([0, 2]);
    // λ = 1 : pertinence pure.
    expect(mmrOrder(items, 4, 1)).toEqual([0, 1, 2, 3]);
    expect(mmrOrder([], 5)).toEqual([]);
  });

  it("à égalité, garde l'ordre d'entrée (déterministe)", () => {
    expect(mmrOrder([item(0.5, { destCity: "A" }), item(0.5, { destCity: "B" }), item(0.5, { destCity: "C" })], 3)).toEqual([0, 1, 2]);
  });

  it("dans la recherche : diversifie les premiers résultats et plafonne à 50", () => {
    const dates = { departFrom: "2027-03-01", departTo: "2027-03-30", stayMinDays: 7, stayMaxDays: 7 };
    const q = [];
    for (let d = 1; d <= 30; d++) {
      const dep = `2027-03-${String(d).padStart(2, "0")}`;
      const ret = d + 7 <= 31 ? `2027-03-${String(d + 7).padStart(2, "0")}` : `2027-04-${String(d + 7 - 31).padStart(2, "0")}`;
      q.push(quote("GVA", "BKK", dep, 60000 + d * 100, { returnDate: ret, carriers: ["TG"] }));
      q.push(quote("GVA", "BKK", dep, 62000 + d * 100, { returnDate: ret, carriers: ["EK"], durationMin: 600 }));
      q.push(quote("GVA", "BKK", dep, 64000 + d * 100, { returnDate: ret, carriers: ["QR"], durationMin: 590 }));
    }
    const out = search(snapshot(q), constraints({ dates }));
    expect(out.stats.candidates).toBe(90);
    expect(out.itineraries).toHaveLength(50);
    expect(new Set(out.itineraries.map((i) => i.id)).size).toBe(50);
    // Le moins cher d'abord ; le même vol TG décalé d'un ou deux jours est rétrogradé derrière des résultats différents.
    const key = (i: (typeof out.itineraries)[number]) => `${i.tickets[0]!.carriers[0]} ${i.legs[0]!.kind === "flight" && i.legs[0]!.depart.slice(0, 10)}`;
    expect(out.itineraries[0]!.cost.totalCents).toBe(60100);
    expect(out.itineraries.slice(0, 3).map(key)).toEqual(["TG 2027-03-01", "TG 2027-03-04", "TG 2027-03-07"]);
    const rank = (k: string) => out.itineraries.findIndex((i) => key(i) === k);
    expect(rank("EK 2027-03-01")).toBeLessThan(rank("TG 2027-03-02"));
    expect(out.itineraries[0]!.legs[0]).toMatchObject({ stops: 0 });
  });
});
