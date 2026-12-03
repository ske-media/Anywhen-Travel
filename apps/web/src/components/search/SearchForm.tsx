"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Minus, Plus, SlidersHorizontal, TreePalm } from "lucide-react";
import { useTranslations } from "next-intl";
import type { SearchConstraints } from "@anywhen/contracts";
import { CabinSwitch, CategoryChip, GlassPanel, PillButton, cn } from "@anywhen/ui";
import { PlaceInput, type Place } from "./PlaceInput";

export interface SearchDefaults {
  cluster: string;
  maxGroundMin: number;
  bags: { cabin: number; checked: number };
  nationalities: string[];
}

type Cabin = "economy" | "business";
type TripType = "rt" | "ow";
const MODES = ["modeKnown", "modeExplore", "modeStopover"] as const;
const MAX_WINDOW_DAYS = 120;

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function Stepper({
  value,
  onChange,
  min,
  max,
  label,
  lessLabel,
  moreLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  label: string;
  lessLabel: string;
  moreLabel: string;
}) {
  const btn =
    "grid size-9 place-items-center rounded-full border border-glass-border bg-white/8 hover:bg-white/14 disabled:opacity-35 disabled:hover:bg-white/8";
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <button type="button" className={btn} aria-label={lessLabel} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus className="size-4" aria-hidden />
      </button>
      <output className="w-7 text-center text-[16px] font-medium tabular-nums" aria-live="polite">
        {value}
      </output>
      <button type="button" className={btn} aria-label={moreLabel} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-[15px] leading-[22px] font-medium">{title}</p>
        {hint && <p className="text-[13px] leading-[18px] text-text-muted">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-8 w-14 rounded-pill transition-colors", checked ? "bg-lime-400" : "bg-white/15")}
    >
      <span
        aria-hidden
        className={cn("absolute top-1 left-1 size-6 rounded-full transition-transform", checked ? "translate-x-6 bg-ink" : "bg-white")}
      />
    </button>
  );
}

