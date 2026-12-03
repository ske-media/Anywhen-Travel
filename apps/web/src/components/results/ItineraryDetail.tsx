"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Armchair,
  CalendarRange,
  Clock,
  ExternalLink,
  Gauge,
  Luggage,
  Route,
  ShieldAlert,
  ShieldCheck,
  Split,
  TrainFront,
  TriangleAlert,
} from "lucide-react";
import { DEAL_SCORE } from "@anywhen/config";
import type { Itinerary, SearchResult, Ticket } from "@anywhen/contracts";
import { Badge, DealScoreGauge, FeatureTile, GlassPanel, PillButton, PriceChart, TripTimeline, type TimelineItem } from "@anywhen/ui";
import { ticketTrip } from "@/lib/search/booking";
import type { RouteHistory } from "@/lib/search/history";
import { dealLevel, summarize, timeOf, type Places } from "@/lib/search/view";
import { useTripText } from "./useTripText";

type Lever = Itinerary["levers"][number];
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number => (typeof v === "number" ? v : 0);
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
/** « +1 » quand l'arrivée tombe un autre jour que le départ. */
function plusDays(depart: string, arrive: string): string {
  const d = Math.round((Date.parse(`${arrive.slice(0, 10)}T00:00:00Z`) - Date.parse(`${depart.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  return d === 0 ? "" : ` (${d > 0 ? "+" : ""}${d} j)`;
}

function BookButton({ itineraryId, searchId, ticket, label }: { itineraryId: string; searchId: string; ticket: Ticket; label: string }) {
  const t = useTranslations("trip");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function book() {
    setBusy(true);
    setFailed(false);
    // Fenêtre ouverte dans le geste de clic (sinon bloquée), puis dirigée vers le partenaire.
    const win = window.open("", "_blank");
    try {
      const res = await fetch(`/api/book/${encodeURIComponent(itineraryId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ searchId, ticketId: ticket.id }),
      });
      const body = (await res.json().catch(() => null)) as { url?: string } | null;
      if (!res.ok || !body?.url) throw new Error("book");
      if (win) {
        win.opener = null;
        win.location.href = body.url;
      } else {
        window.location.href = body.url;
      }
    } catch {
      win?.close();
      setFailed(true);
    }
    setBusy(false);
  }
  return (
    <div>
      <PillButton type="button" fullWidth loading={busy} icon={<ExternalLink />} onClick={book}>
        {label}
      </PillButton>
      {failed && (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {t("bookError")}
        </p>
      )}
    </div>
  );
}

