"use client";

/* Page interne de démonstration du design system (SPEC §18, Phase 0).
   Les contenus sont des exemples figés, pas des données réelles. */

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  Armchair,
  BadgeCheck,
  Building2,
  Clock,
  Gauge,
  Heart,
  History,
  House,
  Luggage,
  Map,
  MountainSnow,
  Route,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  TriangleAlert,
  Waves,
} from "lucide-react";
import {
  Badge,
  BoardingPassCard,
  BoardingPassStack,
  BottomNav,
  CabinSwitch,
  CategoryChip,
  DayPicker,
  DealScoreGauge,
  FeatureTile,
  GlassPanel,
  Orb,
  PASS_COLORS,
  PillButton,
  PriceChart,
  ProgressBar,
  TextField,
  TripTimeline,
  passColorForRank,
} from "@anywhen/ui";

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mx-auto w-full max-w-[1120px] px-5 py-10 md:px-8">
      <h2 id={id} className="font-display text-[34px] leading-10 font-light">
        {title}
      </h2>
      {note && <p className="mt-1 mb-6 text-text/85">{note}</p>}
      {children}
    </section>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-[11px] leading-[14px] tracking-[0.02em] text-text-faint uppercase">{children}</p>;
}

const DAYS = [
  { key: "2027-03-12", day: 12, weekday: "ven.", fullLabel: "Vendredi 12 mars 2027" },
  { key: "2027-03-13", day: 13, weekday: "sam.", fullLabel: "Samedi 13 mars 2027" },
  { key: "2027-03-14", day: 14, weekday: "dim.", fullLabel: "Dimanche 14 mars 2027" },
  { key: "2027-03-15", day: 15, weekday: "lun.", fullLabel: "Lundi 15 mars 2027" },
  { key: "2027-03-16", day: 16, weekday: "mar.", fullLabel: "Mardi 16 mars 2027" },
  { key: "2027-03-17", day: 17, weekday: "mer.", fullLabel: "Mercredi 17 mars 2027", disabled: true },
];

const CHART = [612, 688, 705, 640, 598, 731, 790, 655, 498, 572, 634, 702, 760, 690].map((value, i) => ({
  label: `${8 + i} mars`,
  value,
  highlight: i === 8,
}));

const PASSES = [
  { from: { iata: "MXP", city: "Milan" }, to: { iata: "BKK", city: "Bangkok" }, duration: "13 h 05", date: "14 mars 2027", price: "498 CHF", score: 93, stops: "1 escale" },
  { from: { iata: "GVA", city: "Genève" }, to: { iata: "NRT", city: "Tokyo" }, duration: "15 h 40", date: "2 avr. 2027", price: "612 CHF", score: 88, stops: "1 escale" },
  { from: { iata: "ZRH", city: "Zurich" }, to: { iata: "JFK", city: "New York" }, duration: "8 h 55", date: "21 févr. 2027", price: "389 CHF", score: 81, stops: "Direct" },
  { from: { iata: "LYS", city: "Lyon" }, to: { iata: "LIS", city: "Lisbonne" }, duration: "2 h 30", date: "9 mai 2027", price: "74 CHF", score: 77, stops: "Direct" },
  { from: { iata: "BSL", city: "Bâle" }, to: { iata: "IST", city: "Istanbul" }, duration: "3 h 05", date: "30 janv. 2027", price: "112 CHF", score: 69, stops: "Direct" },
];

type Cabin = "economy" | "premium" | "business";

