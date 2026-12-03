import { describe, expect, it } from "vitest";
import { axisLabelIndexes, priceChartScale } from "./priceChartScale";

describe("priceChartScale", () => {
  it("place le maximum en haut et garde une hauteur visible au minimum", () => {
    const s = priceChartScale([400, 500, 800]);
    expect(s.ratio(800)).toBe(1);
    expect(s.ratio(400)).toBeCloseTo(0.18, 5);
    expect(s.ratio(500)).toBeGreaterThan(s.ratio(400));
  });

  it("étend l'échelle à la bande p25–p75", () => {
    const s = priceChartScale([500, 520], { low: 300, high: 900 });
    expect(s.max).toBe(900);
    expect(s.ratio(900)).toBe(1);
    expect(s.ratio(300)).toBeCloseTo(0.18, 5);
  });

  it("reste fini avec une série plate, vide ou invalide", () => {
    expect(priceChartScale([250, 250]).ratio(250)).toBeGreaterThan(0);
    expect(priceChartScale([]).ratio(10)).toBe(0);
    expect(priceChartScale([Number.NaN, 100]).ratio(100)).toBeGreaterThan(0);
    expect(priceChartScale([100, 200]).ratio(5000)).toBe(1);
    expect(priceChartScale([100, 200]).min).toBeGreaterThanOrEqual(0);
  });
});

describe("axisLabelIndexes", () => {
  it("garde tout quand ça tient", () => {
    expect(axisLabelIndexes(4, 6)).toEqual([0, 1, 2, 3]);
  });
  it("répartit en gardant les extrémités", () => {
    expect(axisLabelIndexes(31, 5)).toEqual([0, 8, 15, 23, 30]);
    expect(axisLabelIndexes(0, 5)).toEqual([]);
  });
});
