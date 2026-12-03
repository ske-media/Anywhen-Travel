/** Feature flags par phase (SPEC.md §4). Tout ce qui dépasse la phase en cours est désactivé. */
export const FLAGS = {
  naturalLanguageSearch: false, // phase 2
  exploreGlobe: false, // phase 2
  liveVerification: false, // phase 2
  alerts: false, // phase 2
  billing: false, // phase 2
  businessModule: false, // phase 3
  seatsAero: false, // phase 3
  errorFares: false, // phase 4
  english: false, // phase 4
  /** L08 et L11 restent coupés tant qu'aucune règle sourcée n'est en base (§20.4). */
  officialStopovers: false,
  fifthFreedom: false,
} as const;
export type FlagName = keyof typeof FLAGS;
