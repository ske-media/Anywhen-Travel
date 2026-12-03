import Link from "next/link";
import {
  Armchair,
  ArrowDown,
  ArrowRight,
  CalendarRange,
  Check,
  Clock,
  Hotel,
  Receipt,
  Search,
  ShieldCheck,
  TrainFront,
} from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { PLANS, TRIAL_DAYS, type Plan } from "@anywhen/config";
import { Badge, BoardingPassCard, GlassPanel, PillButton, type PassColor } from "@anywhen/ui";
import { Logo } from "@/components/Logo";

const WRAP = "mx-auto w-full max-w-[1180px] px-5 md:px-8";
const H2 =
  "font-display text-[34px] leading-10 font-light tracking-[-0.01em] text-balance md:text-[44px] md:leading-[50px]";
const EYEBROW = "mb-3 text-[11px] leading-[14px] tracking-[0.02em] text-lime-400 uppercase";

/* Cartes d'exemple : contenus figés et présentés comme tels, jamais des offres réelles. */
const EXAMPLES: {
  color: PassColor;
  from: { iata: string; city: string };
  to: { iata: string; city: string };
  durationMin: number;
  date: string;
  totalChf: number;
  score: number;
  stops: "direct" | "oneStop";
  cabin: "economy" | "business";
  badges: ("badgeNearby" | "badgeFlex" | "badgeBusiness" | "badgeStopover" | "badgeBag")[];
}[] = [
  {
    color: "lime",
    from: { iata: "MXP", city: "Milan" },
    to: { iata: "BKK", city: "Bangkok" },
    durationMin: 785,
    date: "2027-03-14",
    totalChf: 498,
    score: 93,
    stops: "oneStop",
    cabin: "economy",
    badges: ["badgeNearby", "badgeFlex"],
  },
  {
    color: "violet",
    from: { iata: "ZRH", city: "Zurich" },
    to: { iata: "SIN", city: "Singapour" },
    durationMin: 940,
    date: "2027-02-09",
    totalChf: 1890,
    score: 88,
    stops: "oneStop",
    cabin: "business",
    badges: ["badgeBusiness", "badgeStopover"],
  },
  {
    color: "sky",
    from: { iata: "LYS", city: "Lyon" },
    to: { iata: "LIS", city: "Lisbonne" },
    durationMin: 150,
    date: "2027-05-09",
    totalChf: 96,
    score: 81,
    stops: "direct",
    cabin: "economy",
    badges: ["badgeFlex", "badgeBag"],
  },
];

const PLAN_ORDER: Plan[] = ["free", "pro", "business"];

