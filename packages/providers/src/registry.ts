import { PROVIDER_REGISTRY } from "@anywhen/config";
import { ProviderError } from "./types";
import type { CallContext, FareProvider, FareQuery, NormalizedFare, UsageSink } from "./types";

export interface RateLimit {
  /** Jetons ajoutés par seconde. */
  ratePerSec: number;
  /** Capacité du seau. */
  burst: number;
}

export interface RegistryOptions {
  usage: UsageSink;
  /** true seulement en production ou avec ALLOW_LIVE_PROVIDERS=true (voir liveProvidersAllowed). */
  liveAllowed: boolean;
  dailyLiveBudgetChf: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  /** Attente maximale d'un jeton avant de refuser l'appel. */
  maxRateWaitMs?: number;
  maxAttempts?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
  breakerFailures?: number;
  breakerPauseMs?: number;
  timeZone?: string;
}

interface Entry {
  provider: FareProvider;
  limit: RateLimit;
  tokens: number;
  refilledAt: number;
  consecutiveFailures: number;
  openUntil: number;
}

const DEFAULT_LIMIT: RateLimit = { ratePerSec: 5, burst: 5 };

/**
 * Point d'entrée unique vers les fournisseurs (SPEC.md §7.2) :
 * limite de débit (token bucket), tentatives avec backoff exponentiel + jitter,
 * coupe-circuit, comptabilité dans provider_usage et refus quand le budget du jour est dépassé.
 */
export class ProviderRegistry {
  private readonly entries = new Map<string, Entry>();
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly random: () => number;
  private readonly o: Required<
    Pick<
      RegistryOptions,
      "maxRateWaitMs" | "maxAttempts" | "backoffBaseMs" | "backoffMaxMs" | "breakerFailures" | "breakerPauseMs" | "timeZone"
    >
  >;

  constructor(private readonly options: RegistryOptions) {
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.random = options.random ?? Math.random;
    this.o = {
      maxRateWaitMs: options.maxRateWaitMs ?? 10_000,
      maxAttempts: options.maxAttempts ?? PROVIDER_REGISTRY.maxAttempts,
      backoffBaseMs: options.backoffBaseMs ?? PROVIDER_REGISTRY.backoffBaseMs,
      backoffMaxMs: options.backoffMaxMs ?? PROVIDER_REGISTRY.backoffMaxMs,
      breakerFailures: options.breakerFailures ?? PROVIDER_REGISTRY.breakerFailures,
      breakerPauseMs: options.breakerPauseMs ?? PROVIDER_REGISTRY.breakerPauseMs,
      timeZone: options.timeZone ?? "Europe/Zurich",
    };
  }

  register(provider: FareProvider, limit: RateLimit = DEFAULT_LIMIT): this {
    this.entries.set(provider.id, {
      provider,
      limit,
      tokens: limit.burst,
      refilledAt: this.now(),
      consecutiveFailures: 0,
      openUntil: 0,
    });
    return this;
  }

  get(id: string): FareProvider | undefined {
    return this.entries.get(id)?.provider;
  }

  list(): FareProvider[] {
    return [...this.entries.values()].map((e) => e.provider);
  }

  isCircuitOpen(id: string): boolean {
    const e = this.entries.get(id);
    return !!e && e.openUntil > this.now();
  }

