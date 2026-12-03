import { describe, expect, it } from "vitest";
import { search } from "./search";
import { constraints, quote, snapshot } from "./testing/fixtures";

const dates = { departFrom: "2027-03-10", departTo: "2027-03-20", stayMinDays: 7, stayMaxDays: 10 };
const quotes = () => [
  // Dates d'ancrage (début de fenêtre, séjour minimal) : 900.
  quote("GVA", "BKK", "2027-03-10", 90000, { returnDate: "2027-03-17" }),
  // Six jours plus tard, séjour de 9 nuits : 610.
  quote("GVA", "BKK", "2027-03-16", 61000, { returnDate: "2027-03-25" }),
  // Hors fenêtre ou séjour hors bornes : jamais retenus.
  quote("GVA", "BKK", "2027-03-25", 10000, { returnDate: "2027-04-02" }),
  quote("GVA", "BKK", "2027-03-12", 10000, { returnDate: "2027-03-30" }),
  quote("GVA", "BKK", "2027-03-12", 10000, { returnDate: "2027-03-15" }),
];

describe("L01 — dates flexibles", () => {
  it("explore toute la fenêtre et les durées de séjour, et trouve la date la moins chère", () => {
    const out = search(snapshot(quotes()), constraints({ dates }));
    expect(out.itineraries.map((i) => i.cost.totalCents)).toEqual([61000, 90000]);
    const best = out.itineraries[0]!;
    const lever = best.levers.find((l) => l.id === "L01_flexDates")!;
    // Économie prouvée face aux dates d'ancrage : 900 − 610 = 290.
    expect(lever.data).toEqual({
      departDate: "2027-03-16",
      returnDate: "2027-03-25",
      anchorDepartDate: "2027-03-10",
      stayDays: 9,
      withoutLeverCents: 90000,
    });
    expect(lever.data!.withoutLeverCents as number - best.cost.totalCents).toBe(29000);
    // La référence §9.8 est prise aux mêmes dates ± 3 jours : l'économie affichée ne compte pas deux fois les dates.
    expect(best.reference).toMatchObject({ totalCents: 61000, departDate: "2027-03-16" });
    expect(lever.savingCents).toBe(0);
    expect(best.explanation).toEqual(["Dates flexibles (départ le 16 mars, retour le 25 mars)"]);
    // Le résultat aux dates d'ancrage n'utilise pas le levier.
    expect(out.itineraries[1]!.levers).toEqual([]);
  });

  it("ne s'active pas quand le levier est désactivé : dates figées sur le début de fenêtre et le séjour minimal", () => {
    const out = search(snapshot(quotes()), constraints({ dates, levers: { L01_flexDates: false } }));
    expect(out.itineraries.map((i) => i.cost.totalCents)).toEqual([90000]);
    expect(out.itineraries[0]!.levers).toEqual([]);
  });

  it("partage l'économie avec les autres leviers quand il y contribue", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 95000, { returnDate: "2027-03-17" }),
      quote("GVA", "BKK", "2027-03-16", 90000, { returnDate: "2027-03-23" }),
      quote("MXP", "BKK", "2027-03-10", 80000, { returnDate: "2027-03-17" }),
      quote("MXP", "BKK", "2027-03-16", 61000, { returnDate: "2027-03-23" }),
    ];
    const best = search(snapshot(q), constraints({ dates })).itineraries[0]!;
    // Total 610 + 90 = 700 ; référence (GVA, ± 3 jours) = 900 → 200 à répartir.
    expect(best.cost.totalCents).toBe(70000);
    expect(best.reference!.totalCents).toBe(90000);
    const byId = Object.fromEntries(best.levers.map((l) => [l.id, l.savingCents]));
    // Contrefactuels : sans L02 → 900 (+200) ; sans L01 → Milan le 10 = 890 (+190).
    expect(byId.L02_nearbyAirports! + byId.L01_flexDates!).toBe(20000);
    expect(byId.L02_nearbyAirports).toBe(10257);
    expect(byId.L01_flexDates).toBe(9743);
    expect(best.explanation).toEqual([
      "Départ de Milan-Malpensa : −103 CHF (4 h de train depuis Genève inclus)",
      "Dates flexibles (départ le 16 mars, retour le 23 mars) : −97 CHF",
    ]);
  });

  it("aller simple : la fenêtre de départ est explorée, sans retour", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 50000), quote("GVA", "BKK", "2027-03-01", 30000), quote("GVA", "BKK", "2027-03-18", 42000)];
    const out = search(snapshot(q), constraints({ dates: { departFrom: "2027-03-10", departTo: "2027-03-20", stayMinDays: undefined, stayMaxDays: undefined } }));
    expect(out.itineraries.map((i) => i.cost.totalCents)).toEqual([42000, 50000]);
    const best = out.itineraries[0]!;
    expect(best.directions.inbound).toBeUndefined();
    expect(best.durationMin).toEqual({ outbound: 660 });
    expect(best.levers[0]).toMatchObject({ id: "L01_flexDates", data: { returnDate: null, stayDays: null } });
    expect(best.explanation).toEqual(["Dates flexibles (départ le 18 mars)"]);
  });
});
