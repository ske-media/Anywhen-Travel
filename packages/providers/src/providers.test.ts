import { describe, expect, it } from "vitest";
import { MemoryUsageSink, MockProvider, ProviderError, ProviderRegistry } from "./index";
import type { FareProvider, FareQuery, NormalizedFare } from "./index";

const NOW = Date.parse("2027-01-15T10:00:00Z");
const q: FareQuery = { origin: "GVA", destination: "BKK", oneWay: false, cabin: "economy", adults: 1, currency: "CHF" };

function harness(over: Partial<ConstructorParameters<typeof ProviderRegistry>[0]> = {}) {
  let t = NOW;
  const sleeps: number[] = [];
  const usage = new MemoryUsageSink();
  const registry = new ProviderRegistry({
    usage,
    liveAllowed: false,
    dailyLiveBudgetChf: 20,
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
    random: () => 0.5,
    ...over,
  });
  return { registry, usage, sleeps, advance: (ms: number) => (t += ms) };
}

function fake(over: Partial<FareProvider> & { fail?: number } = {}): FareProvider & { calls: number } {
  let remainingFailures = over.fail ?? 0;
  const p = {
    id: "travelpayouts" as const,
    kind: "cache" as const,
    costPerCallMicroChf: 0,
    calls: 0,
    async search(): Promise<NormalizedFare[]> {
      p.calls += 1;
      if (remainingFailures > 0) {
        remainingFailures -= 1;
        throw new Error("boom");
      }
      return [];
    },
    async health() {
      return true;
    },
    ...over,
  };
  return p;
}

describe("MockProvider", () => {
  const tp = new MockProvider({ id: "travelpayouts", now: () => NOW });

  it("lit les fixtures et filtre par route, cabine et type de voyage", async () => {
    const fares = await tp.search(q);
    expect(fares.length).toBeGreaterThan(0);
    expect(fares.every((f) => f.origin === "GVA" && f.destination === "BKK" && f.returnDate)).toBe(true);
    expect(fares.every((f) => f.source === "travelpayouts" && f.cabin === "economy")).toBe(true);
    const oneWays = await tp.search({ ...q, oneWay: true });
    expect(oneWays.every((f) => f.returnDate === undefined)).toBe(true);
  });

  it("donne des dates futures relatives à l'horloge, et des prix observés dans le passé", async () => {
    const fares = await tp.search(q);
    expect(fares.every((f) => f.departDate > "2027-01-15")).toBe(true);
    expect(fares.every((f) => Date.parse(f.observedAt) <= NOW)).toBe(true);
  });

  it("contient un cas où Milan bat Genève, trajet sol compris", async () => {
    const best = async (origin: string) => (await tp.search({ ...q, origin }))[0]!.priceCents;
    const gva = await best("GVA");
    const mxp = await best("MXP");
    // ~330 km de train à 0,25 CHF/km, aller et retour ≈ 165 CHF
    expect(gva - mxp).toBeGreaterThan(16_500);
  });

  it("propose de la business, et multiplie le prix par le nombre d'adultes", async () => {
    const biz = await tp.search({ ...q, origin: "MXP", destination: "JFK", cabin: "business" });
    expect(biz.length).toBeGreaterThan(0);
    const one = await tp.search({ ...q, departMonth: "2027-02" });
    const two = await tp.search({ ...q, departMonth: "2027-02", adults: 2 });
    expect(two[0]!.priceCents).toBe(one[0]!.priceCents * 2);
  });

  it("se déclare live pour serpapi et en panne si le dossier manque", async () => {
    expect(new MockProvider({ id: "serpapi" }).kind).toBe("live");
    expect(await new MockProvider({ id: "serpapi" }).health()).toBe(true);
    expect(await new MockProvider({ id: "duffel" }).health()).toBe(false);
  });
});

