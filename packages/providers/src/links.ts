/**
 * Liens profonds vers les partenaires de réservation (SPEC.md §7.3, §13.3).
 * Module pur : aucun import Node, utilisable tel quel côté web (`@anywhen/providers/links`).
 */

export type LinkCabin = "economy" | "premium" | "business" | "first";

export interface AviasalesSearchLinkInput {
  origin: string;
  destination: string;
  /** AAAA-MM-JJ */
  departDate: string;
  /** AAAA-MM-JJ ; absent = aller simple */
  returnDate?: string;
  adults: number;
  cabin: LinkCabin;
  /** Identifiant d'affiliation Travelpayouts (TRAVELPAYOUTS_MARKER). */
  marker?: string;
}

export const AVIASALES_BASE_URL = "https://www.aviasales.com";

/**
 * Lettre de classe dans le chemin de recherche Aviasales.
 * NON VÉRIFIÉ dans la doc officielle (SPEC.md §21) : seule la forme économie
 * (`/search/MAD2807BCN26081`) apparaît dans un exemple officiel.
 */
const CABIN_LETTER: Record<LinkCabin, string> = { economy: "", premium: "w", business: "c", first: "f" };

const IATA = /^[A-Za-z]{3}$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function ddmm(date: string, field: string): string {
  const m = ISO_DATE.exec(date);
  if (!m) throw new RangeError(`${field} doit être au format AAAA-MM-JJ : ${date}`);
  return `${m[3]}${m[2]}`;
}

/**
 * Lien de recherche Aviasales : `/search/<ORIG><JJMM><DEST>[<JJMM retour>][classe]<adultes>`,
 * avec `?marker=` quand un marqueur d'affiliation est fourni. Fonction pure.
 */
export function buildAviasalesSearchUrl(input: AviasalesSearchLinkInput): string {
  const { origin, destination, departDate, returnDate, adults, cabin, marker } = input;
  if (!IATA.test(origin)) throw new RangeError(`origin invalide : ${origin}`);
  if (!IATA.test(destination)) throw new RangeError(`destination invalide : ${destination}`);
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) throw new RangeError(`adults doit être entre 1 et 9 : ${adults}`);
  if (returnDate !== undefined && returnDate < departDate) throw new RangeError("returnDate précède departDate");
  const path =
    origin.toUpperCase() +
    ddmm(departDate, "departDate") +
    destination.toUpperCase() +
    (returnDate !== undefined ? ddmm(returnDate, "returnDate") : "") +
    CABIN_LETTER[cabin] +
    String(adults);
  const url = new URL(`/search/${path}`, AVIASALES_BASE_URL);
  const trimmed = marker?.trim();
  if (trimmed) url.searchParams.set("marker", trimmed);
  return url.toString();
}

/**
 * Complète un lien relatif renvoyé par l'API de données (`link`, ex. `/search/MAD2807BCN26081?t=…`)
 * en URL absolue, avec le marqueur d'affiliation. Fonction pure.
 */
export function absolutizeAviasalesLink(link: string, marker?: string): string {
  const url = new URL(link, AVIASALES_BASE_URL);
  if (url.origin !== AVIASALES_BASE_URL) throw new RangeError("lien hors aviasales.com");
  const trimmed = marker?.trim();
  if (trimmed) url.searchParams.set("marker", trimmed);
  return url.toString();
}
