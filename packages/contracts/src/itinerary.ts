import { z } from "zod";
import { cabinSchema, cents, country, groundModeSchema, iata, isoDateTime, leverIdSchema } from "./common";

/** SPEC.md §9.2 */
export const flightLegSchema = z.object({
  kind: z.literal("flight"),
  fareQuoteId: z.number().int().optional(),
  from: iata,
  to: iata,
  depart: isoDateTime,
  arrive: isoDateTime,
  carrier: z.string().min(2).max(3),
  flightNo: z.string().optional(),
  cabin: cabinSchema,
  aircraft: z.string().optional(),
  /** Escales de ce vol quand la quote ne détaille pas les segments (un seul leg, « 1 escale »). */
  stops: z.number().int().min(0).optional(),
});
export const groundLegSchema = z.object({
  kind: z.literal("ground"),
  from: iata,
  to: iata,
  mode: groundModeSchema,
  durationMin: z.number().int().positive(),
  priceCents: cents.min(0),
  /** true quand le prix vient de l'estimation au km (§20.3) */
  priceEstimated: z.boolean().optional(),
});
export const stayLegSchema = z.object({
  kind: z.literal("stay"),
  city: iata,
  nights: z.number().int().min(1),
  estCostCents: cents.min(0),
  isOfficialStopover: z.boolean(),
});
export const legSchema = z.discriminatedUnion("kind", [flightLegSchema, groundLegSchema, stayLegSchema]);
export type Leg = z.infer<typeof legSchema>;
export type FlightLeg = z.infer<typeof flightLegSchema>;

/** Un billet = segments vendus ensemble (protégés en cas de retard). */
export const ticketSchema = z.object({
  id: z.string(),
  /** Index dans `legs` des segments de vol couverts par ce billet. */
  legIndexes: z.array(z.number().int().min(0)).min(1),
  priceCents: cents.min(0),
  origPrice: z.number().min(0),
  origCurrency: z.string().length(3),
  carriers: z.array(z.string()),
  source: z.string(),
  market: z.string().optional(),
  baggageIncluded: z.boolean().nullable().optional(),
  observedAt: isoDateTime,
  verified: z.boolean(),
  deepLink: z.string().url().optional(),
});
export type Ticket = z.infer<typeof ticketSchema>;

/** SPEC.md §9.6 */
export const costBreakdownSchema = z.object({
  ticketsCents: cents,
  bagsCents: cents,
  groundCents: cents,
  forcedNightsCents: cents,
  riskPenaltyCents: cents,
  stopoverBonusCents: cents,
  stopoverStayCents: cents,
  totalCents: cents,
  currency: z.string().length(3),
});
export type CostBreakdown = z.infer<typeof costBreakdownSchema>;

export const leverAppliedSchema = z.object({
  id: leverIdSchema,
  savingCents: cents,
  detail: z.string().optional(),
  /** Détail structuré pour l'interface (codes aéroport, minutes de trajet sol…). */
  data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

/** Référence §9.8 de cet itinéraire : meilleur billet sans levier depuis l'aéroport principal, mêmes dates ± 3 jours. */
export const itineraryReferenceSchema = z.object({
  totalCents: cents,
  origin: iata,
  destination: iata,
  basis: z.enum(["quote", "history"]),
  departDate: z.string().optional(),
  returnDate: z.string().nullable().optional(),
});

export const itinerarySchema = z.object({
  id: z.string().min(1),
  legs: z.array(legSchema).min(1),
  tickets: z.array(ticketSchema),
  directions: z.object({ outbound: z.array(legSchema), inbound: z.array(legSchema).optional() }),
  cost: costBreakdownSchema,
  durationMin: z.object({ outbound: z.number().int().min(0), inbound: z.number().int().min(0).optional() }),
  dealScore: z.number().int().min(0).max(100).nullable(),
  dealConfidence: z.number().min(0).max(1),
  levers: z.array(leverAppliedSchema),
  risk: z.object({
    selfTransfer: z.boolean(),
    minConnectionMin: z.number().int().min(0),
    overnightAirport: z.boolean(),
    score: z.number().min(0),
  }),
  comfort: z.object({ score: z.number().min(0).max(100), lieFlatHours: z.number().min(0) }).optional(),
  cabinComparison: z
    .object({
      economy: cents.optional(),
      premium: cents.optional(),
      business: cents.optional(),
      ratioBusinessEco: z.number().positive().optional(),
    })
    .optional(),
  freshness: z.object({
    oldestObservedAt: isoDateTime,
    verified: z.boolean(),
    confidence: z.number().min(0).max(1),
  }),
  visas: z.array(z.object({ country, status: z.enum(["ok", "check", "required"]) })),
  explanation: z.array(z.string()),
  reference: itineraryReferenceSchema.optional(),
});
export type Itinerary = z.infer<typeof itinerarySchema>;

export const resultStatusSchema = z.enum(["cache", "verifying", "verified", "changed", "unavailable"]);
export type ResultStatus = z.infer<typeof resultStatusSchema>;

export const searchResultSchema = z.object({
  rank: z.number().int().min(0),
  itinerary: itinerarySchema,
  totalCents: cents,
  dealScore: z.number().int().min(0).max(100).nullable(),
  status: resultStatusSchema,
  previousTotalCents: cents.optional(),
});
export type SearchResult = z.infer<typeof searchResultSchema>;
