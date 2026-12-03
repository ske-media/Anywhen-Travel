import { itinerarySchema } from "@anywhen/contracts";
import { describe, expect, it } from "vitest";
import { search, UnsupportedModeError } from "./search";
import { constraints, quote, snapshot } from "./testing/fixtures";
import { dayOf, flightTimes, formatChf, formatDurationFr, isoOfDay, median, stableHash, tzOffsetMin, weekdayOfDay } from "./util";

const RT = { returnDate: "2027-03-24" };

describe("search — mode et résolution", () => {
  it("lève une erreur typée pour explore et stopover", () => {
    for (const mode of ["explore", "stopover"] as const) {
      expect(() => search(snapshot([]), constraints({ mode }))).toThrow(UnsupportedModeError);
    }
    try {
      search(snapshot([]), constraints({ mode: "explore" }));
    } catch (err) {
      expect(err).toMatchObject({ code: "UNSUPPORTED_MODE", mode: "explore", name: "UnsupportedModeError" });
    }
  });

  it("renvoie une sortie vide sans quote pertinente, sans origine ou sans destination", () => {
    const q = [quote("GVA", "LIS", "2027-03-10", 10000, RT)];
    const empty = { itineraries: [], reference: null };
    expect(search(snapshot(q), constraints())).toMatchObject({ ...empty, stats: { quotesConsidered: 0, candidates: 0, expansions: 0 } });
    expect(search(snapshot(q), constraints({ origins: { cluster: "inconnu" } }))).toMatchObject(empty);
    expect(search(snapshot(q), { ...constraints(), destinations: undefined })).toMatchObject(empty);
    // Quotes présentes mais aucun couple valide (pas de retour).
    const half = search(snapshot([quote("GVA", "BKK", "2027-03-10", 10000)]), constraints());
    expect(half).toMatchObject(empty);
    expect(half.stats.quotesConsidered).toBe(1);
  });

  it("origines : aéroports explicites sans cluster, tous « principaux »", () => {
    const q = [quote("ZRH", "BKK", "2027-03-10", 50000, RT), quote("GVA", "BKK", "2027-03-10", 60000, RT), quote("MXP", "BKK", "2027-03-10", 10000, RT)];
    const out = search(snapshot(q), constraints({ origins: { cluster: undefined, airports: ["ZRH", "GVA"], includeNearby: false } }));
    expect(out.itineraries.map((i) => i.cost.totalCents)).toEqual([50000, 60000]);
    expect(out.itineraries.every((i) => i.levers.length === 0)).toBe(true);
    // La référence part du premier aéroport cité.
    expect(out.itineraries[1]!.reference).toMatchObject({ origin: "ZRH", totalCents: 50000 });
  });

  it("destinations : ville (tous ses aéroports), aéroport seul, aéroport + proches, pays, région", () => {
    const q = [
      quote("GVA", "BKK", "2027-03-10", 90000, RT),
      quote("GVA", "DMK", "2027-03-10", 70000, RT),
      quote("GVA", "HKT", "2027-03-10", 80000, RT),
      quote("GVA", "LIS", "2027-03-10", 20000, RT),
    ];
    const dests = (d: object) => search(snapshot(q), constraints({ destinations: { cities: undefined, ...d } })).itineraries.map((i) => i.legs[0]!.kind === "flight" && i.legs[0]!.to).sort();
    expect(dests({ cities: ["BKK"] })).toEqual(["BKK", "DMK"]);
    expect(dests({ airports: ["BKK"] })).toEqual(["BKK"]);
    expect(dests({ airports: ["BKK"], includeNearby: true })).toEqual(["BKK", "DMK"]);
    expect(dests({ countries: ["TH"] })).toEqual(["BKK", "DMK", "HKT"]);
    expect(dests({ regions: ["europe-south"] })).toEqual(["LIS"]);
    expect(dests({ airports: ["XXX"] })).toEqual([]);
  });

  it("aller à un aéroport de la ville, retour depuis un autre", () => {
    const q = [quote("GVA", "DMK", "2027-03-10", 30000), quote("BKK", "GVA", "2027-03-24", 30000), quote("HKT", "GVA", "2027-03-24", 100)];
    const out = search(snapshot(q), constraints({ destinations: { cities: undefined, countries: ["TH"] } }));
    expect(out.itineraries).toHaveLength(1);
    expect(out.itineraries[0]!.legs.map((l) => l.kind === "flight" && `${l.from}-${l.to}`)).toEqual(["GVA-DMK", "BKK-GVA"]);
  });

  it("est déterministe : mêmes entrées, même sortie, identifiants stables et sensibles au contenu", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 90000, RT), quote("MXP", "BKK", "2027-03-10", 63000, RT)];
    const a = search(snapshot(q), constraints());
    const b = search(snapshot([...q].reverse()), constraints());
    expect(b).toEqual(a);
    expect(a.itineraries[0]!.id).toMatch(/^[0-9a-f]{16}$/);
    const c = search(snapshot([{ ...q[0]!, priceCents: 90001 }, q[1]!]), constraints());
    expect(c.itineraries[1]!.id).not.toBe(a.itineraries[1]!.id);
    expect(c.itineraries[0]!.id).toBe(a.itineraries[0]!.id);
    for (const it0 of a.itineraries) expect(() => itinerarySchema.parse(it0)).not.toThrow();
    expect(a.itineraries[0]!.visas).toEqual([]);
  });

  it("durée et compagnie inconnues : estimation et code neutre", () => {
    const q = [quote("GVA", "BKK", "2027-03-10", 90000, { ...RT, durationMin: null, carriers: [], stops: 1, market: null })];
    const it0 = search(snapshot(q), constraints()).itineraries[0]!;
    expect(() => itinerarySchema.parse(it0)).not.toThrow();
    expect(it0.legs[0]).toMatchObject({ carrier: "ZZ", depart: "2027-03-10T00:00:00", arrive: "2027-03-10T00:00:00" });
    // ~9 250 km à 800 km/h + 30 min + 90 min d'escale ≈ 13 h 30.
    expect(it0.durationMin.outbound).toBeGreaterThan(780);
    expect(it0.durationMin.outbound).toBeLessThan(840);
    expect(it0.tickets[0]!.market).toBeUndefined();
    const unknown = search(snapshot([quote("GVA", "XXX", "2027-03-10", 1000, { ...RT, durationMin: null })]), constraints({ destinations: { cities: undefined, airports: ["XXX"] } }));
    expect(unknown.itineraries[0]!.durationMin.outbound).toBe(0);
  });
});

