"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Clock, Split, TrainFront, TriangleAlert } from "lucide-react";
import type { SearchResult } from "@anywhen/contracts";
import { Badge, BoardingPassCard, cn, passColorForRank } from "@anywhen/ui";
import { summarize, type Places } from "@/lib/search/view";
import { useTripText } from "./useTripText";

export function ResultCard({
  result,
  colorRank,
  places,
  adults,
  href,
  now,
  selected,
  onSelect,
}: {
  result: SearchResult;
  colorRank: number;
  places: Places;
  adults: number;
  href: string;
  /** Instant de rendu fourni par le serveur (âge des prix sans écart d'hydratation). */
  now: string;
  selected?: boolean;
  onSelect?: (e: React.MouseEvent) => void;
}) {
  const t = useTranslations("results");
  const format = useFormatter();
  const x = useTripText(places);
  const it = result.itinerary;
  const s = summarize(it);
  if (!s) return null;

  const nearby = it.levers.find((l) => l.id === "L02_nearbyAirports");
  const split = it.levers.some((l) => l.id === "L04_splitOneWays");
  const saving = it.reference ? it.reference.totalCents - it.cost.totalCents : 0;
  const maxStops = Math.max(s.stopsOut, s.stopsIn ?? 0);
  const dateLabel = s.returnAt ? `${x.day(s.departAt)} → ${x.day(s.returnAt)}` : x.day(s.departAt);

  return (
    <Link
      href={href}
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "block rounded-xl transition-[filter] duration-150 hover:brightness-105",
        selected && "ring-2 ring-white ring-offset-4 ring-offset-bg",
      )}
    >
      <BoardingPassCard
        color={passColorForRank(colorRank)}
        from={{ iata: s.origin, city: x.city(s.origin) }}
        to={{ iata: s.destination, city: x.city(s.destination) }}
        durationLabel={x.duration(it.durationMin.outbound)}
        dateLabel={dateLabel}
        stub={[
          { label: t("dealScore"), value: result.dealScore ?? "–" },
          { label: t("stopsLabel"), value: maxStops === 0 ? t("direct") : maxStops },
          { label: t("airline"), value: s.carriers.slice(0, 2).join(" · ") },
        ]}
        price={x.chf(result.totalCents)}
        priceNote={adults > 1 ? t("forTravelers", { count: adults }) : t("totalReal")}
        badges={
          <>
            {saving >= 1000 && <Badge solid>{t("savingBadge", { amount: x.chf(saving) })}</Badge>}
            {nearby && (
              <Badge solid icon={<TrainFront />}>
                {typeof nearby.data?.originAirport === "string"
                  ? t("fromAirport", { city: x.city(nearby.data.originAirport) })
                  : t("backAirport", { city: x.city(String(nearby.data?.returnAirport ?? s.origin)) })}
              </Badge>
            )}
            {split && (
              <Badge solid icon={<Split />}>
                {t("splitBadge")}
              </Badge>
            )}
            {it.risk.selfTransfer && (
              <Badge solid tone="danger" icon={<TriangleAlert />}>
                {t("separateTickets")}
              </Badge>
            )}
            <Badge solid tone="warning" icon={<Clock />}>
              {it.freshness.verified
                ? t("verified")
                : t("seen", { ago: format.relativeTime(new Date(it.freshness.oldestObservedAt), new Date(now)) })}
            </Badge>
          </>
        }
      />
    </Link>
  );
}
