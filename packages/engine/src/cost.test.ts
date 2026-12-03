import { COST } from "@anywhen/config";
import { describe, expect, it } from "vitest";
import { search } from "./search";
import { constraints, quote, snapshot } from "./testing/fixtures";

const RT = { returnDate: "2027-03-24" };
const totals = (out: ReturnType<typeof search>) => out.itineraries.map((i) => i.cost.totalCents);

describe("coût total réel (§9.6)", () => {
  it("multiplie le prix par adulte par le nombre de voyageurs", () => {
    const out = search(snapshot([quote("GVA", "BKK", "2027-03-10", 90000, { ...RT, origPrice: 950, origCurrency: "EUR" })]), constraints({ travelers: { adults: 2, children: 1 } }));
    const it0 = out.itineraries[0]!;
    expect(it0.cost).toEqual({
      ticketsCents: 270000,
      bagsCents: 0,
      groundCents: 0,
      forcedNightsCents: 0,
      riskPenaltyCents: 0,
      stopoverBonusCents: 0,
      stopoverStayCents: 0,
      totalCents: 270000,
      currency: "CHF",
    });
    expect(it0.tickets[0]).toMatchObject({ priceCents: 270000, origPrice: 2850, origCurrency: "EUR" });
  });

  it("estime les bagages en soute quand ils ne sont pas inclus (barème compagnie, sinon forfait par défaut)", () => {
    const q = [
      // Barème U2 : 35 par bagage et par sens.
      quote("GVA", "BKK", "2027-03-10", 50000, { ...RT, carriers: ["U2"], baggageIncluded: false }),
      // Compagnie sans barème : forfait par défaut.
      quote("MXP", "BKK", "2027-03-10", 50000, { ...RT, carriers: ["W6"], baggageIncluded: false }),
    ];
    const out = search(snapshot(q), constraints({ bags: { cabin: 1, checked: 2 } }));
    const u2 = out.itineraries.find((i) => i.tickets[0]!.carriers[0] === "U2")!;
    const w6 = out.itineraries.find((i) => i.tickets[0]!.carriers[0] === "W6")!;
    expect(u2.cost).toMatchObject({ ticketsCents: 50000, bagsCents: 2 * 2 * 3500, totalCents: 64000 });
    expect(w6.cost).toMatchObject({ bagsCents: 2 * 2 * COST.defaultCheckedBagFeeCents, groundCents: 9000 });
    expect(u2.explanation).toContain("Bagage en soute estimé : +140 CHF");
  });

  it("ne compte aucun bagage s'il est inclus, inconnu, ou si aucun bagage en soute n'est demandé", () => {
    const q = (baggageIncluded: boolean | null) => [quote("GVA", "BKK", "2027-03-10", 50000, { ...RT, baggageIncluded })];
    expect(search(snapshot(q(true)), constraints({ bags: { cabin: 1, checked: 1 } })).itineraries[0]!.cost.bagsCents).toBe(0);
    expect(search(snapshot(q(null)), constraints({ bags: { cabin: 1, checked: 1 } })).itineraries[0]!.cost.bagsCents).toBe(0);
    expect(search(snapshot(q(false)), constraints({ bags: { cabin: 1, checked: 0 } })).itineraries[0]!.cost.bagsCents).toBe(0);
  });

  it("le bagage peut renverser le classement : un aller simple low-cost compte un sens", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 52000, RT),
      quote("GVA", "BKK", "2027-03-10", 24000, { carriers: ["U2"], baggageIncluded: false }),
      quote("BKK", "GVA", "2027-03-24", 24000, { carriers: ["U2"], baggageIncluded: false }),
    ];
    const out = search(snapshot(q), constraints({ bags: { cabin: 1, checked: 1 } }));
    // 240 + 35 + 240 + 35 = 550 > 520 : même nœud d'arrivée, l'aller-retour domine.
    expect(totals(out)).toEqual([52000]);
    expect(totals(search(snapshot(q), constraints()))).toEqual([48000]);
  });
});

describe("contraintes", () => {
  it("ignore les quotes expirées", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 40000, { ...RT, expiresAt: "2026-12-03T07:59:00Z" }),
      quote("GVA", "BKK", "2027-03-10", 90000, RT),
    ];
    const out = search(snapshot(q), constraints());
    expect(totals(out)).toEqual([90000]);
    expect(out.stats.quotesConsidered).toBe(1);
  });

  it("filtre cabine, escales et durée par sens", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 10000, { ...RT, cabin: "business" }),
      quote("GVA", "BKK", "2027-03-10", 20000, { ...RT, stops: 2 }),
      quote("GVA", "BKK", "2027-03-10", 30000, { ...RT, durationMin: 1500 }),
      quote("GVA", "BKK", "2027-03-10", 90000, RT),
    ];
    expect(totals(search(snapshot(q), constraints({ maxStopsPerDirection: 1, maxTravelHoursPerDirection: 20 })))).toEqual([90000]);
    expect(totals(search(snapshot(q), constraints({ cabin: "business" })))).toEqual([10000]);
  });

  it("respecte le budget, total ou par personne", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 90000, RT), quote("MXP", "BKK", "2027-03-10", 63000, RT)];
    const two = { adults: 2 };
    expect(totals(search(snapshot(q), constraints({ budget: { maxTotalCents: 80000, perPerson: false } })))).toEqual([72000]);
    expect(totals(search(snapshot(q), constraints({ travelers: two, budget: { maxTotalCents: 80000, perPerson: false } })))).toEqual([]);
    expect(totals(search(snapshot(q), constraints({ travelers: two, budget: { maxTotalCents: 80000, perPerson: true } })))).toEqual([144000]);
  });

  it("weekdaysOnly filtre le jour de départ, returnLatest borne le retour", () => {
    const dates = { departFrom: "2027-03-08", departTo: "2027-03-14", stayMinDays: 7, stayMaxDays: 7 };
    const q = [
      quote("GVA", "BKK", "2027-03-10", 50000, { returnDate: "2027-03-17" }), // mercredi
      quote("GVA", "BKK", "2027-03-13", 60000, { returnDate: "2027-03-20" }), // samedi
      quote("GVA", "BKK", "2027-03-12", 20000), // vendredi
      quote("BKK", "GVA", "2027-03-19", 20000),
    ];
    expect(totals(search(snapshot(q), constraints({ dates })))).toEqual([40000, 50000, 60000]);
    expect(totals(search(snapshot(q), constraints({ dates: { ...dates, weekdaysOnly: [6, 0] } })))).toEqual([60000]);
    expect(totals(search(snapshot(q), constraints({ dates: { ...dates, returnLatest: "2027-03-18" } })))).toEqual([50000]);
  });

  it("un seul des deux bornes de séjour suffit pour un aller-retour", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 50000, { returnDate: "2027-03-15" })];
    expect(totals(search(snapshot(q), constraints({ dates: { stayMinDays: 5, stayMaxDays: undefined } })))).toEqual([50000]);
    expect(totals(search(snapshot(q), constraints({ dates: { stayMinDays: undefined, stayMaxDays: 5 } })))).toEqual([50000]);
  });
});
