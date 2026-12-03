import { describe, expect, it } from "vitest";
import type { Itinerary, Ticket } from "@anywhen/contracts";
import { bookingUrl, ticketTrip } from "./booking";
import { dealLevel, sortResults, stopsOf, summarize } from "./view";

const ticket = (id: string, legIndexes: number[], priceCents: number): Ticket => ({
  id,
  legIndexes,
  priceCents,
  origPrice: priceCents / 100,
  origCurrency: "CHF",
  carriers: ["LX"],
  source: "manual",
  observedAt: "2027-01-01T00:00:00Z",
  verified: false,
});

function itinerary(over: Partial<Itinerary> = {}): Itinerary {
  const ground = { kind: "ground", from: "GVA", to: "MXP", mode: "train", durationMin: 240, priceCents: 5300 } as const;
  const out = { kind: "flight", from: "MXP", to: "BKK", depart: "2027-03-14T13:50:00", arrive: "2027-03-15T10:10:00", carrier: "QR", cabin: "economy", stops: 1 } as const;
  const back = { kind: "flight", from: "BKK", to: "GVA", depart: "2027-03-22T11:15:00", arrive: "2027-03-22T20:30:00", carrier: "LX", cabin: "economy", stops: 0 } as const;
  return {
    id: "it1",
    legs: [ground, out, back],
    tickets: [ticket("t1", [1], 22800), ticket("t2", [2], 23900)],
    directions: { outbound: [ground, out], inbound: [back] },
    cost: { ticketsCents: 46700, bagsCents: 0, groundCents: 5300, forcedNightsCents: 0, riskPenaltyCents: 0, stopoverBonusCents: 0, stopoverStayCents: 0, totalCents: 52000, currency: "CHF" },
    durationMin: { outbound: 1100, inbound: 915 },
    dealScore: 90,
    dealConfidence: 0.8,
    levers: [],
    risk: { selfTransfer: false, minConnectionMin: 0, overnightAirport: false, score: 0 },
    freshness: { oldestObservedAt: "2027-01-01T00:00:00Z", verified: false, confidence: 0.7 },
    visas: [],
    explanation: [],
    ...over,
  };
}

describe("affichage d'un itinéraire", () => {
  it("résume origine, destination, escales et aéroport de départ réel", () => {
    const s = summarize(itinerary());
    expect(s).toMatchObject({ origin: "MXP", destination: "BKK", home: "GVA", stopsOut: 1, stopsIn: 0, carriers: ["QR", "LX"] });
    expect(s?.returnAt).toBe("2027-03-22T11:15:00");
  });

  it("compte les correspondances entre vols en plus des escales internes", () => {
    const it0 = itinerary();
    const f = it0.legs[1]!;
    expect(stopsOf([f, f])).toBe(3);
  });

  it("classe le Deal Score par seuils", () => {
    const labels = { exceptional: 90, veryGood: 75, good: 60 };
    expect(dealLevel(null, labels)).toBe("unknown");
    expect(dealLevel(90, labels)).toBe("exceptional");
    expect(dealLevel(75, labels)).toBe("veryGood");
    expect(dealLevel(59, labels)).toBe("fair");
  });

  it("trie par prix, durée ou Deal Score sans modifier l'entrée", () => {
    const a = { rank: 0, totalCents: 600, dealScore: 50, itinerary: itinerary({ durationMin: { outbound: 100 } }) };
    const b = { rank: 1, totalCents: 500, dealScore: null, itinerary: itinerary({ durationMin: { outbound: 300 } }) };
    const list = [a, b];
    expect(sortResults(list, "price")[0]).toBe(b);
    expect(sortResults(list, "duration")[0]).toBe(a);
    expect(sortResults(list, "deal")[0]).toBe(a);
    expect(sortResults(list, "recommended")[0]).toBe(a);
    expect(list[0]).toBe(a);
  });
});

describe("lien de réservation", () => {
  it("un billet aller simple donne un lien Aviasales aller simple avec le marqueur", () => {
    const it0 = itinerary();
    expect(ticketTrip(it0, it0.tickets[0]!)).toMatchObject({ origin: "MXP", destination: "BKK", departDate: "2027-03-14", roundTrip: false });
    expect(bookingUrl(it0, it0.tickets[0]!, 2, "777")).toBe("https://www.aviasales.com/search/MXP1403BKK2?marker=777");
  });

  it("un billet couvrant les deux sens donne un aller-retour", () => {
    const it0 = itinerary();
    const rt = ticket("rt", [1, 2], 50000);
    expect(ticketTrip(it0, rt)).toMatchObject({ origin: "MXP", destination: "BKK", returnDate: "2027-03-22", roundTrip: true });
    expect(bookingUrl(it0, rt, 1)).toBe("https://www.aviasales.com/search/MXP1403BKK22031");
  });

  it("préfère le lien profond https du fournisseur et refuse un lien non https", () => {
    const it0 = itinerary();
    expect(bookingUrl(it0, { ...it0.tickets[0]!, deepLink: "https://partner.example/x" }, 1)).toBe("https://partner.example/x");
    expect(bookingUrl(it0, { ...it0.tickets[0]!, deepLink: "http://partner.example/x" }, 1)).toContain("aviasales.com");
  });
});
