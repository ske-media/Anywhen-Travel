import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AirportRow {
  iata: string;
  name: string;
  city: string;
  city_code: string | null;
  country: string;
  region: string | null;
  lat: number;
  lon: number;
  timezone: string;
}
export const AIRPORT_COLUMNS = "iata,name,city,city_code,country,region,lat,lon,timezone";

export type PlaceType = "city" | "airport" | "country";
export interface PlaceSuggestion {
  type: PlaceType;
  /** Code ville IATA, code aéroport IATA ou code pays ISO. */
  code: string;
  label: string;
  sublabel: string;
}

export interface DestinationInput {
  cities?: string[];
  airports?: string[];
  countries?: string[];
}

/** Minuscules sans accents, pour comparer « Geneve » et « Genève ». */
export function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function cleanAirport(r: Record<string, unknown>): AirportRow {
  return {
    iata: String(r.iata).trim(),
    name: String(r.name),
    city: String(r.city),
    city_code: r.city_code ? String(r.city_code).trim() : null,
    country: String(r.country).trim(),
    region: r.region ? String(r.region) : null,
    lat: Number(r.lat),
    lon: Number(r.lon),
    timezone: String(r.timezone),
  };
}

// Destinations curatées (ville → pays). Référentiel quasi statique : cache mémoire d'une heure.
let metaCache: { at: number; byCity: Map<string, string> } | null = null;
export async function destinationCountries(supabase: SupabaseClient): Promise<Map<string, string>> {
  if (metaCache && Date.now() - metaCache.at < 3_600_000) return metaCache.byCity;
  const { data, error } = await supabase.from("destinations_meta").select("city_code,country").limit(1000);
  if (error) throw new Error(`destinations_meta: ${error.message}`);
  const byCity = new Map((data ?? []).map((d) => [String(d.city_code).trim(), String(d.country).trim()]));
  metaCache = { at: Date.now(), byCity };
  return byCity;
}

/** Autocomplétion (§11 `/api/airports`) : villes curatées, aéroports, pays. */
export async function suggestPlaces(
  supabase: SupabaseClient,
  query: string,
  locale: string,
  cityNames: Record<string, string>,
): Promise<PlaceSuggestion[]> {
  const q = fold(query).replace(/[^a-z0-9 '-]/g, "");
  if (q.length < 2) return [];
  const countries = new Intl.DisplayNames([locale], { type: "region" });
  const countryName = (code: string) => {
    try {
      return countries.of(code) ?? code;
    } catch {
      return code;
    }
  };
  const byCity = await destinationCountries(supabase);

  const starts: PlaceSuggestion[] = [];
  const contains: PlaceSuggestion[] = [];
  for (const [code, country] of byCity) {
    const name = cityNames[code];
    if (!name) continue;
    const f = fold(name);
    const item: PlaceSuggestion = { type: "city", code, label: name, sublabel: countryName(country) };
    if (f.startsWith(q) || code.toLowerCase() === q) starts.push(item);
    else if (f.includes(q)) contains.push(item);
  }
  const cities = [...starts, ...contains].slice(0, 5);

  const countryHits: PlaceSuggestion[] = [];
  for (const code of new Set(byCity.values())) {
    const name = countryName(code);
    if (fold(name).startsWith(q)) countryHits.push({ type: "country", code, label: name, sublabel: "" });
  }

  // `q` ne contient plus que des lettres, chiffres, espaces, apostrophes et tirets : sûr dans un filtre PostgREST.
  const like = q.replace(/'/g, "");
  const filters = [`name.ilike.*${like}*`, `city.ilike.${like}*`];
  if (/^[a-z]{3}$/.test(q)) filters.unshift(`iata.eq.${q.toUpperCase()}`);
  const { data } = await supabase
    .from("airports")
    .select("iata,name,city,city_code,country,size")
    .or(filters.join(","))
    .eq("is_active", true)
    .order("size", { ascending: false })
    .limit(12);
  const cityCodes = new Set(cities.map((c) => c.code));
  const airports: PlaceSuggestion[] = [];
  for (const a of data ?? []) {
    const iata = String(a.iata).trim();
    const cityCode = a.city_code ? String(a.city_code).trim() : null;
    // La ville couvre déjà son unique aéroport homonyme.
    if (cityCode && cityCodes.has(cityCode) && cityCode === iata) continue;
    const city = (cityCode && cityNames[cityCode]) || String(a.city);
    airports.push({ type: "airport", code: iata, label: `${city} (${iata})`, sublabel: String(a.name) });
  }
  airports.sort((a, b) => Number(b.code.toLowerCase() === q) - Number(a.code.toLowerCase() === q));

  return [...cities, ...countryHits.slice(0, 2), ...airports].slice(0, 8);
}

const MAX_DEST_AIRPORTS = 40;

/** Aéroports couverts par la destination choisie. */
export async function resolveDestination(supabase: SupabaseClient, dest: DestinationInput): Promise<AirportRow[]> {
  const cities = new Set(dest.cities ?? []);
  if (dest.countries?.length) {
    const byCity = await destinationCountries(supabase);
    for (const [city, country] of byCity) if (dest.countries.includes(country)) cities.add(city);
  }
  const out = new Map<string, AirportRow>();
  if (cities.size > 0) {
    const { data, error } = await supabase
      .from("airports")
      .select(AIRPORT_COLUMNS)
      .in("city_code", [...cities])
      .eq("is_active", true)
      .order("size", { ascending: false })
      .limit(MAX_DEST_AIRPORTS);
    if (error) throw new Error(`airports: ${error.message}`);
    for (const r of data ?? []) out.set(String(r.iata).trim(), cleanAirport(r));
  }
  if (dest.airports?.length) {
    const { data, error } = await supabase.from("airports").select(AIRPORT_COLUMNS).in("iata", dest.airports);
    if (error) throw new Error(`airports: ${error.message}`);
    for (const r of data ?? []) out.set(String(r.iata).trim(), cleanAirport(r));
  }
  return [...out.values()].slice(0, MAX_DEST_AIRPORTS);
}
