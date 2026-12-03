import type { Cabin, FareSource } from "@anywhen/contracts";

export type { Cabin, FareSource };

/** SPEC.md §7.2 */
export interface FareQuery {
  origin: string; // IATA aéroport ou ville
  destination?: string; // absent = exploration
  departDate?: string; // YYYY-MM-DD
  departMonth?: string; // YYYY-MM (requêtes calendrier)
  returnDate?: string;
  oneWay: boolean;
  cabin: Cabin;
  adults: number;
  currency: string; // 'CHF'
  market?: string; // 'ch', 'fr'…
}

export interface Segment {
  from: string;
  to: string;
  depart: string; // ISO local
  arrive: string;
  carrier: string;
  flightNo?: string;
  aircraft?: string;
  cabin?: Cabin;
  durationMin?: number;
}

export interface NormalizedFare {
  origin: string;
  destination: string;
  departDate: string;
  returnDate?: string;
  cabin: Cabin;
  carriers: string[];
  stops: number;
  durationMin?: number;
  departTime?: string;
  arriveTime?: string;
  segments?: Segment[];
  priceCents: number; // converti en CHF
  origPrice: number;
  origCurrency: string;
  baggageIncluded?: boolean;
  market?: string;
  source: FareSource;
  sourceRef?: string;
  observedAt: string;
  deepLink?: string; // lien affilié prêt à l'emploi si disponible
}

export interface CallContext {
  searchId?: string;
  signal?: AbortSignal;
}

export type ProviderKind = "cache" | "live" | "award";

export interface FareProvider {
  id: FareSource;
  kind: ProviderKind;
  costPerCallMicroChf: number; // pour le budget
  search(q: FareQuery, ctx: CallContext): Promise<NormalizedFare[]>;
  health(): Promise<boolean>;
}

/** Comptabilité du budget API (table provider_usage). Injectée : le registre ne fait aucune I/O lui-même. */
export interface UsageSink {
  /** Ajoute des appels et un coût au compteur du jour (YYYY-MM-DD, Europe/Zurich). */
  record(entry: { day: string; provider: string; calls: number; costMicroChf: number }): Promise<void>;
  /** Coût total déjà dépensé ce jour-là par les fournisseurs payants, en micro-CHF. */
  spentMicroChf(day: string): Promise<number>;
}

export type ProviderErrorCode =
  | "unknown_provider"
  | "live_not_allowed"
  | "budget_exceeded"
  | "circuit_open"
  | "rate_limited"
  | "aborted"
  | "upstream";

export class ProviderError extends Error {
  constructor(
    public readonly code: ProviderErrorCode,
    public readonly provider: string,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ProviderError";
  }
}
