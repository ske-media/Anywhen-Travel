import { describe, expect, it } from "vitest";
import { labelSearch, pathOf, type EdgeOut } from "./labelSearch";

type G = Record<string, EdgeOut<string>[]>;
const e = (to: string, cost: number, duration = 0, discomfort = 0): EdgeOut<string> => ({ to, cost, duration, discomfort, payload: `→${to}` });

/** S → A_i (coût 10·i) → T (coût 100). */
function fan(n: number): G {
  const g: G = { S: [] };
  for (let i = 0; i < n; i++) {
    g.S!.push(e(`A${i}`, i * 10));
    g[`A${i}`] = [e("T", 100)];
  }
  return g;
}
const exactLb = (node: string) => (node === "T" ? 0 : node === "S" ? 100 : 100);
const base = (g: G) => ({ source: "S", sink: "T", outgoing: (l: { node: string }) => g[l.node] ?? [], maxExpansions: 10_000 });

describe("recherche par étiquettes (§9.9)", () => {
  it("renvoie les K meilleurs par coût croissant, avec le chemin", () => {
    const out = labelSearch({ ...base(fan(50)), lowerBound: exactLb, k: 3 });
    expect(out.results.map((r) => r.cost)).toEqual([100, 110, 120]);
    expect(pathOf(out.results[1]!)).toEqual(["→A1", "→T"]);
    expect(out.truncated).toBe(false);
  });

  it("élagage par borne inférieure : mêmes résultats, beaucoup moins d'expansions", () => {
    const g = fan(50);
    const pruned = labelSearch({ ...base(g), lowerBound: exactLb, k: 3 });
    const blind = labelSearch({ ...base(g), lowerBound: () => 0, k: 3 });
    expect(pruned.results.map((r) => r.cost)).toEqual(blind.results.map((r) => r.cost));
    // S + A0..A2 seulement : tout le reste dépasse le pire résultat gardé.
    expect(pruned.expansions).toBe(4);
    expect(pruned.pruned).toBeGreaterThanOrEqual(47);
    expect(blind.expansions).toBeGreaterThan(pruned.expansions);
  });

  it("abandonne les nœuds sans issue (borne infinie)", () => {
    const g: G = { S: [e("A", 1), e("DEAD", 0)], A: [e("T", 1)], DEAD: [] };
    const out = labelSearch({ ...base(g), lowerBound: (n) => (n === "DEAD" ? Infinity : 0), k: 5 });
    expect(out.results.map((r) => r.cost)).toEqual([2]);
    expect(out.pruned).toBe(1);
  });

  it("ensembles de Pareto par nœud : un label dominé n'est pas prolongé, un compromis l'est", () => {
    const g: G = {
      S: [e("A", 10, 100), e("B", 5, 10)],
      // Deux arrivées à M : (60, 110) via A, (30, 20) via B → la première est dominée.
      A: [e("M", 50, 10)],
      B: [e("M", 25, 10), e("N", 1, 500)],
      // À N : (6, 510) puis (40, 30) → compromis, les deux vivent.
      M: [e("T", 1), e("N", 10, 10)],
      N: [e("T", 1)],
    };
    const out = labelSearch({ ...base(g), lowerBound: () => 0, k: 10 });
    expect(out.results.map((r) => [r.cost, r.duration])).toEqual([
      [7, 510],
      [31, 20],
      [41, 30],
    ]);
  });

  it("respecte le budget et le plafond d'expansions", () => {
    const g = fan(50);
    expect(labelSearch({ ...base(g), lowerBound: exactLb, k: 10, maxCost: 115 }).results.map((r) => r.cost)).toEqual([100, 110]);
    const cut = labelSearch({ ...base(g), lowerBound: () => 0, k: 100, maxExpansions: 5 });
    expect(cut.truncated).toBe(true);
    expect(cut.expansions).toBe(5);
  });

  it("α pondère la durée dans l'ordre d'exploration sans changer le classement par coût", () => {
    const g: G = { S: [e("A", 10, 1000), e("B", 12, 10)], A: [e("T", 0)], B: [e("T", 0)] };
    const out = labelSearch({ ...base(g), lowerBound: () => 0, k: 2, alpha: 1 });
    expect(out.results.map((r) => r.cost)).toEqual([10, 12]);
  });
});
