import tzlookup from "@photostructure/tz-lookup";
import { CITY_NAME_OVERRIDE, CITY_OF_AIRPORT, REGION_OF_COUNTRY } from "./geo";

export interface AirportSeed {
  iata: string;
  name: string;
  city: string;
  city_code: string;
  country: string;
  region: string | null;
  lat: number;
  lon: number;
  timezone: string;
  size: number;
  is_active: boolean;
}

/** Lecteur CSV minimal (RFC 4180 : guillemets, virgules et retours à la ligne dans les champs). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * SPEC.md §20.1 : OurAirports filtré sur large_airport et medium_airport avec code IATA et service régulier.
 * - timezone : OurAirports n'en fournit pas ; elle est dérivée des coordonnées (tz-lookup).
 * - city_code : métropoles connues (geo.ts), sinon le code de l'aéroport. À affiner en phase 1
 *   avec cities.json de Travelpayouts.
 */
export function buildAirports(csv: string): AirportSeed[] {
  const [header, ...rows] = parseCsv(csv);
  if (!header) throw new Error("airports.csv vide");
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i === -1) throw new Error(`Colonne ${name} absente de airports.csv : le format OurAirports a changé`);
    return i;
  };
  const [type, name, lat, lon, country, city, scheduled, iata] = [
    "type", "name", "latitude_deg", "longitude_deg", "iso_country", "municipality", "scheduled_service", "iata_code",
  ].map(col) as [number, number, number, number, number, number, number, number];

  const byIata = new Map<string, AirportSeed>();
  for (const r of rows) {
    const t = r[type];
    const code = r[iata]?.trim().toUpperCase() ?? "";
    if ((t !== "large_airport" && t !== "medium_airport") || r[scheduled] !== "yes") continue;
    if (!/^[A-Z0-9]{3}$/.test(code)) continue;
    const la = Number(r[lat]);
    const lo = Number(r[lon]);
    const cc = r[country]?.trim().toUpperCase() ?? "";
    if (!Number.isFinite(la) || !Number.isFinite(lo) || !/^[A-Z]{2}$/.test(cc)) continue;
    const size = t === "large_airport" ? 3 : 2;
    const existing = byIata.get(code);
    if (existing && existing.size >= size) continue; // doublon de code : on garde le plus gros
    byIata.set(code, {
      iata: code,
      name: r[name]!.trim(),
      city: CITY_NAME_OVERRIDE[code] ?? (r[city]?.trim() || r[name]!.trim()),
      city_code: CITY_OF_AIRPORT[code] ?? code,
      country: cc,
      region: REGION_OF_COUNTRY[cc] ?? null,
      lat: la,
      lon: lo,
      timezone: tzlookup(la, lo),
      size,
      is_active: true,
    });
  }
  return [...byIata.values()].sort((a, b) => a.iata.localeCompare(b.iata));
}
