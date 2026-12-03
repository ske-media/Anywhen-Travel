import { describe, expect, it } from "vitest";
import { apiError, apiErrorBodySchema, profileUpdateSchema, searchConstraintsSchema, sseEventSchema } from "./index";

const base = {
  mode: "known",
  origins: { cluster: "gva", includeNearby: true, maxGroundMin: 300 },
  destinations: { cities: ["BKK"], includeNearby: true },
  dates: { departFrom: "2027-02-01", departTo: "2027-04-30", stayMinDays: 10, stayMaxDays: 16 },
  travelers: { adults: 2 },
  cabin: "economy",
  stopovers: { maxLong: 0, minNights: 1, maxNights: 3, countStayCost: true },
  allowSelfTransfer: false,
  maxStopsPerDirection: 1,
  bags: { cabin: 1, checked: 0 },
  nationalities: ["CH"],
  prefs: { avoidOvernightAirport: true, avoidLowCostWithoutBag: false, likesStopovers: true },
  levers: { L05_selfTransfer: false },
};

describe("searchConstraintsSchema", () => {
  it("accepte une recherche classique", () => {
    expect(searchConstraintsSchema.safeParse(base).success).toBe(true);
  });
  it("refuse une fenêtre inversée", () => {
    const r = searchConstraintsSchema.safeParse({ ...base, dates: { departFrom: "2027-05-01", departTo: "2027-04-30" } });
    expect(r.success).toBe(false);
  });
  it("exige une destination hors mode explore", () => {
    const { destinations: _d, ...rest } = base;
    expect(searchConstraintsSchema.safeParse(rest).success).toBe(false);
    expect(searchConstraintsSchema.safeParse({ ...rest, mode: "explore" }).success).toBe(true);
  });
  it("refuse un levier inconnu", () => {
    expect(searchConstraintsSchema.safeParse({ ...base, levers: { L99_hiddenCity: true } }).success).toBe(false);
  });
});

describe("événements SSE et erreurs", () => {
  it("discrimine sur type", () => {
    expect(sseEventSchema.safeParse({ type: "done", searchId: "s1", reason: "timeout" }).success).toBe(true);
    expect(sseEventSchema.safeParse({ type: "nope", searchId: "s1" }).success).toBe(false);
  });
  it("produit le format d'erreur unique", () => {
    expect(apiErrorBodySchema.safeParse(apiError("not_found", "Introuvable")).success).toBe(true);
  });
});

describe("profileUpdateSchema", () => {
  it("accepte une mise à jour partielle", () => {
    expect(profileUpdateSchema.safeParse({ bags: { cabin: 1, checked: 1 }, nationalities: ["CH", "FR"] }).success).toBe(true);
  });
  it("interdit de changer son plan", () => {
    expect(profileUpdateSchema.safeParse({ plan: "business" }).success).toBe(false);
  });
});