describe("ProviderRegistry", () => {
  it("journalise chaque appel dans l'usage du jour (Europe/Zurich)", async () => {
    const { registry, usage } = harness();
    registry.register(fake());
    await registry.search("travelpayouts", q);
    expect(usage.calls("2027-01-15", "travelpayouts")).toBe(1);
  });

  it("refuse un fournisseur inconnu", async () => {
    await expect(harness().registry.search("nope", q)).rejects.toMatchObject({ code: "unknown_provider" });
  });

  it("refuse les fournisseurs live et award quand ils ne sont pas autorisés", async () => {
    const { registry } = harness();
    const live = fake({ id: "serpapi", kind: "live", costPerCallMicroChf: 15_000 });
    registry.register(live);
    await expect(registry.search("serpapi", q)).rejects.toMatchObject({ code: "live_not_allowed" });
    expect(live.calls).toBe(0);
  });

  it("réessaie une fois avec backoff + jitter puis réussit", async () => {
    const { registry, sleeps, usage } = harness();
    const p = fake({ fail: 1 });
    registry.register(p);
    await expect(registry.search("travelpayouts", q)).resolves.toEqual([]);
    expect(p.calls).toBe(2);
    expect(sleeps).toEqual([300]); // base 400 ms : 200 + 0,5 × 200
    expect(usage.calls("2027-01-15", "travelpayouts")).toBe(2);
  });

  it("abandonne après 2 tentatives", async () => {
    const { registry } = harness();
    const p = fake({ fail: 10 });
    registry.register(p);
    const err = await registry.search("travelpayouts", q).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.code).toBe("upstream");
    expect(p.calls).toBe(2);
  });

  it("ouvre le coupe-circuit après 5 échecs, pendant 5 minutes", async () => {
    const { registry, advance } = harness();
    const p = fake({ fail: 5 });
    registry.register(p, { ratePerSec: 100, burst: 100 });
    await registry.search("travelpayouts", q).catch(() => {});
    await registry.search("travelpayouts", q).catch(() => {});
    await expect(registry.search("travelpayouts", q)).rejects.toMatchObject({ code: "circuit_open" });
    expect(p.calls).toBe(5);
    expect(registry.isCircuitOpen("travelpayouts")).toBe(true);
    await expect(registry.search("travelpayouts", q)).rejects.toMatchObject({ code: "circuit_open" });
    expect(p.calls).toBe(5);
    advance(5 * 60_000 + 1);
    await expect(registry.search("travelpayouts", q)).resolves.toEqual([]);
  });

  it("limite le débit : attend un jeton, puis refuse si l'attente est trop longue", async () => {
    const { registry, sleeps } = harness({ maxRateWaitMs: 1500 });
    registry.register(fake(), { ratePerSec: 1, burst: 2 });
    await registry.search("travelpayouts", q);
    await registry.search("travelpayouts", q);
    await registry.search("travelpayouts", q);
    expect(sleeps).toEqual([1000]);
    const slow = harness({ maxRateWaitMs: 500 });
    slow.registry.register(fake(), { ratePerSec: 1, burst: 1 });
    await slow.registry.search("travelpayouts", q);
    await expect(slow.registry.search("travelpayouts", q)).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("refuse l'appel payant quand le budget journalier serait dépassé", async () => {
    const { registry, usage } = harness({ liveAllowed: true, dailyLiveBudgetChf: 0.03 });
    const live = fake({ id: "serpapi", kind: "live", costPerCallMicroChf: 15_000 });
    registry.register(live, { ratePerSec: 100, burst: 100 });
    await registry.search("serpapi", q);
    await registry.search("serpapi", q);
    await expect(registry.search("serpapi", q)).rejects.toMatchObject({ code: "budget_exceeded" });
    expect(live.calls).toBe(2);
    expect(await usage.spentMicroChf("2027-01-15")).toBe(30_000);
  });

  it("ne compte pas le budget pour un fournisseur gratuit", async () => {
    const { registry } = harness({ dailyLiveBudgetChf: 0 });
    registry.register(fake());
    await expect(registry.search("travelpayouts", q)).resolves.toEqual([]);
  });

  it("respecte l'annulation", async () => {
    const { registry } = harness();
    registry.register(fake());
    const ac = new AbortController();
    ac.abort();
    await expect(registry.search("travelpayouts", q, { signal: ac.signal })).rejects.toMatchObject({ code: "aborted" });
  });
});
