import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { MemoryUsageSink, ProviderRegistry } from "./registry";
import { planTravelpayoutsRequest, toChfCents, TravelpayoutsProvider } from "./travelpayouts";
import { ProviderError } from "./types";
import type { FareQuery } from "./types";

/** Réponses écrites à la main d'après la doc (voir fixtures/travelpayouts-raw/README.md). */
const raw = (name: string) => readFileSync(new URL(`../../../fixtures/travelpayouts-raw/${name}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-03T10:00:00Z");
const FX = { EUR: 0.92, USD: 0.85 };
const json = (body: string, init: ResponseInit = {}) => new Response(body, { status: 200, headers: { "Content-Type": "application/json" }, ...init });

function setup(responder: (url: URL, init: RequestInit) => Response | Promise<Response>, extra: Partial<ConstructorParameters<typeof TravelpayoutsProvider>[0]> = {}) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    return responder(url, init);
  }) as unknown as typeof fetch;
  const provider = new TravelpayoutsProvider({ token: "jeton-de-test", fx: FX, fetchImpl, now: () => NOW, ...extra });
  return { provider, calls };
}

const rt: FareQuery = { origin: "GVA", destination: "BKK", departMonth: "2027-03", oneWay: false, cabin: "economy", adults: 1, currency: "CHF", market: "ch" };

describe("planTravelpayoutsRequest", () => {
  it("économie → prices_for_dates, par mois", () => {
    expect(planTravelpayoutsRequest(rt)).toEqual({
      endpoint: "prices_for_dates",
      params: { origin: "GVA", destination: "BKK", currency: "chf", market: "ch", limit: "1000", page: "1", one_way: "false", sorting: "price", unique: "false", direct: "false", departure_at: "2027-03" },
    });
  });
  it("jour précis et retour", () => {
    const p = planTravelpayoutsRequest({ ...rt, departMonth: undefined, departDate: "2027-03-14", returnDate: "2027-03-28" })!;
    expect(p.params.departure_at).toBe("2027-03-14");
    expect(p.params.return_at).toBe("2027-03-28");
  });
  it("business → get_latest_prices avec trip_class=1", () => {
    const p = planTravelpayoutsRequest({ ...rt, cabin: "business" })!;
    expect(p.endpoint).toBe("get_latest_prices");
    expect(p.params).toMatchObject({ trip_class: "1", period_type: "month", beginning_of_period: "2027-03-01", one_way: "false" });
  });
  it("first → trip_class=2 ; premium économie non couverte", () => {
    expect(planTravelpayoutsRequest({ ...rt, cabin: "first" })!.params.trip_class).toBe("2");
    expect(planTravelpayoutsRequest({ ...rt, cabin: "premium" })).toBeNull();
  });
});

describe("toChfCents", () => {
  it("convertit au taux fourni, CHF sans table", () => {
    expect(toChfCents(41, "eur", FX)).toBe(3772);
    expect(toChfCents(612, "CHF", {})).toBe(61200);
  });
  it("refuse une devise sans taux plutôt que d'inventer un prix", () => {
    expect(() => toChfCents(10, "THB", FX)).toThrow(ProviderError);
  });
});

describe("TravelpayoutsProvider", () => {
  it("est un fournisseur cache gratuit", () => {
    const { provider } = setup(() => json("{}"));
    expect([provider.id, provider.kind, provider.costPerCallMicroChf]).toEqual(["travelpayouts", "cache", 0]);
  });

  it("normalise prices_for_dates (AR, CHF) et ignore les lignes invalides", async () => {
    const { provider, calls } = setup(() => json(raw("prices_for_dates.GVA-BKK.rt.json")), { marker: "12345" });
    const fares = await provider.search(rt);
    expect(fares).toHaveLength(3);
    expect(fares[0]).toEqual({
      origin: "GVA",
      destination: "BKK",
      departDate: "2027-03-14",
      returnDate: "2027-03-28",
      cabin: "economy",
      carriers: ["QR"],
      stops: 1,
      durationMin: 905,
      departTime: "15:35",
      priceCents: 61200,
      origPrice: 612,
      origCurrency: "CHF",
      market: "ch",
      source: "travelpayouts",
      sourceRef: expect.stringContaining("/search/GVA1403BKK28031?t="),
      deepLink: expect.stringMatching(/^https:\/\/www\.aviasales\.com\/search\/GVA1403BKK28031\?.*marker=12345/),
      observedAt: "2026-12-03T10:00:00.000Z",
    });
    expect(fares[1]!.priceCents).toBe(65550);
    expect(fares[2]!.destination).toBe("DMK"); // l'aéroport réel prime sur le code ville
    const { url, init } = calls[0]!;
    expect(url.origin + url.pathname).toBe("https://api.travelpayouts.com/aviasales/v3/prices_for_dates");
    expect(url.searchParams.get("token")).toBeNull(); // le jeton ne voyage jamais dans l'URL
    expect((init.headers as Record<string, string>)["X-Access-Token"]).toBe("jeton-de-test");
  });

  it("aller simple en EUR : conversion en centimes CHF, prix d'origine conservé, × adultes", async () => {
    const { provider } = setup(() => json(raw("prices_for_dates.GVA-LON.ow.json")));
    const fares = await provider.search({ origin: "GVA", destination: "LON", departDate: "2027-02-09", oneWay: true, cabin: "economy", adults: 2, currency: "EUR" });
    expect(fares.map((f) => [f.destination, f.priceCents, f.origPrice, f.origCurrency, f.returnDate, f.durationMin])).toEqual([
      ["LGW", 7544, 82, "EUR", undefined, 100],
      ["LHR", 17848, 194, "EUR", undefined, 105],
    ]);
  });

  it("business : get_latest_prices, filtre trip_class, date d'observation = found_at", async () => {
    const { provider, calls } = setup(() => json(raw("get_latest_prices.GVA-BKK.business.json")));
    const fares = await provider.search({ ...rt, cabin: "business" });
    expect(calls[0]!.url.pathname).toBe("/aviasales/v3/get_latest_prices");
    expect(fares.map((f) => [f.cabin, f.priceCents, f.observedAt.slice(0, 10)])).toEqual([
      ["business", 248000, "2026-12-02"],
      ["business", 271000, "2026-12-01"],
    ]);
  });

  it("premium économie : aucun appel", async () => {
    const { provider, calls } = setup(() => json("{}"));
    expect(await provider.search({ ...rt, cabin: "premium" })).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("grouped_prices : objet indexé par date", async () => {
    const { provider, calls } = setup(() => json(raw("grouped_prices.GVA-BKK.json")));
    const fares = await provider.groupedPrices({ ...rt, destination: "BKK" });
    expect(calls[0]!.url.searchParams.get("group_by")).toBe("departure_at");
    expect(fares.map((f) => [f.departDate, f.priceCents])).toEqual([
      ["2027-03-14", 61200],
      ["2027-03-15", 70100],
    ]);
  });

  it("HTTP 429 → rate_limited", async () => {
    const { provider } = setup(() => new Response("Too Many Requests", { status: 429, headers: { "Retry-After": "30", "X-Rate-Limit-Remaining": "0" } }));
    await expect(provider.search(rt)).rejects.toMatchObject({ code: "rate_limited", message: expect.stringContaining("Retry-After 30") });
  });

  it("HTTP 500, JSON illisible, success=false, erreur réseau → upstream", async () => {
    for (const responder of [
      () => new Response("oups", { status: 500 }),
      () => new Response("<html>", { status: 200 }),
      () => json(raw("error.json")),
      () => Promise.reject(new TypeError("fetch failed")),
    ]) {
      const { provider } = setup(responder);
      await expect(provider.search(rt)).rejects.toMatchObject({ code: "upstream" });
    }
  });

  it("le message d'erreur ne contient jamais le jeton", async () => {
    const { provider } = setup(() => new Response("non", { status: 401 }));
    const err: unknown = await provider.search(rt).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ProviderError);
    expect(String((err as Error).message)).not.toContain("jeton-de-test");
  });

  it("lenteur : délai dépassé → upstream", async () => {
    const { provider } = setup((_url, init) => new Promise<Response>((_res, rej) => init.signal!.addEventListener("abort", () => rej(init.signal!.reason))), { timeoutMs: 20 });
    await expect(provider.search(rt)).rejects.toMatchObject({ code: "upstream", message: expect.stringContaining("délai dépassé") });
  });

  it("annulation par l'appelant → aborted", async () => {
    const ac = new AbortController();
    const { provider } = setup((_url, init) => new Promise<Response>((_res, rej) => init.signal!.addEventListener("abort", () => rej(init.signal!.reason))));
    const p = provider.search(rt, { signal: ac.signal });
    ac.abort();
    await expect(p).rejects.toMatchObject({ code: "aborted" });
  });

  it("devise sans taux → erreur, pas de prix inventé", async () => {
    const { provider } = setup(() => json(raw("prices_for_dates.GVA-LON.ow.json")));
    await expect(provider.search({ ...rt, destination: "LON", oneWay: true, currency: "GBP" })).rejects.toMatchObject({ code: "upstream" });
  });

  it("derrière le registre : nouvelle tentative après un 429, sans coût ni blocage ALLOW_LIVE_PROVIDERS", async () => {
    let n = 0;
    const { provider, calls } = setup(() => (++n === 1 ? new Response("", { status: 429 }) : json(raw("prices_for_dates.GVA-BKK.rt.json"))));
    const usage = new MemoryUsageSink();
    const registry = new ProviderRegistry({ usage, liveAllowed: false, dailyLiveBudgetChf: 0, sleep: async () => {} });
    registry.register(provider, { ratePerSec: 100, burst: 100 });
    const fares = await registry.search("travelpayouts", rt);
    expect(fares).toHaveLength(3);
    expect(calls).toHaveLength(2);
  });

  it("health : true si l'API répond, false sinon", async () => {
    expect(await setup(() => json('{"success":true,"data":[]}')).provider.health()).toBe(true);
    expect(await setup(() => new Response("", { status: 503 })).provider.health()).toBe(false);
  });
});
