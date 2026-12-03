import { z } from "zod";
import { bagsSchema, cabinSchema, cents, country, destinationTagSchema, iata, isoDate, leverIdSchema } from "./common";

/** SPEC.md §9.1 */
export const searchConstraintsSchema = z
  .object({
    mode: z.enum(["known", "explore", "stopover"]),
    origins: z.object({
      cluster: z.string().min(1).optional(),
      airports: z.array(iata).optional(),
      includeNearby: z.boolean(),
      maxGroundMin: z.number().int().min(0).max(24 * 60),
    }),
    destinations: z
      .object({
        cities: z.array(iata).optional(),
        airports: z.array(iata).optional(),
        countries: z.array(country).optional(),
        regions: z.array(z.string().min(1)).optional(),
        includeNearby: z.boolean(),
      })
      .optional(),
    dates: z.object({
      departFrom: isoDate,
      departTo: isoDate,
      stayMinDays: z.number().int().min(0).optional(),
      stayMaxDays: z.number().int().min(0).optional(),
      weekdaysOnly: z.array(z.number().int().min(0).max(6)).optional(),
      returnLatest: isoDate.optional(),
    }),
    travelers: z.object({
      adults: z.number().int().min(1).max(9),
      children: z.number().int().min(0).max(8).optional(),
    }),
    cabin: cabinSchema,
    mixedCabin: z.object({ enabled: z.boolean(), premiumAboveHours: z.number().positive() }).optional(),
    budget: z.object({ maxTotalCents: cents.positive().optional(), perPerson: z.boolean() }).optional(),
    stopovers: z.object({
      maxLong: z.union([z.literal(0), z.literal(1), z.literal(2)]),
      minNights: z.number().int().min(1).max(7),
      maxNights: z.number().int().min(1).max(7),
      countStayCost: z.boolean(),
    }),
    allowSelfTransfer: z.boolean(),
    maxStopsPerDirection: z.number().int().min(0).max(3),
    maxTravelHoursPerDirection: z.number().positive().optional(),
    bags: bagsSchema,
    tags: z.array(destinationTagSchema).optional(),
    nationalities: z.array(country),
    prefs: z.object({
      avoidOvernightAirport: z.boolean(),
      avoidLowCostWithoutBag: z.boolean(),
      likesStopovers: z.boolean(),
    }),
    levers: z.partialRecord(leverIdSchema, z.boolean()).optional(),
  })
  .superRefine((c, ctx) => {
    if (c.dates.departFrom > c.dates.departTo) {
      ctx.addIssue({ code: "custom", path: ["dates", "departTo"], message: "departTo doit être après departFrom" });
    }
    if (
      c.dates.stayMinDays !== undefined &&
      c.dates.stayMaxDays !== undefined &&
      c.dates.stayMinDays > c.dates.stayMaxDays
    ) {
      ctx.addIssue({ code: "custom", path: ["dates", "stayMaxDays"], message: "stayMaxDays doit être ≥ stayMinDays" });
    }
    if (c.stopovers.minNights > c.stopovers.maxNights) {
      ctx.addIssue({ code: "custom", path: ["stopovers", "maxNights"], message: "maxNights doit être ≥ minNights" });
    }
    if (c.mode !== "explore" && !c.destinations) {
      ctx.addIssue({ code: "custom", path: ["destinations"], message: "Destination requise hors mode explore" });
    }
    if (!c.origins.cluster && !c.origins.airports?.length) {
      ctx.addIssue({ code: "custom", path: ["origins"], message: "Un cluster ou au moins un aéroport d'origine est requis" });
    }
  });
export type SearchConstraints = z.infer<typeof searchConstraintsSchema>;