describe("utilitaires", () => {
  it("jours entiers et jours de semaine", () => {
    expect(dayOf("1970-01-01")).toBe(0);
    expect(isoOfDay(dayOf("2027-03-10"))).toBe("2027-03-10");
    expect(dayOf("2028-03-01") - dayOf("2028-02-28")).toBe(2);
    expect(weekdayOfDay(dayOf("2027-03-10"))).toBe(3);
    expect(weekdayOfDay(dayOf("2027-03-14"))).toBe(0);
    expect(weekdayOfDay(-1)).toBe(3);
  });
  it("hash stable de 16 caractères hexadécimaux", () => {
    expect(stableHash("anywhen")).toBe(stableHash("anywhen"));
    expect(stableHash("anywhen")).toMatch(/^[0-9a-f]{16}$/);
    expect(stableHash("anywhen")).not.toBe(stableHash("anywhem"));
    expect(stableHash("")).toHaveLength(16);
  });
  it("formats français", () => {
    expect(formatDurationFr(240)).toBe("4 h");
    expect(formatDurationFr(165)).toBe("2 h 45");
    expect(formatDurationFr(45)).toBe("45 min");
    expect(formatChf(18000)).toBe("180");
    expect(formatChf(-123456)).toBe("1 235");
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(3);
  });
  it("horaires de vol", () => {
    const day = dayOf("2027-03-10");
    expect(flightTimes({ day })).toEqual({ depart: "2027-03-10T00:00:00", arrive: "2027-03-10T00:00:00" });
    expect(flightTimes({ day, departTime: "22:30", arriveTime: "15:10", arriveDayOffset: 1 })).toEqual({ depart: "2027-03-10T22:30:00", arrive: "2027-03-11T15:10:00" });
    // Genève 13:00 (UTC+1) + 11 h → Bangkok (UTC+7) 06:00 le lendemain.
    expect(flightTimes({ day, departTime: "13:00", durationMin: 660, fromTz: "Europe/Zurich", toTz: "Asia/Bangkok" }).arrive).toBe("2027-03-11T06:00:00");
    expect(flightTimes({ day, departTime: "13:00", durationMin: 660 }).arrive).toBe("2027-03-10T13:00:00");
    expect(flightTimes({ day, departTime: "n/a" }).depart).toBe("2027-03-10T00:00:00");
    expect(tzOffsetMin("Asia/Bangkok", Date.UTC(2027, 2, 10))).toBe(420);
    expect(tzOffsetMin("Europe/Zurich", Date.UTC(2027, 6, 10))).toBe(120);
    expect(tzOffsetMin("Pas/UnFuseau", 0)).toBe(0);
  });
});
