import "server-only";
import { getLocale, getTranslations } from "next-intl/server";
import type { StoredSearch } from "./store";

/** Noms affichés de l'origine et de la destination d'une recherche. */
export async function searchLabels(search: StoredSearch, homeIata: string): Promise<{ origin: string; destination: string }> {
  const [tCities, locale] = await Promise.all([getTranslations("cities"), getLocale()]);
  const city = (iata: string) => {
    const p = search.meta.places[iata];
    const code = p?.cityCode ?? iata;
    return tCities.has(code) ? tCities(code) : (p?.city ?? iata);
  };
  const d = search.meta.dest;
  let destination = "";
  if (d?.type === "city") destination = tCities.has(d.code) ? tCities(d.code) : d.code;
  else if (d?.type === "country") destination = new Intl.DisplayNames([locale], { type: "region" }).of(d.code) ?? d.code;
  else if (d) destination = `${city(d.code)} (${d.code})`;
  return { origin: city(homeIata), destination };
}