function durationLabel(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

export default async function LandingPage() {
  const t = await getTranslations("landing");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const chf = (cents: number) =>
    format.number(cents / 100, {
      style: "currency",
      currency: "CHF",
      maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    });

  const levers = [
    { Icon: CalendarRange, title: t("how.datesTitle"), body: t("how.datesBody") },
    { Icon: TrainFront, title: t("how.airportsTitle"), body: t("how.airportsBody") },
    { Icon: Hotel, title: t("how.stopoversTitle"), body: t("how.stopoversBody") },
    { Icon: Armchair, title: t("how.businessTitle"), body: t("how.businessBody") },
  ];
  const trust = [
    { Icon: Receipt, title: t("trust.totalTitle"), body: t("trust.totalBody") },
    { Icon: Clock, title: t("trust.freshTitle"), body: t("trust.freshBody") },
    { Icon: ShieldCheck, title: t("trust.cleanTitle"), body: t("trust.cleanBody") },
  ];
  const faq = t.raw("faq.items") as { q: string; a: string }[];

  function planFeatures(plan: Plan): string[] {
    const e = PLANS[plan].entitlements;
    const out = [
      t("pricing.featVerifs", { count: e.liveVerificationsPerSearch }),
      t("pricing.featAlerts", { count: e.maxAlerts }),
      e.alertFrequencies.includes("instant")
        ? t("pricing.featAlertsInstant")
        : t("pricing.featAlertsDaily"),
      e.exploreMonths == null
        ? t("pricing.featExploreAll")
        : t("pricing.featExploreMonths", { count: e.exploreMonths }),
    ];
    if (e.longStopovers) out.push(t("pricing.featLongStopovers"));
    if (e.selfTransfer) out.push(t("pricing.featSelfTransfer"));
    if (e.errorFares) out.push(t("pricing.featErrorFares"));
    if (e.businessModule) out.push(t("pricing.featBusinessModule"));
    if (e.mixedCabin) out.push(t("pricing.featMixedCabin"));
    if (e.exDepartures) out.push(t("pricing.featExDepartures"));
    if (e.fifthFreedom) out.push(t("pricing.featFifthFreedom"));
    if (e.seatsAero) out.push(t("pricing.featSeatsAero"));
    return out;
  }
  const planName: Record<Plan, string> = {
    free: t("pricing.planFree"),
    pro: t("pricing.planPro"),
    business: t("pricing.planBusiness"),
  };
  const planTagline: Record<Plan, string> = {
    free: t("pricing.planFreeTagline"),
    pro: t("pricing.planProTagline"),
    business: t("pricing.planBusinessTagline"),
  };

  return (
    <main>
      {/* ---------- Héros (réf. 05) ---------- */}
      <section
        className="relative flex min-h-dvh flex-col bg-cover bg-center"
        style={{
          backgroundImage:
            "linear-gradient(rgba(6,20,28,.35), rgba(6,20,28,.6)), url(/images/island.jpg)",
        }}
      >
        <header className="mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-[1180px] items-center justify-between gap-3 rounded-pill border border-glass-border bg-white/12 py-2 pr-2 pl-5 backdrop-blur-xl md:mt-8 md:pl-6">
          <Logo />
          <nav aria-label={t("navLabel")} className="flex items-center gap-1">
            <div className="hidden items-center lg:flex">
              {(
                [
                  ["#comment-ca-marche", t("navHow")],
                  ["#business", t("navBusiness")],
                  ["#tarifs", t("navPricing")],
                ] as const
              ).map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="inline-flex h-11 items-center rounded-pill px-4 text-[15px] hover:bg-white/10"
                >
                  {label}
                </a>
              ))}
            </div>
            <Link
              href="/connexion"
              className="hidden h-11 items-center rounded-pill px-4 text-[15px] hover:bg-white/10 sm:inline-flex"
            >
              {t("navLogin")}
            </Link>
            <PillButton asChild variant="white" size="md">
              <Link href="/app">{t("cta")}</Link>
            </PillButton>
          </nav>
        </header>

        <div
          className={`${WRAP} grid flex-1 content-end gap-8 pt-16 pb-8 md:grid-cols-[1.25fr_1fr] md:items-end md:pb-10`}
        >
          <h1 className="font-display text-[44px] leading-[1.04] font-normal tracking-[-0.02em] text-balance md:text-[72px] md:leading-[76px]">
            {t("title")}
          </h1>
          <div className="md:pb-2">
            <p className="max-w-[46ch] text-[17px] leading-7 text-white/90">{t("subtitle")}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <PillButton asChild>
                <Link href="/inscription">{t("createAccount")}</Link>
              </PillButton>
              <a
                href="#exemples"
                aria-label={t("scrollDown")}
                className="grid h-14 w-12 place-items-center rounded-pill border border-glass-border bg-white/12 backdrop-blur-xl hover:bg-white/20"
              >
                <ArrowDown className="size-5" aria-hidden />
              </a>
            </div>
          </div>
        </div>

        <div className={`${WRAP} pb-8 md:pb-14`}>
          <Link
            href="/app"
            aria-label={t("searchAction")}
            className="group flex h-16 items-center gap-3 rounded-pill border border-glass-border bg-white/14 pr-2 pl-5 backdrop-blur-xl transition-colors duration-150 hover:bg-white/22"
          >
            <Search className="size-5 shrink-0 opacity-80" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-[16px] text-white/85">
              {t("searchHint")}
            </span>
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-lime-400 text-on-lime">
              <ArrowRight
                className="size-5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
          </Link>
        </div>
      </section>

      {/* ---------- Exemples en cartes d'embarquement (réf. 04) ---------- */}
      <section
        id="exemples"
        aria-labelledby="h-exemples"
        className="aw-bg-grid scroll-mt-4 py-16 md:py-24"
      >
        <div className={WRAP}>
          <p className={EYEBROW}>{t("examples.eyebrow")}</p>
          <h2 id="h-exemples" className={`${H2} max-w-[20ch]`}>
            {t("examples.title")}
          </h2>
          <p className="mt-4 max-w-[62ch] text-text/85">{t("examples.note")}</p>
          <div className="mt-10 grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
            {EXAMPLES.map((ex) => (
              <BoardingPassCard
                key={ex.from.iata + ex.to.iata}
                color={ex.color}
                from={ex.from}
                to={ex.to}
                durationLabel={durationLabel(ex.durationMin)}
                dateLabel={format.dateTime(new Date(`${ex.date}T12:00:00Z`), {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "UTC",
                })}
                stub={[
                  { label: t("examples.stubScore"), value: ex.score },
                  { label: t("examples.stubStops"), value: t(`examples.${ex.stops}`) },
                  { label: t("examples.stubCabin"), value: t(`examples.${ex.cabin}`) },
                ]}
                price={chf(ex.totalChf * 100)}
                priceNote={t("examples.totalNote")}
                badges={
                  <>
                    <Badge solid>{t("examples.badgeExample")}</Badge>
                    {ex.badges.map((b) => (
                      <Badge key={b} solid>
                        {t(`examples.${b}`)}
                      </Badge>
                    ))}
                  </>
                }
              />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Les leviers (réf. 01 : verre sur photo) ---------- */}
      <section
        id="comment-ca-marche"
        aria-labelledby="h-how"
        className="aw-photo scroll-mt-4 py-16 md:py-24"
        style={{ backgroundImage: "url(/images/moss-valley.jpg)" }}
      >
        <div className={WRAP}>
          <p className={EYEBROW}>{t("how.eyebrow")}</p>
          <h2 id="h-how" className={H2}>
            {t("how.title")}
          </h2>
          <p className="mt-4 max-w-[58ch] text-[17px] leading-7 text-white/90">{t("how.intro")}</p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {levers.map(({ Icon, title, body }) => (
              <li key={title} className="min-w-0">
                <GlassPanel className="h-full p-6">
                  <span
                    className="grid size-11 place-items-center rounded-full bg-white text-ink"
                    aria-hidden
                  >
                    <Icon className="size-5" />
                  </span>
                  <h3 className="mt-5 font-display text-[20px] leading-[26px] font-medium">
                    {title}
                  </h3>
                  <p className="mt-2 text-text/85">{body}</p>
                </GlassPanel>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- Transparence ---------- */}
      <section aria-labelledby="h-trust" className="bg-bg py-16 md:py-24">
        <div className={`${WRAP} grid gap-10 lg:grid-cols-[1fr_1.6fr]`}>
          <div>
            <p className={EYEBROW}>{t("trust.eyebrow")}</p>
            <h2 id="h-trust" className={H2}>
              {t("trust.title")}
            </h2>
          </div>
          <ul className="grid gap-px overflow-hidden rounded-xl border border-glass-border bg-line">
            {trust.map(({ Icon, title, body }) => (
              <li key={title} className="flex gap-4 bg-bg-elevated p-6">
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-lime-400"
                  aria-hidden
                >
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-[20px] leading-[26px] font-medium">{title}</h3>
                  <p className="mt-1.5 max-w-[60ch] text-text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- Business ---------- */}
      <section
        id="business"
        aria-labelledby="h-business"
        className="scroll-mt-4 bg-bg pb-16 md:pb-24"
      >
        <div className={WRAP}>
          <div
            className="overflow-hidden rounded-xl bg-cover bg-center"
            style={{
              backgroundImage:
                "linear-gradient(90deg, rgba(10,12,8,.92), rgba(10,12,8,.62)), url(/images/tokyo.jpg)",
            }}
          >
            <div className="max-w-[640px] px-6 py-12 md:px-12 md:py-20">
              <p className={EYEBROW}>{t("business.eyebrow")}</p>
              <h2 id="h-business" className={H2}>
                {t("business.title")}
              </h2>
              <p className="mt-4 text-[17px] leading-7 text-white/90">{t("business.body")}</p>
              <ul className="mt-6 grid gap-3">
                {[t("business.point1"), t("business.point2"), t("business.point3")].map((p) => (
                  <li key={p} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-lime-400 text-on-lime"
                      aria-hidden
                    >
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
              <PillButton asChild variant="white" className="mt-8">
                <Link href="/app">{t("business.cta")}</Link>
              </PillButton>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Tarifs (valeurs : packages/config) ---------- */}
      <section
        id="tarifs"
        aria-labelledby="h-pricing"
        className="aw-bg-night scroll-mt-4 py-16 md:py-24"
      >
        <div className={WRAP}>
          <p className={EYEBROW}>{t("pricing.eyebrow")}</p>
          <h2 id="h-pricing" className={`${H2} max-w-[22ch]`}>
            {t("pricing.title")}
          </h2>
          <p className="mt-4 max-w-[58ch] text-text/85">{t("pricing.intro")}</p>
          <ul className="mt-10 grid gap-4 lg:grid-cols-3">
            {PLAN_ORDER.map((plan) => {
              const p = PLANS[plan];
              const paid = p.priceMonthlyCents > 0;
              const featured = plan === "pro";
              return (
                <li key={plan} className="min-w-0">
                  <GlassPanel
                    className={`flex h-full flex-col p-6 md:p-7 ${featured ? "border-lime-400/60" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display text-[20px] leading-[26px] font-medium">
                        {planName[plan]}
                      </h3>
                      {paid && <Badge tone="warning">{t("pricing.soon")}</Badge>}
                    </div>
                    <p className="mt-1 text-text-muted">{planTagline[plan]}</p>
                    <p className="mt-6 font-display text-[34px] leading-10 font-light tabular-nums">
                      {paid
                        ? t("pricing.perMonth", { price: chf(p.priceMonthlyCents) })
                        : t("pricing.free")}
                    </p>
                    <p className="mt-1 min-h-[18px] text-[13px] leading-[18px] text-text-muted">
                      {paid &&
                        `${t("pricing.perYear", { price: chf(p.priceYearlyCents) })} · ${t("pricing.trial", { days: TRIAL_DAYS })}`}
                    </p>
                    <ul className="mt-6 grid gap-2.5 border-t border-line pt-6">
                      {planFeatures(plan).map((f) => (
                        <li key={f} className="flex items-start gap-2.5">
                          <Check className="mt-1 size-4 shrink-0 text-lime-400" aria-hidden />
                          <span className="min-w-0">{f}</span>
                        </li>
                      ))}
                    </ul>
                    {!paid && (
                      <div className="mt-auto pt-8">
                        <PillButton asChild fullWidth>
                          <Link href="/app">{t("pricing.ctaFree")}</Link>
                        </PillButton>
                      </div>
                    )}
                  </GlassPanel>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 text-[13px] leading-[18px] text-text-muted">
            {t("pricing.indicative")}
          </p>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" aria-labelledby="h-faq" className="scroll-mt-4 bg-bg py-16 md:py-24">
        <div className={`${WRAP} grid gap-10 lg:grid-cols-[1fr_1.6fr]`}>
          <div>
            <p className={EYEBROW}>{t("faq.eyebrow")}</p>
            <h2 id="h-faq" className={H2}>
              {t("faq.title")}
            </h2>
          </div>
          <div className="grid gap-3">
            {faq.map((item) => (
              <details
                key={item.q}
                className="group rounded-lg border border-glass-border bg-bg-elevated open:bg-white/6"
              >
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-5 py-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ArrowDown
                    className="size-4 shrink-0 text-text-muted transition-transform duration-240 group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden
                  />
                </summary>
                <p className="max-w-[68ch] px-5 pb-5 text-text-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Pied de page ---------- */}
      <footer className="border-t border-line bg-bg-sunken py-12">
        <div className={`${WRAP} grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]`}>
          <div>
            <Logo />
            <p className="mt-3 max-w-[40ch] text-text-muted">{t("footer.tagline")}</p>
          </div>
          <nav aria-label={t("footer.productTitle")}>
            <p className="mb-3 text-[11px] leading-[14px] tracking-[0.02em] text-text-muted uppercase">
              {t("footer.productTitle")}
            </p>
            <ul className="grid gap-1 [&_a]:inline-flex [&_a]:min-h-9 [&_a]:items-center [&_a]:hover:text-lime-400">
              <li>
                <Link href="/app">{t("footer.search")}</Link>
              </li>
              <li>
                <a href="#comment-ca-marche">{t("navHow")}</a>
              </li>
              <li>
                <a href="#tarifs">{t("navPricing")}</a>
              </li>
              <li>
                <Link href="/connexion">{t("navLogin")}</Link>
              </li>
            </ul>
          </nav>
          <nav aria-label={t("footer.legalTitle")}>
            <p className="mb-3 text-[11px] leading-[14px] tracking-[0.02em] text-text-muted uppercase">
              {t("footer.legalTitle")}
            </p>
            <ul className="grid gap-1 [&_a]:inline-flex [&_a]:min-h-9 [&_a]:items-center [&_a]:hover:text-lime-400">
              <li>
                <Link href="/mentions-legales">{t("footer.mentions")}</Link>
              </li>
              <li>
                <Link href="/confidentialite">{t("footer.privacy")}</Link>
              </li>
              <li>
                <Link href="/cgu">{t("footer.terms")}</Link>
              </li>
            </ul>
          </nav>
        </div>
        <div
          className={`${WRAP} mt-10 flex flex-wrap justify-between gap-x-8 gap-y-2 border-t border-line pt-6 text-[13px] leading-[18px] text-text-muted`}
        >
          <p>{t("footer.rights", { year: new Date().getFullYear() })}</p>
          <p>
            {t("affiliate")} · {tc("photoCredit")}
          </p>
        </div>
      </footer>
    </main>
  );
}
