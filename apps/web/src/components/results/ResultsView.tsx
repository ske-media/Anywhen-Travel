"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { SearchResult } from "@anywhen/contracts";
import { cn } from "@anywhen/ui";
import type { RouteHistory } from "@/lib/search/history";
import { sortResults, type Places, type SortKey } from "@/lib/search/view";
import { ItineraryDetail } from "./ItineraryDetail";
import { ResultCard } from "./ResultCard";

const SORTS: SortKey[] = ["recommended", "price", "deal", "duration"];
const DESKTOP = "(min-width: 1024px)";

/** Liste de cartes d'embarquement (réf. 04). À partir de 1024 px : liste à gauche, détail à droite (§12). */
export function ResultsView({
  searchId,
  results,
  places,
  adults,
  demo,
  now,
}: {
  searchId: string;
  results: SearchResult[];
  places: Places;
  adults: number;
  demo: boolean;
  now: string;
}) {
  const t = useTranslations("results");
  const [sort, setSort] = useState<SortKey>("recommended");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<{ id: string; data: RouteHistory | null } | null>(null);
  const sorted = useMemo(() => sortResults(results, sort), [results, sort]);
  const selected = sorted.find((r) => r.itinerary.id === selectedId) ?? null;

  // Sur grand écran, le premier résultat est ouvert d'office dans le volet de droite.
  useEffect(() => {
    if (selectedId === null && window.matchMedia(DESKTOP).matches) setSelectedId(results[0]?.itinerary.id ?? null);
  }, [results, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const ctrl = new AbortController();
    fetch(`/api/itinerary/${encodeURIComponent(selectedId)}?search=${searchId}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { history?: RouteHistory | null } | null) => setHistory({ id: selectedId, data: d?.history ?? null }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [selectedId, searchId]);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start lg:gap-10">
      <div>
        <div role="group" aria-label={t("sortLabel")} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
          {SORTS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={sort === k}
              onClick={() => setSort(k)}
              className={cn(
                "h-10 shrink-0 rounded-pill border px-4 text-[14px] font-medium transition-colors",
                sort === k ? "border-lime-400 bg-lime-400 text-on-lime" : "border-glass-border bg-white/8 hover:bg-white/14",
              )}
            >
              {t(`sort.${k}`)}
            </button>
          ))}
        </div>

        <ol className="aw-cascade mt-5 flex flex-col gap-4" aria-label={t("listLabel")}>
          {sorted.map((r, i) => (
            <li key={r.itinerary.id}>
              <ResultCard
                result={r}
                colorRank={i}
                places={places}
                adults={adults}
                now={now}
                href={`/app/voyage/${encodeURIComponent(r.itinerary.id)}?s=${searchId}`}
                selected={r.itinerary.id === selectedId}
                onSelect={(e) => {
                  if (!window.matchMedia(DESKTOP).matches || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  setSelectedId(r.itinerary.id);
                }}
              />
            </li>
          ))}
        </ol>
      </div>

      <aside aria-label={t("detailLabel")} className="sticky top-6 hidden max-h-[calc(100dvh-3rem)] overflow-y-auto pr-1 pb-24 lg:block">
        {selected && (
          <ItineraryDetail
            key={selected.itinerary.id}
            result={selected}
            places={places}
            adults={adults}
            searchId={searchId}
            history={history?.id === selected.itinerary.id ? history.data : null}
            now={now}
            demo={demo}
          />
        )}
      </aside>
    </div>
  );
}
