import { describe, expect, it } from "vitest";
import { EnvError, entitlementsFor, liveProvidersAllowed, parseWorkerEnv, PLANS } from "./index";

describe("parseWorkerEnv", () => {
  it("refuse de démarrer sans DATABASE_URL", () => {
    expect(() => parseWorkerEnv({})).toThrow(EnvError);
    expect(() => parseWorkerEnv({})).toThrow(/DATABASE_URL/);
  });
  it("applique les valeurs par défaut", () => {
    const env = parseWorkerEnv({ DATABASE_URL: "postgres://u:p@localhost:5432/db", SERPAPI_KEY: "" });
    expect(env.ALLOW_LIVE_PROVIDERS).toBe(false);
    expect(env.DAILY_LIVE_BUDGET_CHF).toBe(20);
    expect(env.SERPAPI_KEY).toBeUndefined();
  });
  it("rejette une URL qui n'est pas Postgres", () => {
    expect(() => parseWorkerEnv({ DATABASE_URL: "https://example.com" })).toThrow(EnvError);
  });
});

describe("liveProvidersAllowed", () => {
  it("interdit par défaut en dev et toujours en test", () => {
    expect(liveProvidersAllowed({ NODE_ENV: "development" })).toBe(false);
    expect(liveProvidersAllowed({ NODE_ENV: "test", ALLOW_LIVE_PROVIDERS: "true" })).toBe(false);
  });
  it("autorise en production ou avec le drapeau explicite", () => {
    expect(liveProvidersAllowed({ NODE_ENV: "production" })).toBe(true);
    expect(liveProvidersAllowed({ NODE_ENV: "development", ALLOW_LIVE_PROVIDERS: "true" })).toBe(true);
  });
});

describe("entitlements", () => {
  it("suit les budgets de vérification de la spec", () => {
    expect(entitlementsFor("free").liveVerificationsPerSearch).toBe(6);
    expect(entitlementsFor("pro").liveVerificationsPerSearch).toBe(30);
    expect(entitlementsFor("business").liveVerificationsPerSearch).toBe(40);
  });
  it("retombe sur Free pour un plan inconnu", () => {
    expect(entitlementsFor("gold")).toBe(PLANS.free.entitlements);
    expect(entitlementsFor(null).seatsAero).toBe(false);
  });
});
