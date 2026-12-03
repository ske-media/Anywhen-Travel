import { z } from "zod";

export const GROUND_MODES = ["train", "bus", "car"] as const;
export type GroundMode = (typeof GROUND_MODES)[number];

/** Lecture tolérante de la ligne `profiles` (SPEC §6.3). */
export const profileRowSchema = z.object({
  display_name: z.string().nullable().catch(null),
  currency: z.string().catch("CHF"),
  home_cluster: z.string().nullable().catch("gva"),
  max_ground_min: z.number().int().catch(300),
  ground_modes: z.array(z.enum(GROUND_MODES)).catch(["train", "bus", "car"]),
  bags: z.object({ cabin: z.number().int().min(0), checked: z.number().int().min(0) }).catch({ cabin: 1, checked: 0 }),
  nationalities: z.array(z.string().length(2)).catch([]),
  loyalty: z.array(z.object({ program: z.string(), tier: z.string().optional() })).catch([]),
  prefs: z.record(z.string(), z.unknown()).catch({}),
  plan: z.enum(["free", "pro", "business"]).catch("free"),
});
export type ProfileRow = z.infer<typeof profileRowSchema>;

export const PROFILE_COLUMNS =
  "display_name,currency,home_cluster,max_ground_min,ground_modes,bags,nationalities,loyalty,prefs,plan";

export interface ClusterAirport {
  iata: string;
  name: string;
  city: string;
  isHome: boolean;
  /** Durée du trajet sol depuis l'aéroport principal, par mode (minutes). */
  ground: Partial<Record<GroundMode | "shuttle", number>>;
}

/** Trajet le plus court avec les modes choisis (la navette compte comme un bus). */
export function bestGroundMin(a: ClusterAirport, modes: readonly GroundMode[]): number | null {
  if (a.isHome) return 0;
  const durations: number[] = [];
  for (const m of modes) {
    const d = a.ground[m];
    if (d != null) durations.push(d);
  }
  if (modes.includes("bus") && a.ground.shuttle != null) durations.push(a.ground.shuttle);
  return durations.length ? Math.min(...durations) : null;
}

export function isAirportIncluded(a: ClusterAirport, modes: readonly GroundMode[], maxGroundMin: number): boolean {
  const d = bestGroundMin(a, modes);
  return d != null && d <= maxGroundMin;
}

/** Codes ISO 3166-1 alpha-2 proposés pour la nationalité. */
export const COUNTRY_CODES = (
  "CH FR IT DE AT BE LU NL ES PT GB IE US CA BR AR MX CL CO PE AU NZ JP KR CN IN TH VN ID PH SG MY " +
  "TR GR HR RO BG PL CZ SK HU SI RS BA AL MK XK UA MD LT LV EE FI SE NO DK IS MT CY MA DZ TN EG SN CI CM " +
  "CD NG GH KE ET ZA MG MU LB IL JO AE SA QA KW IR IQ PK BD LK NP GE AM AZ KZ UZ RU BY CU DO HT EC BO UY PY VE"
).split(" ");

export const LOYALTY_PROGRAMS = [
  "Miles & More",
  "Flying Blue",
  "British Airways Club (Avios)",
  "Iberia Plus (Avios)",
  "Turkish Miles&Smiles",
  "Emirates Skywards",
  "Qatar Privilege Club",
  "Etihad Guest",
  "TAP Miles&Go",
  "ITA Volare",
  "SAS EuroBonus",
  "Aegean Miles+Bonus",
  "Finnair Plus",
  "Air Canada Aeroplan",
  "United MileagePlus",
  "Delta SkyMiles",
  "American AAdvantage",
  "Singapore KrisFlyer",
] as const;
