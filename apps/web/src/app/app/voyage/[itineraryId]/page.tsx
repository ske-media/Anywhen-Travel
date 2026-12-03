import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { BackLink } from "@/components/BackLink";
import { ItineraryDetail } from "@/components/results/ItineraryDetail";
import { loadRouteHistory } from "@/lib/search/history";
import { getStoredSearch } from "@/lib/search/store";
import { ambianceImage, summarize } from "@/lib/search/view";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
  searchParams,
}: {
  params: Promise<{ itineraryId: string }>;
  searchParams: Promise<{ s?: string }>;
}) {
  const [{ itineraryId }, { s: searchId }] = await Promise.all([params, searchParams]);
  const supabase = await createSupabaseServer();
  const search = searchId ? await getStoredSearch(supabase, searchId) : null;
  const id = decodeURIComponent(itineraryId);
  const result = search?.results.find((r) => r.itinerary.id === id);
  const summary = result ? summarize(result.itinerary) : null;
  if (!search || !result || !summary) notFound();

  const [t, tCities, history] = await Promise.all([
    getTranslations("trip"),
    getTranslations("cities"),
    loadRouteHistory(supabase, result.itinerary, search.constraints.cabin).catch(() => null),
  ]);
  const city = (iata: string) => {
    const p = search.meta.places[iata];
    const code = p?.cityCode ?? iata;
    return tCities.has(code) ? tCities(code) : (p?.city ?? iata);
  };

  return (
    <main className="min-h-dvh bg-bg pb-32">
      <div
        className="aw-photo relative h-[300px] lg:h-[360px]"
        style={{ backgroundImage: `url(${ambianceImage(summary.destination)})` }}
      >
        <div className="mx-auto flex h-full w-full max-w-[720px] flex-col justify-between px-5 pt-5 pb-9">
          <BackLink href={`/app/resultats/${search.id}`} label={t("back")} />
          <div>
            <p className="text-[14px] leading-5 text-white/85">{t("from", { city: city(summary.home), iata: summary.home })}</p>
            <h1 className="mt-1 font-display text-[44px] leading-[48px] font-light tracking-[-0.015em]">{city(summary.destination)}</h1>
          </div>
        </div>
      </div>
      <div className="relative mx-auto -mt-5 w-full max-w-[720px] px-5">
        <ItineraryDetail
          result={result}
          places={search.meta.places}
          adults={search.constraints.travelers.adults}
          searchId={search.id}
          history={history}
          now={new Date().toISOString()}
          demo={search.meta.demo}
        />
      </div>
    </main>
  );
}
