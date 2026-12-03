import { itinerarySchema } from "@anywhen/contracts";
import { describe, expect, it } from "vitest";
import { search } from "./search";
import { constraints, quote, snapshot } from "./testing/fixtures";

const base = { destinations: { cities: ["LIS"] }, dates: { stayMinDays: 7, stayMaxDays: 7 } };
const quotes = () => [
  quote("GVA", "LIS", "2027-03-10", 40000, { returnDate: "2027-03-17", carriers: ["TP"], durationMin: 150 }),
  quote("GVA", "LIS", "2027-03-10", 15000, { carriers: ["U2"], durationMin: 150, departTime: "06:40", arriveTime: "08:15" }),
  quote("LIS", "GVA", "2027-03-17", 15500, { carriers: ["TP"], durationMin: 150, departTime: "21:10" }),
];

describe("L04 — deux allers simples", () => {
  it("DoD : deux allers simples battent l'aller-retour", () => {
    const out = search(snapshot(quotes()), constraints(base));
    const best = out.itineraries[0]!;
    expect(() => itinerarySchema.parse(best)).not.toThrow();
    expect(best.cost.totalCents).toBe(30500);
    expect(best.tickets).toHaveLength(2);
    expect(best.tickets.map((t) => t.legIndexes)).toEqual([[0], [1]]);
    expect(best.tickets.map((t) => t.carriers[0])).toEqual(["U2", "TP"]);
    expect(best.tickets[0]).toMatchObject({ source: "travelpayouts", market: "ch", verified: false, observedAt: "2026-12-03T06:00:00Z" });
    expect(best.reference).toMatchObject({ totalCents: 40000, departDate: "2027-03-10", returnDate: "2027-03-17" });
    expect(best.levers).toEqual([
      expect.objectContaining({
        id: "L04_splitOneWays",
        savingCents: 9500,
        data: { outboundCarrier: "U2", inboundCarrier: "TP", sameCarrier: false, withoutLeverCents: 40000 },
      }),
    ]);
    expect(best.explanation).toEqual(["Deux allers simples sur deux compagnies : −95 CHF"]);
    // Deux billets, mais aucune correspondance entre eux : pas de self-transfer, pas de pénalité.
    expect(best.risk).toEqual({ selfTransfer: false, minConnectionMin: 0, overnightAirport: false, score: 0 });
    expect(best.cost.riskPenaltyCents).toBe(0);
  });

  it("construit les horaires locaux des vols", () => {
    const best = search(snapshot(quotes()), constraints(base)).itineraries[0]!;
    expect(best.legs[0]).toMatchObject({ kind: "flight", from: "GVA", to: "LIS", depart: "2027-03-10T06:40:00", arrive: "2027-03-10T08:15:00", carrier: "U2" });
    // Arrivée inconnue : départ + durée, convertie dans le fuseau d'arrivée (Lisbonne 21:10 + 2 h 30 = 00:40 à Genève).
    expect(best.legs[1]).toMatchObject({ from: "LIS", to: "GVA", depart: "2027-03-17T21:10:00", arrive: "2027-03-18T00:40:00" });
    expect(best.durationMin).toEqual({ outbound: 150, inbound: 150 });
  });

  it("ne s'active pas quand le levier est désactivé", () => {
    const out = search(snapshot(quotes()), constraints({ ...base, levers: { L04_splitOneWays: false } }));
    expect(out.itineraries).toHaveLength(1);
    const only = out.itineraries[0]!;
    expect(only.cost.totalCents).toBe(40000);
    expect(only.tickets).toHaveLength(1);
    expect(only.tickets[0]!.legIndexes).toEqual([0, 1]);
    expect(only.levers).toEqual([]);
    // Billet aller-retour : horaire du retour inconnu → 00:00 le jour du retour.
    expect(only.legs[1]).toMatchObject({ from: "LIS", to: "GVA", depart: "2027-03-17T00:00:00" });
  });

  it("garde l'aller-retour quand il est moins cher", () => {
    const q = quotes();
    q[0] = quote("GVA", "LIS", "2027-03-10", 29000, { returnDate: "2027-03-17", durationMin: 150 });
    const out = search(snapshot(q), constraints(base));
    expect(out.itineraries[0]!.cost.totalCents).toBe(29000);
    expect(out.itineraries[0]!.levers).toEqual([]);
  });

  it("même compagnie des deux côtés : phrase adaptée", () => {
    const q = quotes();
    q[2] = quote("LIS", "GVA", "2027-03-17", 15500, { carriers: ["U2"], durationMin: 150 });
    const best = search(snapshot(q), constraints(base)).itineraries[0]!;
    expect(best.explanation).toEqual(["Deux allers simples séparés : −95 CHF"]);
    expect(best.levers[0]!.data).toMatchObject({ sameCarrier: true });
  });

  it("sans aller-retour disponible, la référence vient de l'historique", () => {
    const q = quotes().slice(1);
    const history = [
      { routeKey: "GVA-LIS", routeLevel: 1 as const, cabin: "economy" as const, month: 3, leadBucket: 3, tripType: "rt" as const, n: 100, minCents: 20000, p05: 22000, p10: 25000, p25: 30000, p50: 36000, p75: 45000 },
    ];
    const best = search(snapshot(q, { history }), constraints(base)).itineraries[0]!;
    expect(best.reference).toEqual({ totalCents: 36000, origin: "GVA", destination: "LIS", basis: "history" });
    // Aucune solution sans le levier : il porte toute l'économie.
    expect(best.levers[0]).toMatchObject({ id: "L04_splitOneWays", savingCents: 5500 });
    expect(best.levers[0]!.data!.withoutLeverCents).toBeNull();
  });
});
