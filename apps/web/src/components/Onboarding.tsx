"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, BusFront, Car, Minus, Plus, TrainFront, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { AuthCard, CategoryChip, PillButton, RoundGlassButton } from "@anywhen/ui";
import { formatDuration } from "@/lib/format";
import {
  COUNTRY_CODES,
  GROUND_MODES,
  LOYALTY_PROGRAMS,
  bestGroundMin,
  type ClusterAirport,
  type GroundMode,
  type ProfileRow,
} from "@/lib/profile";
import { createSupabaseBrowser } from "@/lib/supabase/client";

const MAX_GROUND_OPTIONS = [120, 180, 240, 300];
const MODE_ICON = { train: TrainFront, bus: BusFront, car: Car } as const;
const selectClass =
  "h-14 w-full appearance-none rounded-md border border-white/14 bg-bg-sunken px-4 text-[16px] text-text hover:border-white/25";

function Stepper({
  label,
  hint,
  value,
  onChange,
  lessLabel,
  moreLabel,
  max = 4,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (v: number) => void;
  lessLabel: string;
  moreLabel: string;
  max?: number;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-glass-border bg-bg-elevated p-4">
      <div className="min-w-0">
        <p className="text-[16px] font-medium">{label}</p>
        <p className="text-[13px] leading-[18px] text-text-muted">{hint}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <RoundGlassButton aria-label={`${label} : ${lessLabel}`} disabled={value <= 0} onClick={() => onChange(value - 1)} className="size-11 disabled:opacity-35">
          <Minus aria-hidden />
        </RoundGlassButton>
        <output aria-live="polite" className="w-5 text-center font-display text-[20px] font-medium tabular-nums">
          {value}
        </output>
        <RoundGlassButton aria-label={`${label} : ${moreLabel}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="size-11 disabled:opacity-35">
          <Plus aria-hidden />
        </RoundGlassButton>
      </div>
    </div>
  );
}

export function Onboarding({
  userId,
  profile,
  airports,
}: {
  userId: string;
  profile: ProfileRow;
  airports: ClusterAirport[];
}) {
  const t = useTranslations("onboarding");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [maxGround, setMaxGround] = useState(
    MAX_GROUND_OPTIONS.includes(profile.max_ground_min) ? profile.max_ground_min : 300,
  );
  const [modes, setModes] = useState<GroundMode[]>(profile.ground_modes);
  const [bags, setBags] = useState(profile.bags);
  const [nationalities, setNationalities] = useState<string[]>(profile.nationalities);
  const [loyalty, setLoyalty] = useState(profile.loyalty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const regionNames = new Intl.DisplayNames([locale], { type: "region" });
  const countryName = (code: string) => regionNames.of(code) ?? code;
  const countries = COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );

  function toggleMode(m: GroundMode) {
    setError(null);
    setModes((cur) => {
      if (!cur.includes(m)) return [...cur, m];
      if (cur.length === 1) {
        setError(t("airports.modeRequired"));
        return cur;
      }
      return cur.filter((x) => x !== m);
    });
  }

  async function finish() {
    setSaving(true);
    setError(null);
    const { data, error: updateError } = await createSupabaseBrowser()
      .from("profiles")
      .update({
        max_ground_min: maxGround,
        ground_modes: modes,
        bags,
        nationalities,
        loyalty,
        prefs: { ...profile.prefs, onboarded: true },
      })
      .eq("user_id", userId)
      .select("user_id");
    const err = updateError ?? (data?.length ? null : new Error("profile row missing"));
    if (err) {
      setSaving(false);
      setError(tc("errorGeneric"));
      return;
    }
    router.replace("/app");
    router.refresh();
  }

  const titles = [t("airports.title"), t("bags.title"), t("identity.title")];
  const subtitles = [t("airports.subtitle"), t("bags.subtitle"), t("identity.subtitle")];
  const last = step === 2;

  return (
    <AuthCard
      title={titles[step] ?? ""}
      subtitle={subtitles[step]}
      topLeft={
        step > 0 ? (
          <RoundGlassButton aria-label={tc("back")} onClick={() => setStep(step - 1)}>
            <ArrowLeft aria-hidden />
          </RoundGlassButton>
        ) : null
      }
      topRight={
        <p className="text-[13px] text-text-muted" aria-live="polite">
          {t("step", { current: step + 1, total: 3 })}
        </p>
      }
    >
      <div className="mb-7 flex gap-1.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className={`h-1 flex-1 rounded-pill ${i <= step ? "bg-lime-400" : "bg-white/12"}`} />
        ))}
      </div>

      {step === 0 && (
        <div className="flex flex-col gap-6">
          <fieldset>
            <legend className="mb-2.5 text-[15px] font-medium">{t("airports.maxGround")}</legend>
            <div className="flex flex-wrap gap-2">
              {MAX_GROUND_OPTIONS.map((m) => (
                <CategoryChip key={m} active={maxGround === m} onClick={() => setMaxGround(m)}>
                  {t("airports.hours", { h: m / 60 })}
                </CategoryChip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2.5 text-[15px] font-medium">{t("airports.modes")}</legend>
            <div className="flex flex-wrap gap-2">
              {GROUND_MODES.map((m) => {
                const Icon = MODE_ICON[m];
                return (
                  <CategoryChip key={m} icon={<Icon />} active={modes.includes(m)} onClick={() => toggleMode(m)}>
                    {t(`airports.${m}`)}
                  </CategoryChip>
                );
              })}
            </div>
          </fieldset>
          <section aria-labelledby="ob-included">
            <h2 id="ob-included" className="mb-2.5 text-[15px] font-medium">
              {t("airports.included")}
            </h2>
            {airports.length === 0 ? (
              <p className="rounded-lg border border-glass-border bg-bg-elevated p-4 text-text-muted">{t("airports.empty")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {airports.map((a) => {
                  const d = bestGroundMin(a, modes);
                  const included = d != null && d <= maxGround;
                  return (
                    <li
                      key={a.iata}
                      className={`flex items-center gap-4 rounded-lg border p-3.5 transition-opacity duration-150 ${
                        included ? "border-lime-400/40 bg-bg-elevated" : "border-glass-border bg-bg-elevated opacity-50"
                      }`}
                    >
                      <span className="w-14 font-display text-[22px] font-medium tabular-nums">{a.iata}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{a.city}</span>
                        <span className="block truncate text-[13px] leading-[18px] text-text-muted">
                          {a.isHome
                            ? t("airports.home")
                            : included
                              ? t("airports.ground", { duration: formatDuration(d) })
                              : t("airports.tooFar")}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className={`size-2.5 rounded-full ${included ? "bg-lime-400 shadow-[0_0_12px_var(--lime-glow)]" : "bg-white/20"}`}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {step === 1 && (
        <div className="flex flex-col gap-3">
          <Stepper
            label={t("bags.cabin")}
            hint={t("bags.cabinHint")}
            value={bags.cabin}
            onChange={(v) => setBags({ ...bags, cabin: v })}
            lessLabel={t("bags.less")}
            moreLabel={t("bags.more")}
            max={2}
          />
          <Stepper
            label={t("bags.checked")}
            hint={t("bags.checkedHint")}
            value={bags.checked}
            onChange={(v) => setBags({ ...bags, checked: v })}
            lessLabel={t("bags.less")}
            moreLabel={t("bags.more")}
          />
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-7">
          <div>
            <label htmlFor="ob-nat" className="mb-2 block text-[15px] font-medium">
              {t("identity.nationalities")}
            </label>
            {nationalities.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-2">
                {nationalities.map((code) => (
                  <li key={code} className="inline-flex h-11 items-center gap-1 rounded-pill bg-white pr-1 pl-4 text-[15px] font-medium text-ink">
                    {countryName(code)}
                    <button
                      type="button"
                      aria-label={t("identity.remove", { name: countryName(code) })}
                      onClick={() => setNationalities(nationalities.filter((c) => c !== code))}
                      className="grid size-9 place-items-center rounded-full hover:bg-black/10"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <select
              id="ob-nat"
              className={selectClass}
              value=""
              onChange={(e) => {
                if (e.target.value) setNationalities([...nationalities, e.target.value]);
              }}
            >
              <option value="">{nationalities.length ? t("identity.addNationality") : t("identity.chooseCountry")}</option>
              {countries
                .filter((c) => !nationalities.includes(c.code))
                .map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
            </select>
            <p className="mt-2 text-[13px] leading-[18px] text-text-muted">{t("identity.visaNote")}</p>
          </div>

          <div>
            <label htmlFor="ob-loy" className="mb-2 block text-[15px] font-medium">
              {t("identity.loyalty")}
            </label>
            {loyalty.length > 0 && (
              <ul className="mb-3 flex flex-col gap-2">
                {loyalty.map((l, i) => (
                  <li key={l.program} className="flex items-center gap-2 rounded-lg border border-glass-border bg-bg-elevated py-2 pr-2 pl-4">
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{l.program}</span>
                    <input
                      aria-label={`${t("identity.tier")} — ${l.program}`}
                      placeholder={t("identity.tierPlaceholder")}
                      value={l.tier ?? ""}
                      onChange={(e) =>
                        setLoyalty(loyalty.map((x, j) => (j === i ? { ...x, tier: e.target.value || undefined } : x)))
                      }
                      className="h-11 w-28 rounded-md border border-white/14 bg-bg-sunken px-3 text-[15px] placeholder:text-text-faint"
                    />
                    <button
                      type="button"
                      aria-label={t("identity.remove", { name: l.program })}
                      onClick={() => setLoyalty(loyalty.filter((_, j) => j !== i))}
                      className="grid size-11 place-items-center rounded-full text-text-muted hover:bg-white/10 hover:text-text"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <select
              id="ob-loy"
              className={selectClass}
              value=""
              onChange={(e) => {
                if (e.target.value) setLoyalty([...loyalty, { program: e.target.value }]);
              }}
            >
              <option value="">{loyalty.length ? t("identity.addProgram") : t("identity.chooseProgram")}</option>
              {LOYALTY_PROGRAMS.filter((p) => !loyalty.some((l) => l.program === p)).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-5 rounded-md border border-danger/40 bg-danger/10 px-4 py-3 text-[14px] text-danger">
          {error}
        </p>
      )}

      <PillButton
        type="button"
        fullWidth
        className="mt-8"
        loading={saving}
        onClick={() => (last ? finish() : setStep(step + 1))}
      >
        {last ? t("finish") : tc("continue")}
      </PillButton>
    </AuthCard>
  );
}
