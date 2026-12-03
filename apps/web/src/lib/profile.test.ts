import { describe, expect, it } from "vitest";
import { bestGroundMin, isAirportIncluded, profileRowSchema, type ClusterAirport } from "./profile";

const mxp: ClusterAirport = { iata: "MXP", name: "Malpensa", city: "Milan", isHome: false, ground: { train: 240, car: 220 } };
const lys: ClusterAirport = { iata: "LYS", name: "Saint-Exupéry", city: "Lyon", isHome: false, ground: { shuttle: 120 } };
const gva: ClusterAirport = { iata: "GVA", name: "Genève", city: "Genève", isHome: true, ground: {} };

describe("aéroports inclus selon les réglages", () => {
  it("prend le mode le plus rapide parmi ceux choisis", () => {
    expect(bestGroundMin(mxp, ["train", "car"])).toBe(220);
    expect(bestGroundMin(mxp, ["train"])).toBe(240);
    expect(bestGroundMin(mxp, ["bus"])).toBeNull();
  });
  it("compte la navette comme un bus", () => {
    expect(bestGroundMin(lys, ["bus"])).toBe(120);
    expect(bestGroundMin(lys, ["train"])).toBeNull();
  });
  it("inclut toujours l'aéroport principal", () => {
    expect(isAirportIncluded(gva, [], 0)).toBe(true);
  });
  it("applique le trajet maximum", () => {
    expect(isAirportIncluded(mxp, ["train"], 240)).toBe(true);
    expect(isAirportIncluded(mxp, ["train"], 180)).toBe(false);
  });
});

describe("profileRowSchema", () => {
  it("retombe sur les valeurs par défaut si la ligne est partielle", () => {
    const p = profileRowSchema.parse({});
    expect(p.bags).toEqual({ cabin: 1, checked: 0 });
    expect(p.plan).toBe("free");
    expect(p.max_ground_min).toBe(300);
  });
});
