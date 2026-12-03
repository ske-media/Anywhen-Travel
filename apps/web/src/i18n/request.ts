import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";

export default getRequestConfig(async () => {
  const cookie = (await cookies()).get("aw_locale")?.value;
  const locale: Locale = LOCALES.includes(cookie as Locale) ? (cookie as Locale) : DEFAULT_LOCALE;
  return {
    locale,
    messages: {
      ...(await import(`./${locale}.json`)).default,
      // Noms de villes localisés (les noms du référentiel aéroports sont bruts et en anglais).
      cities: (await import(`./cities.${locale}.json`)).default,
    },
    timeZone: "Europe/Zurich",
    // Formats suisses (SPEC §12.2) : 1 234,50 CHF ; « 14 mars 2027 ».
    formats: {
      number: { chf: { style: "currency", currency: "CHF", maximumFractionDigits: 0 } },
      dateTime: { long: { day: "numeric", month: "long", year: "numeric" } },
    },
  };
});
