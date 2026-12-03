import { describe, expect, it } from "vitest";
import { dominates, insertAndPrune, isDominated } from "./pareto";

const c = (cost: number, duration: number, discomfort = 0) => ({ cost, duration, discomfort });

describe("domination de Pareto (§9.9)", () => {
  it("domine si au moins aussi bon partout", () => {
    expect(dominates(c(100, 60), c(120, 60))).toBe(true);
    expect(dominates(c(100, 60), c(100, 60))).toBe(true);
    expect(dominates(c(100, 60), c(90, 80))).toBe(false);
    expect(dominates(c(100, 60, 1), c(120, 80, 0))).toBe(false);
  });
  it("isDominated regarde tout l'ensemble", () => {
    expect(isDominated(c(110, 70), [c(100, 90), c(105, 65)])).toBe(true);
    expect(isDominated(c(95, 95), [c(100, 90), c(105, 65)])).toBe(false);
    expect(isDominated(c(1, 1), [])).toBe(false);
  });
  it("insertAndPrune garde le front de Pareto", () => {
    const bag = [c(100, 90), c(120, 60)];
    expect(insertAndPrune(bag, c(130, 70))).toBe(false);
    expect(bag).toHaveLength(2);
    // Compromis non dominé : ajouté.
    expect(insertAndPrune(bag, c(110, 75))).toBe(true);
    expect(bag).toHaveLength(3);
    // Meilleur partout que deux membres : il les remplace.
    expect(insertAndPrune(bag, c(95, 70))).toBe(true);
    expect(bag).toEqual([c(120, 60), c(95, 70)]);
    // Doublon exact : refusé.
    expect(insertAndPrune(bag, c(95, 70))).toBe(false);
  });
});
