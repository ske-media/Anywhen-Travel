import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { cabinSchema } from "@anywhen/contracts";
import type { CallContext, FareProvider, FareQuery, FareSource, NormalizedFare, ProviderKind } from "./types";

/** Racine `fixtures/` du dépôt. */
export const DEFAULT_FIXTURES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../../fixtures");

/**
 * Format d'une fixture : un tarif normalisé dont les dates sont relatives
 * (`departInDays` à partir d'aujourd'hui), pour que les fixtures ne périment jamais.
 */
export const fixtureFareSchema = z.object({
  origin: z.string().length(3),
  destination: z.string().length(3),
  departInDays: z.number().int().min(0),
  stayDays: z.number().int().min(1).optional(), // absent = aller simple
  cabin: cabinSchema,
  carriers: z.array(z.string()),
  stops: z.number().int().min(0),
  durationMin: z.number().int().positive().optional(),
  departTime: z.string().optional(),
  arriveTime: z.string().optional(),
  priceCents: z.number().int().positive(),
  origPrice: z.number().positive(),
  origCurrency: z.string().length(3),
  baggageIncluded: z.boolean().optional(),
  market: z.string().optional(),
  observedHoursAgo: z.number().min(0).default(6),
});
export const fixtureFileSchema = z.object({
  _meta: z.object({ synthetic: z.boolean(), note: z.string() }),
  fares: z.array(fixtureFareSchema),
});
export type FixtureFare = z.infer<typeof fixtureFareSchema>;

export interface MockProviderOptions {
  id: FareSource;
  kind?: ProviderKind;
  fixturesDir?: string;
  now?: () => number;
  costPerCallMicroChf?: number;
}

const DAY_MS = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Fournisseur factice : lit `fixtures/<id>/*.json`. Utilisé par défaut en dev et en test,
 * à la place de Travelpayouts (cache) comme de SerpApi (live). Aucun appel réseau.
 */
export class MockProvider implements FareProvider {
  readonly id: FareSource;
  readonly kind: ProviderKind;
  readonly costPerCallMicroChf: number;
  private readonly dir: string;
  private readonly now: () => number;
  private cache: FixtureFare[] | null = null;

  constructor(options: MockProviderOptions) {
    this.id = options.id;
    this.kind = options.kind ?? (options.id === "serpapi" ? "live" : options.id === "seats_aero" ? "award" : "cache");
    this.costPerCallMicroChf = options.costPerCallMicroChf ?? 0;
    this.dir = join(options.fixturesDir ?? DEFAULT_FIXTURES_DIR, options.id);
    this.now = options.now ?? Date.now;
  }

  private async load(): Promise<FixtureFare[]> {
    if (this.cache) return this.cache;
    const files = (await readdir(this.dir)).filter((f) => f.endsWith(".json")).sort();
    const fares: FixtureFare[] = [];
    for (const file of files) {
      const parsed = fixtureFileSchema.parse(JSON.parse(await readFile(join(this.dir, file), "utf8")));
      fares.push(...parsed.fares);
    }
    this.cache = fares;
    return fares;
  }

  async search(q: FareQuery, _ctx: CallContext = {}): Promise<NormalizedFare[]> {
    const now = this.now();
    const today = Date.parse(`${isoDay(now)}T00:00:00Z`);
    const out: NormalizedFare[] = [];
    for (const f of await this.load()) {
      if (f.origin !== q.origin) continue;
      if (q.destination && f.destination !== q.destination) continue;
      if (f.cabin !== q.cabin) continue;
      if (q.oneWay !== (f.stayDays === undefined)) continue;
      if (q.market && f.market && f.market !== q.market) continue;
      const departDate = isoDay(today + f.departInDays * DAY_MS);
      const returnDate = f.stayDays === undefined ? undefined : isoDay(today + (f.departInDays + f.stayDays) * DAY_MS);
      if (q.departDate && departDate !== q.departDate) continue;
      if (q.departMonth && !departDate.startsWith(q.departMonth)) continue;
      if (q.returnDate && returnDate !== q.returnDate) continue;
      out.push({
        origin: f.origin,
        destination: f.destination,
        departDate,
        ...(returnDate ? { returnDate } : {}),
        cabin: f.cabin,
        carriers: f.carriers,
        stops: f.stops,
        ...(f.durationMin !== undefined ? { durationMin: f.durationMin } : {}),
        ...(f.departTime ? { departTime: f.departTime } : {}),
        ...(f.arriveTime ? { arriveTime: f.arriveTime } : {}),
        priceCents: f.priceCents * q.adults,
        origPrice: f.origPrice * q.adults,
        origCurrency: f.origCurrency,
        ...(f.baggageIncluded !== undefined ? { baggageIncluded: f.baggageIncluded } : {}),
        ...(f.market ? { market: f.market } : {}),
        source: this.id,
        sourceRef: `mock:${f.origin}-${f.destination}-${f.departInDays}`,
        observedAt: new Date(now - (this.kind === "live" ? 0 : f.observedHoursAgo * 3_600_000)).toISOString(),
      });
    }
    return out.sort((a, b) => a.priceCents - b.priceCents);
  }

  async health(): Promise<boolean> {
    try {
      return (await this.load()).length > 0;
    } catch {
      return false;
    }
  }
}