/** Détail d'un voyage (réf. 01 droite, réf. 02) : tuiles, « Pourquoi c'est moins cher », frise, historique, réservation. */
export function ItineraryDetail({
  result,
  places,
  adults,
  searchId,
  history,
  now,
  demo,
}: {
  result: SearchResult;
  places: Places;
  adults: number;
  searchId: string;
  history: RouteHistory | null;
  now: string;
  demo: boolean;
}) {
  const t = useTranslations("trip");
  const tr = useTranslations("results");
  const format = useFormatter();
  const x = useTripText(places);
  const it = result.itinerary;
  const s = summarize(it);
  if (!s) return null;

  const level = dealLevel(it.dealScore, DEAL_SCORE.labels);
  const cabin = it.legs.find((l) => l.kind === "flight")?.cabin ?? "economy";
  const maxStops = Math.max(s.stopsOut, s.stopsIn ?? 0);
  const separate = it.tickets.length > 1;
  const saving = it.reference ? it.reference.totalCents - it.cost.totalCents : 0;

  const leverText = (l: Lever): { icon: React.ReactNode; title: string; note?: string } => {
    const d = l.data ?? {};
    if (l.id === "L02_nearbyAirports") {
      const out = str(d.originAirport);
      const back = str(d.returnAirport);
      const apt = out ?? back ?? s.origin;
      const minutes = num(d.groundMinutesOutbound) || num(d.groundMinutesInbound);
      const mode = str(d.groundMode) ?? "train";
      return {
        icon: <TrainFront />,
        title: out ? t("leverNearbyOut", { city: x.city(apt), iata: apt }) : t("leverNearbyBack", { city: x.city(apt), iata: apt }),
        note:
          t("leverNearbyNote", { duration: x.duration(minutes), mode: t(`mode.${mode}`), home: x.city(str(d.homeAirport) ?? s.home) }) +
          (d.priceEstimated ? ` ${t("estimated")}` : ""),
      };
    }
    if (l.id === "L04_splitOneWays") {
      return { icon: <Split />, title: d.sameCarrier ? t("leverSplitSame") : t("leverSplit"), note: t("leverSplitNote") };
    }
    if (l.id === "L01_flexDates") {
      const dep = str(d.departDate);
      const ret = str(d.returnDate);
      return {
        icon: <CalendarRange />,
        title: t("leverFlex"),
        note: dep ? (ret ? t("leverFlexNoteRt", { depart: x.day(dep), back: x.day(ret) }) : t("leverFlexNoteOw", { depart: x.day(dep) })) : undefined,
      };
    }
    return { icon: <Gauge />, title: l.detail ?? l.id };
  };

  const timeline: TimelineItem[] = it.legs.map((leg, i) => {
    if (leg.kind === "flight") {
      const legStops = (leg as typeof leg & { stops?: number }).stops ?? 0;
      return {
        id: `l${i}`,
        kind: "flight",
        time: `${x.day(leg.depart)} · ${timeOf(leg.depart)} → ${timeOf(leg.arrive)}${plusDays(leg.depart, leg.arrive)}`,
        title: `${x.city(leg.from)} (${leg.from}) → ${x.city(leg.to)} (${leg.to})`,
        subtitle: `${leg.carrier} · ${x.stops(legStops)}`,
      };
    }
    if (leg.kind === "ground") {
      return {
        id: `l${i}`,
        kind: "ground",
        mode: leg.mode,
        time: x.duration(leg.durationMin),
        title: `${cap(t(`mode.${leg.mode}`))} · ${x.city(leg.from)} → ${x.city(leg.to)} (${leg.to})`,
        subtitle: `${x.chf(leg.priceCents)}${leg.priceEstimated ? ` ${t("estimated")}` : ""}`,
      };
    }
    return {
      id: `l${i}`,
      kind: "stay",
      time: t("nights", { count: leg.nights }),
      title: x.city(leg.city),
      subtitle: leg.isOfficialStopover ? t("officialStopover") : undefined,
    };
  });

  const departMonth = Number(s.departAt.slice(5, 7));
  const monthPoint = history?.points.find((p) => p.month === departMonth) ?? null;
  const nowMonth = Number(now.slice(5, 7));
  const chartPoints = [...(history?.points ?? [])]
    .sort((a, b) => ((a.month - nowMonth + 12) % 12) - ((b.month - nowMonth + 12) % 12))
    .map((p) => ({
    label: format.dateTime(new Date(Date.UTC(2024, p.month - 1, 15)), { month: "short", timeZone: "UTC" }),
    value: Math.round(p.p50 / 100),
    highlight: p.month === departMonth,
    }));

  const tile = "aspect-auto! min-h-[108px] gap-4";
  const cost = it.cost;
  const rows: [string, number][] = [
    [t("costTickets"), cost.ticketsCents],
    [t("costBags"), cost.bagsCents],
    [t("costGround"), cost.groundCents],
    [t("costNights"), cost.forcedNightsCents],
  ];

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] leading-[18px] text-text-muted">
              {s.returnAt ? `${x.dayLong(s.departAt)} → ${x.dayLong(s.returnAt)}` : x.dayLong(s.departAt)}
            </p>
            <p className="mt-1 font-display text-[40px] leading-[44px] font-medium tabular-nums">{x.chf(result.totalCents)}</p>
            <p className="mt-1 text-[13px] leading-[18px] text-text-muted">
              {adults > 1 ? tr("forTravelers", { count: adults }) : tr("totalReal")}
            </p>
          </div>
          <div className="w-[132px] shrink-0">
            <DealScoreGauge value={it.dealScore} label={tr("dealScore")} caption={t(`deal.${level}`)} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {saving >= 1000 && <Badge tone="good">{tr("savingBadge", { amount: x.chf(saving) })}</Badge>}
          <Badge tone="warning" icon={<Clock />}>
            {it.freshness.verified
              ? tr("verified")
              : tr("seen", { ago: format.relativeTime(new Date(it.freshness.oldestObservedAt), new Date(now)) })}
          </Badge>
          {demo && <Badge tone="info">{tr("demoBadge")}</Badge>}
        </div>
      </GlassPanel>

      {it.risk.selfTransfer && (
        <div role="note" className="flex gap-3 rounded-lg border border-danger/40 bg-danger/15 p-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
          <div>
            <p className="font-medium">{tr("separateTickets")}</p>
            <p className="mt-1 text-[14px] leading-5 text-text-muted">{t("separateWarning", { margin: x.duration(it.risk.minConnectionMin) })}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <FeatureTile className={tile} tone="dark" active icon={<Gauge />} title={it.dealScore === null ? "–" : `${it.dealScore} / 100`} subtitle={tr("dealScore")} />
        <FeatureTile
          className={tile}
          tone="dark"
          icon={<Clock />}
          title={x.duration(it.durationMin.outbound)}
          subtitle={it.durationMin.inbound ? t("durationBoth", { back: x.duration(it.durationMin.inbound) }) : t("durationOut")}
        />
        <FeatureTile className={tile} tone="dark" icon={<Route />} title={x.stops(maxStops)} subtitle={tr("stopsLabel")} />
        <FeatureTile className={tile} tone="dark" icon={<Armchair />} title={t(`cabin.${cabin}`)} subtitle={t("cabinLabel")} />
        <FeatureTile
          className={tile}
          tone="dark"
          icon={<Luggage />}
          title={cost.bagsCents > 0 ? `+ ${x.chf(cost.bagsCents)}` : t("bagsIncluded")}
          subtitle={cost.bagsCents > 0 ? t("bagsEstimated") : t("bagsLabel")}
        />
        <FeatureTile
          className={tile}
          tone="dark"
          icon={it.risk.selfTransfer ? <ShieldAlert /> : <ShieldCheck />}
          title={it.risk.selfTransfer ? t("riskHigh") : separate ? t("riskTickets", { count: it.tickets.length }) : t("riskLow")}
          subtitle={t("riskLabel")}
        />
      </div>

      <GlassPanel className="p-5">
        <h2 className="font-display text-[20px] leading-[26px] font-medium">{t("whyTitle")}</h2>
        {it.levers.length === 0 ? (
          <p className="mt-2 text-[15px] leading-[22px] text-text-muted">{t("whyNone")}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {it.levers.map((l) => {
              const v = leverText(l);
              return (
                <li key={l.id} className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/8 text-lime-400 [&>svg]:size-[18px]" aria-hidden>
                    {v.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] leading-[22px] font-medium">{v.title}</p>
                    {v.note && <p className="text-[13px] leading-[18px] text-text-muted">{v.note}</p>}
                  </div>
                  {l.savingCents >= 100 && (
                    <span className="shrink-0 rounded-pill bg-lime-400 px-2.5 py-1 text-[13px] font-medium text-on-lime tabular-nums">
                      − {x.chf(l.savingCents)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {it.reference && (
          <p className="mt-4 border-t border-glass-border pt-3 text-[13px] leading-[18px] text-text-muted">
            {t(it.reference.basis === "quote" ? "referenceQuote" : "referenceHistory", {
              city: x.city(it.reference.origin),
              iata: it.reference.origin,
              amount: x.chf(it.reference.totalCents),
            })}
          </p>
        )}
      </GlassPanel>

      <GlassPanel className="p-5">
        <h2 className="font-display text-[20px] leading-[26px] font-medium">{t("costTitle")}</h2>
        <dl className="mt-3 flex flex-col gap-2 text-[15px] leading-[22px]">
          {rows
            .filter(([, v], i) => i === 0 || v > 0)
            .map(([label, v]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-text-muted">{label}</dt>
                <dd className="tabular-nums">{x.chf(v)}</dd>
              </div>
            ))}
          <div className="mt-1 flex justify-between gap-4 border-t border-glass-border pt-2 font-medium">
            <dt>{t("costTotal")}</dt>
            <dd className="tabular-nums">{x.chf(cost.totalCents)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[13px] leading-[18px] text-text-muted">{t("costNote")}</p>
      </GlassPanel>

      <section aria-labelledby="trip-timeline">
        <h2 id="trip-timeline" className="mb-3 px-1 font-display text-[20px] leading-[26px] font-medium">
          {t("timelineTitle")}
        </h2>
        <TripTimeline items={timeline} />
      </section>

      {chartPoints.length >= 2 && (
        <GlassPanel className="p-5">
          <h2 className="font-display text-[20px] leading-[26px] font-medium">{t("historyTitle")}</h2>
          <p className="mt-1 text-[13px] leading-[18px] text-text-muted">
            {t(history?.tripType === "rt" ? "historyHintRt" : "historyHintOw", { route: history?.routeKey.replace("-", " → ") ?? "" })}
          </p>
          <PriceChart
            className="mt-4"
            points={chartPoints}
            formatValue={(v) => format.number(v, "chf")}
            ariaLabel={t("historyAria")}
            band={monthPoint ? { low: Math.round(monthPoint.p25 / 100), high: Math.round(monthPoint.p75 / 100) } : null}
            labels={{ band: t("historyBand"), median: t("historyMedian"), date: t("historyMonth"), price: t("historyPrice") }}
            maxAxisLabels={6}
          />
        </GlassPanel>
      )}

      <GlassPanel className="p-5">
        <h2 className="font-display text-[20px] leading-[26px] font-medium">{t("bookTitle")}</h2>
        {separate && <p className="mt-1 text-[13px] leading-[18px] text-text-muted">{t("bookSeparate", { count: it.tickets.length })}</p>}
        <div className="mt-4 flex flex-col gap-4">
          {it.tickets.map((ticket, i) => {
            const trip = ticketTrip(it, ticket);
            return (
              <div key={ticket.id}>
                {trip && (
                  <p className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-[14px] leading-5">
                    <span className="font-medium">
                      {separate ? `${t("ticketN", { n: i + 1 })} · ` : ""}
                      {trip.origin} {trip.roundTrip ? "⇄" : "→"} {trip.destination}
                      <span className="font-normal text-text-muted"> · {x.day(trip.departDate)}{trip.returnDate ? ` → ${x.day(trip.returnDate)}` : ""}</span>
                    </span>
                    <span className="tabular-nums">{x.chf(ticket.priceCents)}</span>
                  </p>
                )}
                <BookButton itineraryId={it.id} searchId={searchId} ticket={ticket} label={t("bookAt", { partner: "Aviasales" })} />
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[13px] leading-[18px] text-text-muted">{t("commission")}</p>
        <p className="mt-1 text-[13px] leading-[18px] text-text-muted">{demo ? t("demoNote") : t("cacheNote")}</p>
      </GlassPanel>
    </div>
  );
}
