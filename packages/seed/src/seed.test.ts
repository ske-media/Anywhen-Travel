import { describe, expect, it } from "vitest";
import { buildAirports, parseCsv } from "./airports";
import { CLUSTER_AIRPORTS, GROUND_LINKS } from "./cluster";
import { DESTINATIONS } from "./destinations";
import { buildPlan, toSqlScript, upsertSql, validateSeed } from "./plan";

const HEADER =
  '"id","ident","type","name","latitude_deg","longitude_deg","elevation_ft","continent","iso_country","iso_region","municipality","scheduled_service","icao_code","iata_code"';
const CSV = [
  HEADER,
  '1,"LSGG","large_airport","Geneva International Airport",46.238098,6.10895,1411,"EU","CH","CH-GE","Geneva","yes","LSGG","GVA"',
  '2,"LIMC","large_airport","Milan Malpensa, ""MXP""",45.6306,8.72811,768,"EU","IT","IT-25","Ferno (VA)","yes","LIMC","MXP"',
  '3,"AR-0166","small_airport","General Alvear",-34.97,-67.72,1528,"SA","AR","AR-M","General Alvear","no",,"GVA"',
  '4,"XXXX","medium_airport","Sans service",1,1,0,"EU","FR","FR-X","Nulle part","no","XXXX","XXX"',
  '5,"YYYY","medium_airport","Sans code",1,1,0,"EU","FR","FR-X","Nulle part","yes","YYYY",',
].join("\n");

describe("parseCsv", () => {
  it("gère guillemets, virgules et guillemets doublés", () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\n1,2,3\n')).toEqual([
      ["a", "b,c", 'd "e"'],
      ["1", "2", "3"],
    ]);
  });
});

describe("buildAirports", () => {
  const airports = buildAirports(CSV);
  it("ne garde que les aéroports moyens et grands, avec IATA et service régulier", () => {
    expect(airports.map((a) => a.iata)).toEqual(["GVA", "MXP"]);
  });
  it("dérive fuseau, région, code ville et taille", () => {
    expect(airports[0]).toMatchObject({ iata: "GVA", timezone: "Europe/Zurich", region: "europe-west", city_code: "GVA", size: 3 });
    expect(airports[1]).toMatchObject({ iata: "MXP", timezone: "Europe/Rome", region: "europe-south", city_code: "MIL" });
    expect(airports[1]!.name).toBe('Milan Malpensa, "MXP"');
  });
  it("échoue clairement si le format change", () => {
    expect(() => buildAirports('"id","name"\n1,"x"')).toThrow(/format OurAirports/);
  });
});

describe("données de seed", () => {
  it("contient le cluster Genève de la spec et ses trajets sol dans les deux sens, sans prix inventé", () => {
    expect(CLUSTER_AIRPORTS.map((c) => c.iata)).toEqual(["GVA", "LYS", "BSL", "ZRH", "MXP", "TRN", "BRN"]);
    expect(GROUND_LINKS).toHaveLength(16);
    expect(GROUND_LINKS.every((l) => l.price_cents === null && l.source === "seed")).toBe(true);
    expect(GROUND_LINKS.find((l) => l.to_code === "ZRH" && l.mode === "train")?.duration_min).toBe(165);
  });
  it("a environ 150 destinations bien formées", () => {
    expect(DESTINATIONS.length).toBeGreaterThanOrEqual(140);
    expect(DESTINATIONS.every((d) => /^[A-Z]{3}$/.test(d.city_code) && d.tags.length > 0 && d.daily_cost_cents > 0)).toBe(true);
  });
  it("refuse un seed incohérent", () => {
    expect(() => validateSeed(buildAirports(CSV))).toThrow(/cluster absents/);
  });
});

describe("SQL", () => {
  const step = { table: "ground_links", rows: [{ from_code: "GVA", to_code: "L'X", mode: "bus" }], conflict: ["from_code", "to_code", "mode"], update: [] };
  it("fait un upsert idempotent", () => {
    expect(upsertSql(step)).toContain("on conflict (from_code, to_code, mode) do nothing");
    expect(upsertSql({ ...step, update: undefined, rows: [{ from_code: "A", price_cents: 1 }], conflict: ["from_code"] })).toContain(
      "do update set price_cents = excluded.price_cents",
    );
  });
  it("échappe les apostrophes et refuse les identifiants douteux", () => {
    expect(toSqlScript([step])).toContain("L''X");
    expect(() => upsertSql({ ...step, table: "x; drop table y" })).toThrow();
  });
  it("exporte buildPlan", () => expect(typeof buildPlan).toBe("function"));
});
