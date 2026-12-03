import { describe, expect, it } from "vitest";
import {
  confidenceAt,
  confidenceLevel,
  dealLabel,
  daysBetween,
  expiresAt,
  groundPrice,
  haversineKm,
  leadBucket,
  tierForSource,
} from "./index";

describe("confiance §7.1", () => {
  it("part de conf0 et décroît en exp(-âge/τ)", () => {
    expect(confidenceAt("warm", 0)).toBeCloseTo(0.7);
    expect(confidenceAt("warm", 12)).toBeCloseTo(0.7 / Math.E);
    expect(confidenceAt("hot", 1)).toBeCloseTo(0.95 / Math.E);
    expect(confidenceAt("warmAward", 0)).toBeCloseTo(0.6);
  });
  it("ne décroît pas pour le froid et ignore un âge négatif", () => {
    expect(confidenceAt("cold", 1000)).toBe(0.3);
    expect(confidenceAt("hot", -5)).toBeCloseTo(0.95);
  });
  it("donne 3 niveaux", () => {
    expect(confidenceLevel(0.8)).toBe("high");
    expect(confidenceLevel(0.79)).toBe("medium");
    expect(confidenceLevel(0.5)).toBe("medium");
    expect(confidenceLevel(0.49)).toBe("low");
  });
  it("calcule l'expiration", () => {
    const t = new Date("2027-01-01T00:00:00Z");
    expect(expiresAt("hot", t)?.toISOString()).toBe("2027-01-01T00:45:00.000Z");
    expect(expiresAt("warm", t)?.toISOString()).toBe("2027-01-03T00:00:00.000Z");
    expect(expiresAt("cold", t)).toBeNull();
  });
  it("associe la source au niveau", () => {
    expect(tierForSource("travelpayouts", false)).toBe("warm");
    expect(tierForSource("travelpayouts", true)).toBe("hot");
    expect(tierForSource("serpapi", false)).toBe("hot");
    expect(tierForSource("seats_aero", false)).toBe("warmAward");
  });
});

describe("Deal Score §9.7", () => {
  it("étiquette aux seuils", () => {
    expect(dealLabel(95)).toBe("exceptional");
    expect(dealLabel(90)).toBe("exceptional");
    expect(dealLabel(89)).toBe("veryGood");
    expect(dealLabel(75)).toBe("veryGood");
    expect(dealLabel(60)).toBe("good");
    expect(dealLabel(59)).toBeNull();
    expect(dealLabel(null)).toBeNull();
  });
  it("range les délais par tranche", () => {
    expect([0, 13, 14, 44, 45, 89, 90, 179, 180, 400].map(leadBucket)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(leadBucket(-3)).toBe(0);
  });
  it("compte les jours", () => {
    expect(daysBetween("2027-02-01", "2027-03-01")).toBe(28);
  });
});

describe("trajets sol §20.3", () => {
  const gva = { lat: 46.238, lon: 6.109 };
  const mxp = { lat: 45.63, lon: 8.723 };
  it("mesure Genève-Malpensa à environ 215 km à vol d'oiseau", () => {
    expect(haversineKm(gva, mxp)).toBeGreaterThan(200);
    expect(haversineKm(gva, mxp)).toBeLessThan(230);
  });
  it("garde le prix connu", () => {
    expect(groundPrice({ mode: "train", priceCents: 4200 }, 300)).toEqual({ priceCents: 4200, estimated: false });
  });
  it("estime au km quand le prix est inconnu", () => {
    expect(groundPrice({ mode: "train", priceCents: null }, 300)).toEqual({ priceCents: 7500, estimated: true });
    expect(groundPrice({ mode: "car", priceCents: null }, 100)).toEqual({ priceCents: 7000, estimated: true });
  });
});
