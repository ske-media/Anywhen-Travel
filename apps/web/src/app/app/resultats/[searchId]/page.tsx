import Link from "next/link";
import { notFound } from "next/navigation";
import { Info, SearchX } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { GlassPanel, PillButton } from "@anywhen/ui";
import { BackLink } from "@/components/BackLink";
import { ResultsView } from "@/components/results/ResultsView";
import { searchLabels } from "@/lib/search/label";
import { getStoredSearch } from "@/lib/search/store";
import { dayDate } from "@/lib/search/view";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ResultsPage({ params }: { params: Promise<{ searchId: string }> }) {
  const { searchId } = await params;
  const search = await getStoredSearch(await createSupabaseServer(), searchId);
  if (!search) notFound();

  const [t, ts, format] = await Promise.all([getTranslations("results"), getTranslations("search"), getFormatter()]);
  const c = search.constraints;
  const homeIata = search.meta.reference?.origin ?? Object.keys(search.meta.places)[0] ?? "GVA";
  const { origin, destination } = await searchLabels(search, homeIata);
  const day = (iso: string) => format.dateTime(dayDate(iso), { day: "numeric", month: "short", timeZone: "UTC" });

  const chips = [
    `${day(c.dates.departFrom)} – ${day(c.dates.departTo)}`,
    c.dates.stayMinDays !== undefined
      ? t("chipStay", { min: c.dates.stayMinDays, max: c.dates.stayMaxDays ?? c.dates.stayMinDays })
      : ts("oneWay"),
    t("chipTravelers", { count: c.travelers.adults }),
    ts(c.cabin === "business" ? "cabinBusiness" : "cabinEconomy"),
    ...(c.origins.includeNearby ? [t("chipNearby")] : []),
  ];

  return (
    <main className="aw-bg-grid min-h-dvh pb-32">
      <div className="mx-auto w-full max-w-[560px] px-5 pt-5 lg:max-w-[1180px] lg:px-10">
        <header className="flex items-center gap-3">
          <BackLink href="/app" label={t("back")} />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[26px] leading-8 font-medium tracking-[-0.01em]">
              {origin} <span className="text-lime-400">→</span> {destination}
            </h1>
            <p className="text-[13px] leading-[18px] text-text-muted">{t("count", { count: search.results.length })}</p>
          </div>
        </header>

        <ul className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0" aria-label={t("criteriaLabel")}>
          {chips.map((chip) => (
            <li key={chip} className="shrink-0 rounded-pill border border-glass-border bg-white/8 px-3.5 py-1.5 text-[13px] leading-[18px]">
              {chip}
            </li>
          ))}
        </ul>

        {search.meta.demo && (
          <p role="note" className="mt-4 flex items-start gap-2.5 rounded-lg border border-info/30 bg-info/10 px-4 py-3 text-[13px] leading-[18px]">
            <Info className="mt-px size-4 shrink-0 text-info" aria-hidden />
            {t("demoBanner")}
          </p>
        )}

        <div className="mt-5">
          {search.results.length === 0 ? (
            <GlassPanel className="flex flex-col items-center px-6 py-10 text-center">
              <span className="grid size-14 place-items-center rounded-full bg-white/8 text-lime-400">
                <SearchX className="size-6" aria-hidden />
              </span>
              <h2 className="mt-4 font-display text-[22px] leading-7 font-medium">{t("emptyTitle")}</h2>
              <p className="mt-2 max-w-[360px] text-[15px] leading-[22px] text-text-muted">{t("emptyBody")}</p>
              <PillButton asChild size="md" className="mt-6">
                <Link href="/app">{t("emptyCta")}</Link>
              </PillButton>
            </GlassPanel>
          ) : (
            <ResultsView
              searchId={search.id}
              results={search.results}
              places={search.meta.places}
              adults={c.travelers.adults}
              demo={search.meta.demo}
              now={new Date().toISOString()}
            />
          )}
        </div>
      </div>
    </main>
  );
}
