/** §13.2 Plans et droits. Contrôle côté serveur uniquement. Prix indicatifs, à valider. */
export type Plan = "free" | "pro" | "business";

export interface Entitlements {
  liveVerificationsPerSearch: number;
  maxAlerts: number;
  alertFrequencies: readonly ("instant" | "daily" | "weekly")[];
  /** null = illimité (12 mois) */
  exploreMonths: number | null;
  longStopovers: boolean;
  selfTransfer: boolean;
  errorFares: boolean;
  businessModule: boolean;
  mixedCabin: boolean;
  exDepartures: boolean;
  fifthFreedom: boolean;
  seatsAero: boolean;
}

export const PLANS: Record<Plan, { priceMonthlyCents: number; priceYearlyCents: number; entitlements: Entitlements }> = {
  free: {
    priceMonthlyCents: 0,
    priceYearlyCents: 0,
    entitlements: {
      liveVerificationsPerSearch: 6,
      maxAlerts: 2,
      alertFrequencies: ["daily"],
      exploreMonths: 3,
      longStopovers: false,
      selfTransfer: false,
      errorFares: false,
      businessModule: false,
      mixedCabin: false,
      exDepartures: false,
      fifthFreedom: false,
      seatsAero: false,
    },
  },
  pro: {
    priceMonthlyCents: 700,
    priceYearlyCents: 5900,
    entitlements: {
      liveVerificationsPerSearch: 30,
      maxAlerts: 20,
      alertFrequencies: ["instant", "daily", "weekly"],
      exploreMonths: null,
      longStopovers: true,
      selfTransfer: true,
      errorFares: true,
      businessModule: false,
      mixedCabin: false,
      exDepartures: false,
      fifthFreedom: false,
      seatsAero: false,
    },
  },
  business: {
    priceMonthlyCents: 1700,
    priceYearlyCents: 14900,
    entitlements: {
      liveVerificationsPerSearch: 40,
      maxAlerts: 20,
      alertFrequencies: ["instant", "daily", "weekly"],
      exploreMonths: null,
      longStopovers: true,
      selfTransfer: true,
      errorFares: true,
      businessModule: true,
      mixedCabin: true,
      exDepartures: true,
      fifthFreedom: true,
      seatsAero: true,
    },
  },
};

export const TRIAL_DAYS = 7;

export function isPlan(value: unknown): value is Plan {
  return value === "free" || value === "pro" || value === "business";
}

/** Plan inconnu ou absent → droits Free. */
export function entitlementsFor(plan: string | null | undefined): Entitlements {
  return PLANS[isPlan(plan) ? plan : "free"].entitlements;
}
