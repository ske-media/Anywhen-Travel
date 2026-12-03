import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { absolutizeAviasalesLink, buildAviasalesSearchUrl } from "./links";

describe("buildAviasalesSearchUrl", () => {
  const base = { origin: "GVA", destination: "BKK", departDate: "2027-03-14", adults: 1, cabin: "economy" as const };

  it("aller-retour avec marqueur", () => {
    expect(buildAviasalesSearchUrl({ ...base, returnDate: "2027-03-28", marker: "12345" })).toBe("https://www.aviasales.com/search/GVA1403BKK28031?marker=12345");
  });
  it("aller simple sans marqueur", () => {
    expect(buildAviasalesSearchUrl(base)).toBe("https://www.aviasales.com/search/GVA1403BKK1");
  });
  it("cabine et nombre d'adultes", () => {
    expect(buildAviasalesSearchUrl({ ...base, origin: "gva", cabin: "business", adults: 2 })).toBe("https://www.aviasales.com/search/GVA1403BKKc2");
    expect(buildAviasalesSearchUrl({ ...base, cabin: "first" })).toContain("BKKf1");
    expect(buildAviasalesSearchUrl({ ...base, cabin: "premium" })).toContain("BKKw1");
  });
  it("encode le marqueur, ignore un marqueur vide", () => {
    expect(buildAviasalesSearchUrl({ ...base, marker: "a b&c" })).toBe("https://www.aviasales.com/search/GVA1403BKK1?marker=a+b%26c");
    expect(buildAviasalesSearchUrl({ ...base, marker: "  " })).not.toContain("marker");
  });
  it("refuse les entrées invalides", () => {
    expect(() => buildAviasalesSearchUrl({ ...base, origin: "GENEVE" })).toThrow(RangeError);
    expect(() => buildAviasalesSearchUrl({ ...base, departDate: "14/03/2027" })).toThrow(RangeError);
    expect(() => buildAviasalesSearchUrl({ ...base, adults: 0 })).toThrow(RangeError);
    expect(() => buildAviasalesSearchUrl({ ...base, returnDate: "2027-03-01" })).toThrow(RangeError);
  });
  it("le module n'importe rien (ni pg ni node:fs) : utilisable côté web", () => {
    expect(readFileSync(new URL("./links.ts", import.meta.url), "utf8")).not.toMatch(/^\s*import\s/m);
  });
});

describe("absolutizeAviasalesLink", () => {
  it("complète le lien relatif de l'API et ajoute le marqueur", () => {
    expect(absolutizeAviasalesLink("/search/MAD2807BCN26081?t=abc", "777")).toBe("https://www.aviasales.com/search/MAD2807BCN26081?t=abc&marker=777");
  });
  it("refuse un lien vers un autre site", () => {
    expect(() => absolutizeAviasalesLink("https://exemple.test/search/x")).toThrow(RangeError);
  });
});