/** Recherche « Je sais où » (réf. 01) : destination, fenêtre de départ, durée de séjour, options. */
export function SearchForm({
  today,
  defaults,
  nearbyCities,
  signedIn,
  anonLimit,
}: {
  /** AAAA-MM-JJ, fourni par le serveur pour un rendu identique côté client. */
  today: string;
  defaults: SearchDefaults;
  nearbyCities: string;
  signedIn: boolean;
  /** Recherches par jour sans compte (§13.1). */
  anonLimit: number;
}) {
  const t = useTranslations("search");
  const th = useTranslations("app.home");
  const tc = useTranslations("common");
  const router = useRouter();

  const [place, setPlace] = useState<Place | null>(null);
  const [from, setFrom] = useState(addDays(today, 21));
  const [to, setTo] = useState(addDays(today, 51));
  const [trip, setTrip] = useState<TripType>("rt");
  const [stayMin, setStayMin] = useState(5);
  const [stayMax, setStayMax] = useState(9);
  const [nearby, setNearby] = useState(true);
  const [cabin, setCabin] = useState<Cabin>("economy");
  const [adults, setAdults] = useState(1);
  const [maxStops, setMaxStops] = useState<"0" | "1" | "2">("1");
  const [split, setSplit] = useState(true);
  const [checked, setChecked] = useState(defaults.bags.checked);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; signup?: boolean } | null>(null);

  const presets = [
    { key: "presetSoon", from: 3, to: 33 },
    { key: "presetMid", from: 30, to: 90 },
    { key: "presetLater", from: 60, to: 150 },
  ] as const;
  const activePreset = presets.find((p) => from === addDays(today, p.from) && to === addDays(today, p.to))?.key;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!place) return setError({ message: t("errorNoPlace") });
    if (!from || !to || from > to) return setError({ message: t("errorDates") });
    if (from < today) return setError({ message: t("errorPast") });
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_WINDOW_DAYS) return setError({ message: t("errorWindow", { days: MAX_WINDOW_DAYS }) });

    const constraints: SearchConstraints = {
      mode: "known",
      origins: { cluster: defaults.cluster, includeNearby: nearby, maxGroundMin: defaults.maxGroundMin },
      destinations:
        place.type === "city"
          ? { cities: [place.code], includeNearby: false }
          : place.type === "country"
            ? { countries: [place.code], includeNearby: false }
            : { airports: [place.code], includeNearby: false },
      dates: {
        departFrom: from,
        departTo: to,
        ...(trip === "rt" ? { stayMinDays: stayMin, stayMaxDays: Math.max(stayMin, stayMax) } : {}),
      },
      travelers: { adults },
      cabin,
      stopovers: { maxLong: 0, minNights: 1, maxNights: 3, countStayCost: true },
      allowSelfTransfer: false,
      maxStopsPerDirection: Number(maxStops),
      bags: { cabin: defaults.bags.cabin, checked },
      nationalities: defaults.nationalities,
      prefs: { avoidOvernightAirport: false, avoidLowCostWithoutBag: false, likesStopovers: false },
      levers: { L04_splitOneWays: split },
    };

    setBusy(true);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ constraints, rawQuery: place.label }),
      });
      const body = (await res.json().catch(() => null)) as
        | { searchId?: string; error?: { code: string; details?: { anonymous?: boolean } } }
        | null;
      if (res.ok && body?.searchId) {
        router.push(`/app/resultats/${body.searchId}`);
        return;
      }
      if (body?.error?.code === "rate_limited") {
        setError(body.error.details?.anonymous ? { message: t("errorAnonLimit"), signup: true } : { message: t("errorRate") });
      } else {
        setError({ message: tc("errorGeneric") });
      }
    } catch {
      setError({ message: tc("errorGeneric") });
    }
    setBusy(false);
  }

  const dateField =
    "h-12 w-full min-w-0 rounded-md border border-glass-border bg-black/25 px-3 text-[15px] tabular-nums [color-scheme:dark] focus:border-lime-400 focus:outline-none";
  const stepper = { lessLabel: t("less"), moreLabel: t("more") };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <PlaceInput
        value={place}
        onChange={(p) => {
          setPlace(p);
          setError(null);
        }}
        label={th("searchLabel")}
        placeholder={t("placePlaceholder")}
        clearLabel={t("clear")}
        emptyLabel={t("noPlace")}
        trailing={
          <button
            type="button"
            aria-label={th("filters")}
            aria-expanded={optionsOpen}
            aria-controls="search-options"
            onClick={() => setOptionsOpen((o) => !o)}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-lime-400 text-on-lime transition-transform active:scale-95"
          >
            <SlidersHorizontal className="size-5" aria-hidden />
          </button>
        }
      />

      <div role="group" aria-label={th("modesLabel")} className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {MODES.map((m) => (
          <CategoryChip
            key={m}
            type="button"
            active={m === "modeKnown"}
            disabled={m !== "modeKnown"}
            title={m !== "modeKnown" ? tc("soon") : undefined}
            icon={m === "modeExplore" ? <TreePalm /> : undefined}
            className="disabled:opacity-60"
          >
            {th(m)}
            {m !== "modeKnown" && <span className="ml-1.5 text-[11px] tracking-wide uppercase opacity-70">{tc("soon")}</span>}
          </CategoryChip>
        ))}
      </div>

      <GlassPanel className="p-5">
        <h2 className="font-display text-[20px] leading-[26px] font-medium">{t("whenTitle")}</h2>
        <p className="mt-1 text-[13px] leading-[18px] text-text-muted">{t("whenHint")}</p>
        <CabinSwitch
          className="mt-4 flex w-full [&>button]:flex-1 [&>button]:px-2"
          label={t("tripType")}
          value={trip}
          onChange={setTrip}
          options={[
            { value: "rt", label: t("roundTrip") },
            { value: "ow", label: t("oneWay") },
          ]}
        />

        <div role="group" aria-label={t("presets")} className="mt-4 flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={activePreset === p.key}
              onClick={() => {
                setFrom(addDays(today, p.from));
                setTo(addDays(today, p.to));
              }}
              className={cn(
                "h-9 rounded-pill border px-3.5 text-[13px] font-medium transition-colors",
                activePreset === p.key ? "border-white bg-white text-ink" : "border-glass-border bg-white/8 hover:bg-white/14",
              )}
            >
              {t(p.key)}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="min-w-0">
            <span className="mb-1.5 block text-[12px] tracking-wide text-text-muted uppercase">{t("departFrom")}</span>
            <input type="date" className={dateField} value={from} min={today} onChange={(e) => setFrom(e.target.value)} required />
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-[12px] tracking-wide text-text-muted uppercase">{t("departTo")}</span>
            <input type="date" className={dateField} value={to} min={from || today} onChange={(e) => setTo(e.target.value)} required />
          </label>
        </div>

        {trip === "rt" && (
          <div className="mt-2 divide-y divide-glass-border">
            <Row title={t("stayMin")} hint={t("nights", { count: stayMin })}>
              <Stepper
                {...stepper}
                label={t("stayMin")}
                value={stayMin}
                min={1}
                max={30}
                onChange={(v) => {
                  setStayMin(v);
                  if (v > stayMax) setStayMax(v);
                }}
              />
            </Row>
            <Row title={t("stayMax")} hint={t("nights", { count: Math.max(stayMin, stayMax) })}>
              <Stepper {...stepper} label={t("stayMax")} value={Math.max(stayMin, stayMax)} min={stayMin} max={45} onChange={setStayMax} />
            </Row>
          </div>
        )}

        <div className="mt-1 border-t border-glass-border">
          <Row title={t("nearby")} hint={nearbyCities}>
            <Toggle checked={nearby} onChange={setNearby} label={t("nearby")} />
          </Row>
        </div>

        <div id="search-options" hidden={!optionsOpen} className="divide-y divide-glass-border border-t border-glass-border">
          <Row title={t("cabin")}>
            <CabinSwitch
              label={t("cabin")}
              value={cabin}
              onChange={setCabin}
              options={[
                { value: "economy", label: t("cabinEconomy") },
                { value: "business", label: t("cabinBusiness") },
              ]}
            />
          </Row>
          <Row title={t("adults")}>
            <Stepper {...stepper} label={t("adults")} value={adults} min={1} max={9} onChange={setAdults} />
          </Row>
          <Row title={t("maxStops")}>
            <CabinSwitch
              label={t("maxStops")}
              value={maxStops}
              onChange={setMaxStops}
              options={[
                { value: "0", label: t("stopsDirect") },
                { value: "1", label: t("stopsOne") },
                { value: "2", label: t("stopsTwo") },
              ]}
            />
          </Row>
          <Row title={t("checkedBags")} hint={t("checkedBagsHint")}>
            <Stepper {...stepper} label={t("checkedBags")} value={checked} min={0} max={4} onChange={setChecked} />
          </Row>
          <Row title={t("split")} hint={t("splitHint")}>
            <Toggle checked={split} onChange={setSplit} label={t("split")} />
          </Row>
        </div>

        <button
          type="button"
          aria-expanded={optionsOpen}
          aria-controls="search-options"
          onClick={() => setOptionsOpen((o) => !o)}
          className="mt-2 text-[13px] font-medium text-lime-400 underline-offset-4 hover:underline"
        >
          {optionsOpen ? t("lessOptions") : t("moreOptions")}
        </button>
      </GlassPanel>

      {error && (
        <p role="alert" className="rounded-md border border-danger/35 bg-danger/15 px-4 py-3 text-[14px] leading-5">
          {error.message}{" "}
          {error.signup && (
            <Link href="/inscription" className="font-medium text-lime-400 underline underline-offset-4">
              {t("createAccount")}
            </Link>
          )}
        </p>
      )}

      <PillButton type="submit" fullWidth loading={busy} icon={<ArrowRight />}>
        {busy ? t("searching") : t("submit")}
      </PillButton>
      {!signedIn && <p className="-mt-2 text-center text-[13px] text-white/75">{t("anonHint", { count: anonLimit })}</p>}
    </form>
  );
}
