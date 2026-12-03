import type { Itinerary, SearchConstraints } from "@anywhen/contracts";

type Cabin = SearchConstraints["cabin"];

/**
 * Photo des données en base dont le moteur a besoin (SPEC §9.3).
 * Le moteur est pur : c'est l'appelant (Route Handler, worker) qui charge ce snapshot.
 */
export interface SnapshotQuote {
  id: number;
  origin: string;
  destination: string;
  /** YYYY-MM-DD */
  departDate: string;
  /** Présent = billet aller-retour (les deux sens vendus ensemble). Absent = aller simple. */
  returnDate?: string | null;
  cabin: Cabin;
  carriers: string[];
  stops: number;
  durationMin?: number | null;
  /** HH:MM (heure locale de l'aéroport de départ) */
  departTime?: string | null;
  arriveTime?: string | null;
  arriveDayOffset?: number | null;
  /** Prix en centimes de CHF, par adulte. */
  priceCents: number;
  origPrice: number;
  origCurrency: string;
  /** null = inconnu */
  baggageIncluded?: boolean | null;
  market?: string | null;
  source: string;
  sourceRef?: string | null;
  /** ISO 8601 */
  observedAt: string;
  verified: boolean;
  expiresAt: string;
}

export interface SnapshotAirport {
  iata: string;
  name: string;
  city: string;
  cityCode: string | null;
  country: string;
  region: string | null;
  lat: number;
  lon: number;
  timezone: string;
}

export interface SnapshotCluster {
  id: string;
  homeIata: string;
  airports: string[];
}

export interface SnapshotGroundLink {
  from: string;
  to: string;
  mode: "train" | "bus" | "car" | "shuttle";
  durationMin: number;
  /** null = inconnu : le moteur estime au km (§20.3) et marque `priceEstimated`. */
  priceCents: number | null;
}

/** Ligne de `fare_history` (§6.2, §9.7). */
export interface SnapshotHistoryRow {
  routeKey: string;
  routeLevel: 1 | 2 | 3;
  cabin: Cabin;
  /** Mois de départ 1-12 */
  month: number;
  leadBucket: number;
  tripType: "ow" | "rt";
  n: number;
  p05: number | null;
  p10: number | null;
  p25: number | null;
  p50: number | null;
  p75: number | null;
  minCents: number | null;
}

export interface GraphSnapshot {
  /** Instant de référence (ISO 8601) : âge des prix, délai avant départ. Jamais `Date.now()` dans le moteur. */
  now: string;
  quotes: SnapshotQuote[];
  airports: Record<string, SnapshotAirport>;
  clusters: Record<string, SnapshotCluster>;
  groundLinks: SnapshotGroundLink[];
  history: SnapshotHistoryRow[];
  /** Forfait bagage en soute par compagnie (centimes), table `baggage_fees`. */
  baggageFees: Record<string, { checkedFeeCents: number; cabinFeeCents: number }>;
}

/** Référence §9.8 : meilleur billet sans levier depuis l'aéroport principal. */
export interface SearchReference {
  totalCents: number;
  origin: string;
  destination: string;
  /** `quote` = billet réel trouvé ; `history` = repli sur le p50 historique. */
  basis: "quote" | "history";
  departDate?: string;
  returnDate?: string | null;
}

export interface SearchOutput {
  /** Classés (§9.10), 50 au maximum. */
  itineraries: Itinerary[];
  reference: SearchReference | null;
  stats: { quotesConsidered: number; candidates: number; expansions: number };
}