  /** Jour comptable au fuseau du registre (YYYY-MM-DD). */
  day(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: this.o.timeZone }).format(new Date(this.now()));
  }

  async search(id: string, q: FareQuery, ctx: CallContext = {}): Promise<NormalizedFare[]> {
    const e = this.entries.get(id);
    if (!e) throw new ProviderError("unknown_provider", id, `Fournisseur inconnu : ${id}`);
    const { provider } = e;

    if (provider.kind !== "cache" && !this.options.liveAllowed) {
      throw new ProviderError(
        "live_not_allowed",
        id,
        `Appels ${provider.kind} interdits hors production (ALLOW_LIVE_PROVIDERS=false)`,
      );
    }

    let lastError: unknown;
    for (let attempt = 1; attempt <= this.o.maxAttempts; attempt++) {
      if (ctx.signal?.aborted) throw new ProviderError("aborted", id, "Appel annulé");
      if (e.openUntil > this.now()) {
        throw new ProviderError("circuit_open", id, `Coupe-circuit ouvert pour ${id}`, { cause: lastError });
      }
      await this.checkBudget(provider);
      await this.takeToken(e);

      try {
        const fares = await provider.search(q, ctx);
        await this.recordCall(provider);
        e.consecutiveFailures = 0;
        return fares;
      } catch (err) {
        lastError = err;
        // Un appel échoué est quand même compté : la plupart des API le facturent.
        await this.recordCall(provider);
        e.consecutiveFailures += 1;
        if (e.consecutiveFailures >= this.o.breakerFailures) {
          e.openUntil = this.now() + this.o.breakerPauseMs;
          e.consecutiveFailures = 0;
        }
        if (attempt < this.o.maxAttempts && e.openUntil <= this.now()) {
          const exp = Math.min(this.o.backoffMaxMs, this.o.backoffBaseMs * 2 ** (attempt - 1));
          await this.sleep(Math.round(exp / 2 + this.random() * (exp / 2)));
        }
      }
    }
    throw new ProviderError("upstream", id, `Échec de ${id} après ${this.o.maxAttempts} tentatives`, {
      cause: lastError,
    });
  }

  private async checkBudget(provider: FareProvider): Promise<void> {
    if (provider.costPerCallMicroChf <= 0) return;
    const spent = await this.options.usage.spentMicroChf(this.day());
    const budget = Math.round(this.options.dailyLiveBudgetChf * 1_000_000);
    if (spent + provider.costPerCallMicroChf > budget) {
      throw new ProviderError(
        "budget_exceeded",
        provider.id,
        `Budget journalier dépassé (${(spent / 1e6).toFixed(2)} / ${this.options.dailyLiveBudgetChf} CHF)`,
      );
    }
  }

  private async recordCall(provider: FareProvider): Promise<void> {
    await this.options.usage.record({
      day: this.day(),
      provider: provider.id,
      calls: 1,
      costMicroChf: provider.costPerCallMicroChf,
    });
  }

  private refill(e: Entry): void {
    const now = this.now();
    const elapsed = Math.max(0, now - e.refilledAt) / 1000;
    e.tokens = Math.min(e.limit.burst, e.tokens + elapsed * e.limit.ratePerSec);
    e.refilledAt = now;
  }

  private async takeToken(e: Entry): Promise<void> {
    let waited = 0;
    for (;;) {
      this.refill(e);
      if (e.tokens >= 1) {
        e.tokens -= 1;
        return;
      }
      const waitMs = Math.ceil(((1 - e.tokens) / e.limit.ratePerSec) * 1000);
      if (waited + waitMs > this.o.maxRateWaitMs) {
        throw new ProviderError("rate_limited", e.provider.id, `Limite de débit atteinte pour ${e.provider.id}`);
      }
      waited += waitMs;
      await this.sleep(waitMs);
    }
  }
}

/** UsageSink en mémoire, pour les tests et le dev sans base. */
export class MemoryUsageSink implements UsageSink {
  readonly rows = new Map<string, { calls: number; costMicroChf: number }>();
  async record(entry: { day: string; provider: string; calls: number; costMicroChf: number }): Promise<void> {
    const key = `${entry.day}|${entry.provider}`;
    const row = this.rows.get(key) ?? { calls: 0, costMicroChf: 0 };
    row.calls += entry.calls;
    row.costMicroChf += entry.costMicroChf;
    this.rows.set(key, row);
  }
  async spentMicroChf(day: string): Promise<number> {
    let total = 0;
    for (const [key, row] of this.rows) if (key.startsWith(`${day}|`)) total += row.costMicroChf;
    return total;
  }
  calls(day: string, provider: string): number {
    return this.rows.get(`${day}|${provider}`)?.calls ?? 0;
  }
}
