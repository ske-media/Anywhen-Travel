import { describe, expect, it } from "vitest";
import { formatDuration, safeNextPath } from "./format";

describe("formatDuration", () => {
  it("formate heures et minutes", () => {
    expect(formatDuration(165)).toBe("2 h 45");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(245)).toBe("4 h 05");
  });
});

describe("safeNextPath", () => {
  it("accepte un chemin interne", () => {
    expect(safeNextPath("/app/profil")).toBe("/app/profil");
  });
  it("refuse les URL externes et les chemins ambigus", () => {
    expect(safeNextPath("https://evil.example")).toBe("/app");
    expect(safeNextPath("//evil.example")).toBe("/app");
    expect(safeNextPath("/\\evil.example")).toBe("/app");
    expect(safeNextPath(null)).toBe("/app");
  });
});