export function Showcase() {
  const [mode, setMode] = useState("known");
  const [day, setDay] = useState<string | null>("2027-03-14");
  const [cabin, setCabin] = useState<Cabin>("economy");

  return (
    <main className="bg-bg">
      <header className="aw-bg-night px-5 pt-12 pb-10 text-center">
        <div className="flex justify-center">
          <Orb size={88} />
        </div>
        <h1 className="mt-6 font-display text-[48px] leading-[52px] font-light tracking-[-0.015em]">Mousse &amp; Néon</h1>
        <p className="mx-auto mt-2 max-w-[52ch] text-text-muted">
          Design system d&apos;Anywhen : tous les composants de la Phase 0, sur leurs fonds de référence. Contenus d&apos;exemple.
        </p>
        <p className="mt-4 text-[13px]">
          <Link href="/connexion" className="underline underline-offset-4">Écrans d&apos;auth (réf. 03)</Link>
          {" · "}
          <Link href="/app" className="underline underline-offset-4">Accueil app (réf. 01)</Link>
        </p>
      </header>

      {/* ---------- Réf. 01 : verre sur photo ---------- */}
      <div className="aw-photo" style={{ backgroundImage: "url(/images/highlands.jpg)" }}>
        <Section id="s-glass" title="Verre sur photo" note="GlassPanel, CategoryChip, FeatureTile, ProgressBar, BottomNav (réf. 01).">
          <div className="grid gap-6 md:grid-cols-2 [&>div]:min-w-0">
            <div>
              <div role="group" aria-label="Mode de recherche" className="flex flex-wrap gap-2">
                <CategoryChip icon={<Search />} active={mode === "known"} onClick={() => setMode("known")}>Je sais où</CategoryChip>
                <CategoryChip icon={<Sparkles />} active={mode === "explore"} onClick={() => setMode("explore")}>Surprends-moi</CategoryChip>
                <CategoryChip icon={<Route />} active={mode === "stopover"} onClick={() => setMode("stopover")}>Voyage-escale</CategoryChip>
              </div>
              <div role="group" aria-label="Envies" className="mt-2 flex flex-wrap gap-2">
                <CategoryChip icon={<Sun />}>Soleil</CategoryChip>
                <CategoryChip icon={<Building2 />}>Ville</CategoryChip>
                <CategoryChip icon={<MountainSnow />}>Nature</CategoryChip>
                <CategoryChip icon={<Waves />}>Plage</CategoryChip>
              </div>
              <GlassPanel className="mt-6 p-6">
                <Label>GlassPanel · dark</Label>
                <p className="font-display text-[20px] leading-[26px] font-medium">Pourquoi c&apos;est moins cher</p>
                <ul className="mt-3 flex flex-col gap-2 text-[15px]">
                  <li className="flex justify-between gap-4"><span>Départ de Milan-Malpensa</span><span className="text-lime-400 tabular-nums">−180 CHF</span></li>
                  <li className="flex justify-between gap-4"><span>Deux allers simples</span><span className="text-lime-400 tabular-nums">−95 CHF</span></li>
                </ul>
              </GlassPanel>
              <div className="mt-6">
                <BottomNav
                  label="Navigation (démo)"
                  activeHref="#explorer"
                  items={[
                    { href: "#accueil", label: "Accueil", icon: <House /> },
                    { href: "#explorer", label: "Explorer", icon: <Search /> },
                    { href: "#carte", label: "Carte", icon: <Map /> },
                    { href: "#favoris", label: "Favoris", icon: <Heart /> },
                  ]}
                />
              </div>
            </div>

            <GlassPanel variant="light" className="p-4 md:p-5">
              <div className="flex items-baseline justify-between">
                <p className="font-display text-[26px] leading-8 font-light">Aperçu du voyage</p>
                <span className="text-[13px] text-ink/70">Tout voir</span>
              </div>
              <p className="mt-4 mb-3 text-[16px]">Vérifications en direct</p>
              <ProgressBar value={12} max={20} label="Vérifications en direct utilisées" />
              <p className="mt-5 mb-3 text-[16px] text-ink/70">En bref</p>
              <div className="grid grid-cols-3 gap-2.5">
                <FeatureTile icon={<Gauge />} title="Deal Score" subtitle="93 · Exceptionnel" />
                <FeatureTile icon={<Clock />} title="Durée" subtitle="13 h 05" active />
                <FeatureTile icon={<Route />} title="Escales" subtitle="1 · Doha" />
                <FeatureTile icon={<Armchair />} title="Confort" subtitle="Éco · 79 cm" />
                <FeatureTile icon={<Luggage />} title="Bagages" subtitle="1 cabine" />
                <FeatureTile icon={<ShieldAlert />} title="Risque" subtitle="Faible" />
              </div>
            </GlassPanel>
          </div>
        </Section>
      </div>

      {/* ---------- Réf. 04 : cartes d'embarquement ---------- */}
      <div className="aw-bg-grid">
        <Section id="s-pass" title="Cartes d'embarquement" note="BoardingPassCard : la carte résultat. Couleur par rang, encoches, talon, badges, états (réf. 04).">
          <div className="grid gap-8 md:grid-cols-2 [&>div]:min-w-0">
            <div>
              <Label>Pile</Label>
              <BoardingPassStack className="aw-cascade">
                {PASSES.slice(0, 3).map((p, i) => (
                  <BoardingPassCard
                    key={p.to.iata}
                    compact={i < 2}
                    color={passColorForRank(i + 2)}
                    from={p.from}
                    to={p.to}
                    durationLabel={p.duration}
                    dateLabel={p.date}
                    price={p.price}
                    priceNote="total réel"
                    stub={[
                      { label: "Deal Score", value: p.score },
                      { label: "Escales", value: p.stops },
                      { label: "Cabine", value: "Éco" },
                    ]}
                  />
                ))}
              </BoardingPassStack>

              <div className="mt-8">
                <Label>CabinSwitch</Label>
                <CabinSwitch<Cabin>
                  label="Cabine"
                  value={cabin}
                  onChange={setCabin}
                  options={[
                    { value: "economy", label: "Éco" },
                    { value: "premium", label: "Premium" },
                    { value: "business", label: "Business" },
                  ]}
                />
              </div>
              <div className="mt-8">
                <Label>Chargement</Label>
                <BoardingPassCard state="skeleton" color="lime" from={PASSES[0]!.from} to={PASSES[0]!.to} durationLabel="" dateLabel="" />
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <Label>Les 5 couleurs, avec états</Label>
              {PASSES.map((p, i) => (
                <BoardingPassCard
                  key={p.to.iata}
                  color={PASS_COLORS[i]!}
                  from={p.from}
                  to={p.to}
                  durationLabel={p.duration}
                  dateLabel={p.date}
                  price={p.price}
                  priceNote={i === 1 ? <s>655 CHF</s> : "total réel"}
                  state={i === 4 ? "unavailable" : "default"}
                  stub={[
                    { label: "Deal Score", value: p.score },
                    { label: "Escales", value: p.stops },
                    { label: "Cabine", value: i === 2 ? "Business" : "Éco" },
                  ]}
                  badges={
                    i === 0 ? (
                      <>
                        <Badge solid tone="good" icon={<BadgeCheck />}>Prix vérifié</Badge>
                        <Badge solid tone="info">Escale offerte</Badge>
                      </>
                    ) : i === 1 ? (
                      <Badge solid tone="warning" icon={<History />}>Vu il y a 6 h</Badge>
                    ) : i === 2 ? (
                      <Badge solid tone="good">Business accessible</Badge>
                    ) : i === 3 ? (
                      <Badge solid tone="danger" icon={<TriangleAlert />}>Billets séparés : correspondance non protégée</Badge>
                    ) : (
                      <Badge solid>Plus disponible</Badge>
                    )
                  }
                />
              ))}
            </div>
          </div>
        </Section>
      </div>

      {/* ---------- Réf. 02 / 03 : nuit ---------- */}
      <div className="aw-bg-night">
        <Section id="s-night" title="Planning et jauges" note="DealScoreGauge, DayPicker, TripTimeline (réf. 02) ; PillButton, TextField, Badge (réf. 03).">
          <div className="grid gap-10 md:grid-cols-2 [&>div]:min-w-0">
            <div>
              <Label>DealScoreGauge</Label>
              <div className="grid grid-cols-2 gap-3 [&>div]:min-w-0">
                <div className="rounded-lg bg-bg-elevated p-4 text-center">
                  <DealScoreGauge value={93} label="Deal Score" caption="Exceptionnel" size={150} />
                </div>
                <div className="rounded-lg bg-bg-elevated p-4 text-center">
                  <DealScoreGauge value={64} label="Confort" caption="Bon" size={150} />
                </div>
                <div className="rounded-lg bg-white p-4 text-center text-ink">
                  <DealScoreGauge value={78} label="Deal Score" caption="Très bon" size={150} tone="light" />
                </div>
                <div className="rounded-lg bg-bg-elevated p-4 text-center">
                  <DealScoreGauge value={null} label="Deal Score" caption="Pas assez de données" size={150} />
                </div>
              </div>

              <div className="mt-8">
                <Label>DayPicker</Label>
                <DayPicker label="Jour de départ" days={DAYS} value={day} onChange={setDay} />
              </div>

              <div className="mt-8">
                <Label>PriceChart</Label>
                <div className="rounded-lg bg-bg-elevated p-4">
                  <PriceChart
                    ariaLabel="Prix par date de départ, Genève – Bangkok (exemple)"
                    formatValue={(v) => `${Math.round(v)} CHF`}
                    points={CHART}
                    band={{ low: 560, high: 760 }}
                    median={640}
                    labels={{ band: "Fourchette habituelle", median: "Médiane", date: "Date", price: "Prix" }}
                  />
                </div>
              </div>

              <div className="mt-8">
                <Label>Badge</Label>
                <div className="flex flex-wrap gap-2">
                  <Badge tone="good" icon={<BadgeCheck />}>Prix vérifié</Badge>
                  <Badge tone="warning" icon={<History />}>Vu il y a 6 h</Badge>
                  <Badge tone="danger" icon={<TriangleAlert />}>Billets séparés</Badge>
                  <Badge tone="info">Escale offerte</Badge>
                  <Badge>Estimation</Badge>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-3">
                <Label>PillButton</Label>
                <PillButton icon={<Sparkles className="size-5" aria-hidden />}>Trouver mon vol</PillButton>
                <div className="grid grid-cols-2 gap-3">
                  <PillButton variant="secondary">Secondaire</PillButton>
                  <PillButton variant="white">Réserver</PillButton>
                  <PillButton loading>Chargement</PillButton>
                  <PillButton disabled>Désactivé</PillButton>
                </div>
              </div>
            </div>

            <div>
              <Label>TripTimeline</Label>
              <p className="mb-3 font-display text-[20px] leading-[26px] font-medium">Jour 1 · Genève → Bangkok</p>
              <TripTimeline
                items={[
                  { id: "1", kind: "ground", mode: "train", time: "06:12", title: "Train Genève → Milan-Malpensa", subtitle: "4 h · 62 CHF (estimation)" },
                  { id: "2", kind: "flight", time: "12:40", title: "MXP → DOH", subtitle: "Qatar Airways · 5 h 50" },
                  { id: "3", kind: "stay", time: "3 nuits", title: "Escale à Doha", subtitle: "Séjour estimé 270 CHF · visa : exempté", imageUrl: "/images/beach.jpg", trailing: <Badge tone="info">Escale offerte</Badge> },
                  { id: "4", kind: "flight", time: "08:15", title: "DOH → BKK", subtitle: "Qatar Airways · 6 h 35" },
                ]}
              />

              <div className="mt-8 flex flex-col gap-4">
                <Label>TextField</Label>
                <TextField label="Adresse e-mail" type="email" placeholder="toi@exemple.ch" required />
                <TextField label="Mot de passe" type="password" defaultValue="motdepasse" error="Le mot de passe doit faire au moins 8 caractères." />
              </div>
            </div>
          </div>
        </Section>
      </div>
    </main>
  );
}
