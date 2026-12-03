import { itinerarySchema } from "@anywhen/contracts";
import { describe, expect, it } from "vitest";
import { search } from "./search";
import { constraints, quote, snapshot } from "./testing/fixtures";

const RT = { returnDate: "2027-03-24" };
const quotes = () => [
  quote("GVA", "BKK", "2027-03-10", 90000, RT),
  quote("MXP", "BKK", "2027-03-10", 63000, { ...RT, carriers: ["TG"] }),
];

describe("L02 — aéroports proches", () => {
  it("DoD : le départ de Milan bat le direct depuis Genève, trajet sol aller et retour compris", () => {
    const out = search(snapshot(quotes()), constraints());
    const best = out.itineraries[0]!;
    expect(() => itinerarySchema.parse(best)).not.toThrow();
    // 630 de billet + 2 × 45 de train = 720, contre 900 depuis Genève.
    expect(best.cost).toMatchObject({ ticketsCents: 63000, groundCents: 9000, totalCents: 72000 });
    expect(best.legs.map((l) => l.kind)).toEqual(["ground", "flight", "flight", "ground"]);
    expect(best.legs[0]).toMatchObject({ from: "GVA", to: "MXP", mode: "train", durationMin: 240, priceCents: 4500 });
    expect(best.legs[3]).toMatchObject({ from: "MXP", to: "GVA", mode: "train" });
    expect(best.durationMin).toEqual({ outbound: 240 + 660, inbound: 660 + 240 });
    expect(best.reference).toMatchObject({ totalCents: 90000, origin: "GVA", destination: "BKK", basis: "quote" });
    expect(out.reference).toEqual(best.reference);

    expect(best.levers).toHaveLength(1);
    expect(best.levers[0]).toMatchObject({
      id: "L02_nearbyAirports",
      savingCents: 18000,
      data: {
        homeAirport: "GVA",
        originAirport: "MXP",
        returnAirport: "MXP",
        groundMode: "train",
        groundMinutesOutbound: 240,
        groundMinutesInbound: 240,
        groundCents: 9000,
        priceEstimated: false,
        withoutLeverCents: 90000,
      },
    });
    expect(best.explanation).toEqual(["Départ de Milan-Malpensa : −180 CHF (4 h de train depuis Genève inclus)"]);
    // Le billet direct reste proposé, sans levier.
    const direct = out.itineraries.find((i) => i.cost.totalCents === 90000)!;
    expect(direct.levers).toEqual([]);
    expect(direct.explanation).toEqual([]);
  });

  it("ne s'active pas quand le levier est désactivé", () => {
    const out = search(snapshot(quotes()), constraints({ levers: { L02_nearbyAirports: false } }));
    expect(out.itineraries).toHaveLength(1);
    expect(out.itineraries[0]!.cost.totalCents).toBe(90000);
    expect(out.itineraries[0]!.levers).toEqual([]);
  });

  it("ne s'active pas sans includeNearby, ni au-delà de maxGroundMin", () => {
    for (const origins of [{ includeNearby: false }, { maxGroundMin: 200 }]) {
      const out = search(snapshot(quotes()), constraints({ origins }));
      expect(out.itineraries.map((i) => i.cost.totalCents)).toEqual([90000]);
    }
  });

  it("n'est pas retenu quand le trajet sol annule l'écart de prix", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 70000, RT), quote("MXP", "BKK", "2027-03-10", 63000, RT)];
    const out = search(snapshot(q), constraints());
    expect(out.itineraries[0]!.cost.totalCents).toBe(70000);
    const viaMilan = out.itineraries[1]!;
    expect(viaMilan.cost.totalCents).toBe(72000);
    // Levier utilisé mais sans économie : jamais de montant négatif, pas de montant dans la phrase.
    expect(viaMilan.levers[0]).toMatchObject({ id: "L02_nearbyAirports", savingCents: 0 });
    expect(viaMilan.explanation[0]).toBe("Départ de Milan-Malpensa (4 h de train depuis Genève inclus)");
  });

  it("estime le prix du trajet sol au km quand il est inconnu", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 90000, RT), quote("LYS", "BKK", "2027-03-10", 60000, RT)];
    const best = search(snapshot(q), constraints()).itineraries[0]!;
    const ground = best.legs[0]!;
    expect(ground).toMatchObject({ kind: "ground", from: "GVA", to: "LYS", mode: "bus", priceEstimated: true });
    // ~98 km à 0,25 CHF/km.
    expect(ground.kind === "ground" && ground.priceCents).toBeGreaterThan(2000);
    expect(ground.kind === "ground" && ground.priceCents).toBeLessThan(3000);
    expect(best.levers[0]!.data).toMatchObject({ originAirport: "LYS", priceEstimated: true });
    expect(best.explanation[0]).toMatch(/^Départ de Lyon-Saint-Exupéry : −\d+ CHF \(2 h de bus depuis Genève inclus, prix du trajet estimé\)$/);
  });

  it("compte le train par voyageur et la voiture une seule fois", () => {
    const q = [quote("MXP", "BKK", "2027-03-10", 63000, RT), quote("ZRH", "BKK", "2027-03-10", 64000, RT)];
    const out = search(snapshot(q), constraints({ travelers: { adults: 2, children: 1 } }));
    const byOrigin = (iata: string) => out.itineraries.find((i) => i.levers[0]?.data?.originAirport === iata)!;
    expect(byOrigin("MXP").cost).toMatchObject({ ticketsCents: 189000, groundCents: 2 * 3 * 4500 });
    expect(byOrigin("ZRH").cost).toMatchObject({ ticketsCents: 192000, groundCents: 2 * 9000 });
    expect(byOrigin("ZRH").explanation[0]).toContain("2 h 50 de voiture depuis Genève inclus");
  });

  it("deux allers simples : trajet sol compté seulement du côté où l'aéroport voisin est utilisé", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 90000, RT),
      quote("MXP", "BKK", "2027-03-10", 20000),
      quote("BKK", "GVA", "2027-03-24", 30000),
    ];
    const best = search(snapshot(q), constraints()).itineraries[0]!;
    expect(best.cost).toMatchObject({ ticketsCents: 50000, groundCents: 4500, totalCents: 54500 });
    expect(best.legs.map((l) => l.kind)).toEqual(["ground", "flight", "flight"]);
    expect(best.levers.map((l) => l.id).sort()).toEqual(["L02_nearbyAirports", "L04_splitOneWays"]);
    expect(best.levers.find((l) => l.id === "L02_nearbyAirports")!.data).toMatchObject({
      originAirport: "MXP",
      returnAirport: null,
      groundMinutesInbound: 0,
    });
  });

  it("retour seul vers un aéroport voisin : phrase « Retour à … »", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 30000), quote("BKK", "MXP", "2027-03-24", 20000)];
    const best = search(snapshot(q), constraints()).itineraries[0]!;
    expect(best.cost.groundCents).toBe(4500);
    expect(best.explanation.join(" ")).toContain("Retour à Milan-Malpensa");
    expect(best.explanation.join(" ")).toContain("4 h de train jusqu'à Genève inclus");
  });
});
