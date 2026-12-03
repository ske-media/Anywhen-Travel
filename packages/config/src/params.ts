/**
 * Tous les réglages marqués [PARAMÈTRE] dans SPEC.md.
 * Les montants sont en centimes de CHF sauf mention contraire.
 */

/** §7.1 Fraîcheur et confiance */
export const FRESHNESS = {
  hot: { ttlMin: 45, conf0: 0.95, tauHours: 1 },
  warm: { ttlMin: 48 * 60, conf0: 0.7, tauHours: 12 },
  warmAward: { ttlMin: 24 * 60, conf0: 0.6, tauHours: 12 },
  cold: { ttlMin: null, conf0: 0.3, tauHours: null },
} as const;
export type FreshnessTier = keyof typeof FRESHNESS;

export const CONFIDENCE_LEVELS = { high: 0.8, medium: 0.5 } as const;

/** §9.5 Règles de correspondance (minutes) */
export const CONNECTIONS = {
  sameTicketDefaultMin: 60,
  selfTransferCabinBagMin: 180,
  selfTransferCheckedBagMin: 240,
  lateArrivalAfterHour: 20,
  lateArrivalExtraMin: 60,
  airportChangeExtraMin: 180,
  longHaulToSeparateExtraMin: 60,
  /** Un vol est « long-courrier » au-delà de cette durée. */
  longHaulMinDurationMin: 360,
  overnightFromHour: 23,
  overnightToHour: 6,
} as const;

/** §9.6 Coût total réel */
export const COST = {
  riskPerSeparateTicketCents: 6000,
  riskPerMinuteUnderMarginCents: 50,
  riskMarginMin: 240,
  stopoverBonusPerNightCents: 2500,
  /** Forfait bagage en soute par segment low-cost quand il n'est pas inclus (défaut si compagnie absente de baggage_fees). */
  defaultCheckedBagFeeCents: 4500,
} as const;

/** §9.7 Deal Score */
export const DEAL_SCORE = {
  minSamplesPerLevel: 30,
  fullConfidenceSamples: 200,
  labels: { exceptional: 90, veryGood: 75, good: 60 },
  /** Bornes hautes (exclusives) des tranches de délai, en jours avant départ : 0-13, 14-44, 45-89, 90-179, 180+. */
  leadBucketUpperDays: [14, 45, 90, 180],
} as const;

/** §9.3, §9.4, §9.9, §9.10, §9.11 Moteur */
export const ENGINE = {
  detourMaxRatio: 0.4,
  openJawMaxKm: 600,
  smartHubMinDiscount: 0.2,
  errorFareP05Factor: 0.6,
  maxExpansions: 200_000,
  candidatesK: 200,
  beamWidth: 64,
  exploreMaxFlightEdges: 4,
  mmrLambda: 0.7,
  mmrDateWindowDays: 2,
  displayedResults: 50,
  verifyCandidates: 20,
  referenceDateWindowDays: 3,
  snapshotReloadMin: 15,
  priceChangedThreshold: 0.1,
  streamMaxSeconds: 25,
  targetKnownSearchMs: 400,
  /** α de §9.9 : poids de la durée dans la priorité de la file (centimes par minute). */
  durationWeightCentsPerMin: 1,
  /** §9.10 : part du Deal Score pondéré dans la pertinence ; le reste va au rang de prix. */
  rankDealWeight: 0.6,
} as const;

/** §9.12 Business */
export const BUSINESS = {
  mixedCabinAboveHours: 5,
  accessibleRatio: 2.5,
  comfortPoints: { lieFlat: 40, directAisle: 20, door: 10, wifi: 10, recentCabin: 10, extensions: 10 },
  recentCabinMaxAgeYears: 5,
} as const;

/** §20.3 Estimations de trajets sol quand le prix est inconnu */
export const GROUND = {
  trainCentsPerKm: 25,
  busCentsPerKm: 25,
  shuttleCentsPerKm: 25,
  carCentsPerKm: 70,
  carParkingCents: 0,
  defaultMaxGroundMin: 300,
} as const;

/** §13.1, §2.2 Limites */
export const LIMITS = {
  anonymousSearchesPerDay: 3,
  bookRecheckAfterMin: 30,
  alertMaxDelayMin: 60,
} as const;

/** §14 Alertes */
export const ALERTS = {
  minImprovement: 0.05,
  maxNotificationsPerAlertPerDay: 3,
  evaluateEveryMin: 15,
} as const;

/** §8 Ingestion */
export const INGESTION = {
  topDestinations: 400,
  monthsAhead: 12,
  pruneAfterDays: 30,
  /** Cabines ingérées chaque nuit (§8). */
  cabins: ["economy", "business"],
  /** Marché Travelpayouts interrogé (§7.3). */
  market: "ch",
  /**
   * Débit Travelpayouts. La limite officielle n'a pas pu être relue (SPEC.md §21) :
   * 2 requêtes/s (120/min) reste sous toutes les valeurs citées (300 à 600/min).
   */
  travelpayoutsRatePerSec: 2,
  travelpayoutsBurst: 4,
  /** `ingest-demand` : fenêtre d'observation et nombre de routes rafraîchies par passage. */
  demandWindowDays: 7,
  demandTopRoutes: 40,
  /** Durée maximale d'un passage d'ingestion nocturne (01:00 → 05:00). */
  nightlyMaxMinutes: 240,
  partitionThresholdRows: 50_000_000,
} as const;

/** §7.2 ProviderRegistry */
export const PROVIDER_REGISTRY = {
  maxAttempts: 2,
  backoffBaseMs: 400,
  backoffMaxMs: 5_000,
  breakerFailures: 5,
  breakerPauseMs: 5 * 60_000,
  defaultDailyLiveBudgetChf: 20,
} as const;

/** §16 Cibles de performance */
export const PERF_TARGETS = {
  firstResultsP75Ms: 1500,
  firstResultsP95Ms: 3000,
  exploreReadMs: 300,
  verifyDoneMs: 20_000,
  landingLcpMs: 2000,
  liveCostPerSearchChf: 0.05,
} as const;

export const DEFAULTS = {
  currency: "CHF",
  locale: "fr",
  homeCluster: "gva",
} as const;
