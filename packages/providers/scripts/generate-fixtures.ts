/**
 * Génère les fixtures SYNTHÉTIQUES du cluster Genève (déterministe, sans réseau).
 * Ce ne sont pas des réponses d'API enregistrées : les adaptateurs réels (phases 1 et 2)
 * auront leurs propres réponses brutes enregistrées dans fixtures/<provider>/raw/.
 *   cd packages/providers && pnpm dlx tsx scripts/generate-fixtures.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_FIXTURES_DIR } from "../src/mock";
import type { FixtureFare } from "../src/mock";

// Prix de base aller-retour éco en CHF par (origine, destination) et compagnie type.
const ROUTES: Record<string, Record<string, { rt: number; carrier: string; stops: number; min: number }>> = {
  BKK: {
    GVA: { rt: 890, carrier: "QR", stops: 1, min: 870 },
    ZRH: { rt: 840, carrier: "TG", stops: 0, min: 660 },
    LYS: { rt: 860, carrier: "TK", stops: 1, min: 900 },
    BSL: { rt: 910, carrier: "TK", stops: 1, min: 930 },
    MXP: { rt: 560, carrier: "WY", stops: 1, min: 840 }, // cas où Milan bat Genève
    TRN: { rt: 880, carrier: "LH", stops: 1, min: 960 },
  },
  JFK: {
    GVA: { rt: 620, carrier: "LX", stops: 0, min: 530 },
    ZRH: { rt: 600, carrier: "LX", stops: 0, min: 540 },
    LYS: { rt: 590, carrier: "AF", stops: 1, min: 700 },
    BSL: { rt: 640, carrier: "BA", stops: 1, min: 720 },
    MXP: { rt: 420, carrier: "EK", stops: 0, min: 540 },
    TRN: { rt: 650, carrier: "LH", stops: 1, min: 760 },
  },
  LIS: {
    GVA: { rt: 150, carrier: "U2", stops: 0, min: 150 },
    ZRH: { rt: 190, carrier: "TP", stops: 0, min: 175 },
    LYS: { rt: 120, carrier: "U2", stops: 0, min: 140 },
    BSL: { rt: 110, carrier: "U2", stops: 0, min: 155 },
    MXP: { rt: 95, carrier: "FR", stops: 0, min: 170 },
    TRN: { rt: 130, carrier: "FR", stops: 0, min: 165 },
  },
  IST: {
    GVA: { rt: 260, carrier: "TK", stops: 0, min: 190 },
    ZRH: { rt: 240, carrier: "TK", stops: 0, min: 180 },
    LYS: { rt: 210, carrier: "PC", stops: 0, min: 200 },
    BSL: { rt: 170, carrier: "PC", stops: 0, min: 195 },
    MXP: { rt: 160, carrier: "PC", stops: 0, min: 170 },
    TRN: { rt: 230, carrier: "TK", stops: 0, min: 175 },
  },
  NRT: {
    GVA: { rt: 1050, carrier: "LH", stops: 1, min: 960 },
    ZRH: { rt: 980, carrier: "LX", stops: 0, min: 760 },
    LYS: { rt: 1010, carrier: "AF", stops: 1, min: 950 },
    BSL: { rt: 1090, carrier: "TK", stops: 1, min: 1100 },
    MXP: { rt: 760, carrier: "CA", stops: 1, min: 1010 },
    TRN: { rt: 1040, carrier: "LH", stops: 1, min: 1000 },
  },
};
const LOW_COST = new Set(["U2", "FR", "PC"]);
const BUSINESS_RATIO: Record<string, number> = { BKK: 3.4, JFK: 4.1, LIS: 2.8, IST: 2.6, NRT: 3.6 };
// MXP → JFK en business : ratio bas (« Business accessible »).
const BUSINESS_OVERRIDE: Record<string, number> = { "MXP-JFK": 2.2, "MXP-BKK": 2.4 };

// Générateur pseudo-aléatoire déterministe (mulberry32).
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build(provider: "travelpayouts" | "serpapi"): FixtureFare[] {
  const rand = rng(provider === "travelpayouts" ? 42 : 7);
  const fares: FixtureFare[] = [];
  const departs = [21, 35, 49, 63, 91, 126];
  for (const [dest, origins] of Object.entries(ROUTES)) {
    for (const [origin, r] of Object.entries(origins)) {
      for (const departInDays of departs) {
        for (const cabin of ["economy", "business"] as const) {
          if (cabin === "business" && LOW_COST.has(r.carrier)) continue;
          const ratio = cabin === "business" ? (BUSINESS_OVERRIDE[`${origin}-${dest}`] ?? BUSINESS_RATIO[dest]!) : 1;
          const season = 1 + (rand() - 0.5) * 0.24; // ± 12 %
          // SerpApi (live) : prix un peu différents du cache, comme en vrai.
          const drift = provider === "serpapi" ? 1 + (rand() - 0.4) * 0.1 : 1;
          const rt = Math.round(r.rt * ratio * season * drift);
          const hour = 6 + Math.floor(rand() * 15);
          const common = {
            origin,
            destination: dest,
            departInDays,
            cabin,
            carriers: [r.carrier],
            stops: r.stops,
            departTime: `${String(hour).padStart(2, "0")}:${rand() < 0.5 ? "10" : "45"}`,
            origCurrency: "CHF",
            baggageIncluded: !LOW_COST.has(r.carrier),
            market: "ch",
            observedHoursAgo: Math.round(rand() * 40),
          };
          const stay = dest === "LIS" || dest === "IST" ? 5 : 14;
          fares.push({ ...common, stayDays: stay, durationMin: r.min, priceCents: rt * 100, origPrice: rt });
          // Aller simple : ~55-65 % de l'AR en long-courrier classique, ~50 % en low-cost.
          const ow = Math.round(rt * (LOW_COST.has(r.carrier) ? 0.5 : 0.55 + rand() * 0.1));
          fares.push({ ...common, durationMin: r.min, priceCents: ow * 100, origPrice: ow });
        }
      }
    }
  }
  return fares;
}

for (const provider of ["travelpayouts", "serpapi"] as const) {
  const dir = join(DEFAULT_FIXTURES_DIR, provider);
  mkdirSync(dir, { recursive: true });
  const file = {
    _meta: {
      synthetic: true,
      note: "Données fictives générées par packages/providers/scripts/generate-fixtures.ts. Pas des prix réels.",
    },
    fares: build(provider),
  };
  writeFileSync(join(dir, "gva-cluster.json"), JSON.stringify(file) + "\n");
  console.log(provider, file.fares.length);
}
