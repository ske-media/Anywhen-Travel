"use client";

import { useFormatter, useTranslations } from "next-intl";
import { formatDuration } from "@/lib/format";
import { dayDate, type Places } from "@/lib/search/view";

/** Formats partagés par les cartes résultat et le détail (ville, prix, dates, escales). */
export function useTripText(places: Places) {
  const tCities = useTranslations("cities");
  const t = useTranslations("results");
  const format = useFormatter();
  return {
    city(iata: string): string {
      const p = places[iata];
      const code = p?.cityCode ?? iata;
      return tCities.has(code) ? tCities(code) : (p?.city ?? iata);
    },
    chf: (cents: number) => format.number(Math.round(cents / 100), "chf"),
    day: (localIso: string) => format.dateTime(dayDate(localIso), { day: "numeric", month: "short", timeZone: "UTC" }),
    dayLong: (localIso: string) =>
      format.dateTime(dayDate(localIso), { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }),
    stops: (n: number) => (n === 0 ? t("direct") : t("stops", { count: n })),
    duration: formatDuration,
  };
}
