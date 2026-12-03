import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseEcbRates, toChfRates } from "./jobs/fx-rates";

const xml = readFileSync(new URL("./fixtures/eurofxref-daily.xml", import.meta.url), "utf8");

describe("fx-rates", () => {
  it("lit la date et les taux par euro", () => {
    const r = parseEcbRates(xml);
    expect(r.date).toBe("2026-12-02");
    expect(r.perEur).toEqual({ USD: 1.0856, JPY: 175.17, GBP: 0.83385, CHF: 0.9223, THB: 36.912 });
  });

  it("convertit en CHF par unité de devise", () => {
    const rows = toChfRates(parseEcbRates(xml));
    const get = (c: string) => rows.find((r) => r.currency === c)!.rateToChf;
    expect(get("CHF")).toBe(1);
    expect(get("EUR")).toBeCloseTo(0.9223, 8);
    expect(get("USD")).toBeCloseTo(0.9223 / 1.0856, 8);
    expect(get("GBP")).toBeCloseTo(0.9223 / 0.83385, 8);
    expect(get("JPY")).toBeCloseTo(0.9223 / 175.17, 8);
    expect(rows.map((r) => r.currency)).toEqual(["CHF", "EUR", "GBP", "JPY", "THB", "USD"]);
    expect(rows.every((r) => r.date === "2026-12-02")).toBe(true);
  });

  it("gère un fichier à une seule devise", () => {
    const one = xml.replace(/\s*<Cube currency='(USD|JPY|GBP|THB)'[^>]*>/g, "");
    expect(toChfRates(parseEcbRates(one)).map((r) => r.currency)).toEqual(["CHF", "EUR"]);
  });

  it("refuse un fichier sans taux CHF ou mal formé", () => {
    expect(() => toChfRates({ date: "2026-12-02", perEur: { USD: 1.08 } })).toThrow(/CHF absent/);
    expect(() => parseEcbRates("<html>maintenance</html>")).toThrow(/BCE/);
  });
});
