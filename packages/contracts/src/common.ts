import { z } from "zod";

export const iata = z.string().regex(/^[A-Z0-9]{3}$/, "Code IATA à 3 caractères");
export const country = z.string().regex(/^[A-Z]{2}$/, "Code pays ISO à 2 lettres");
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format AAAA-MM-JJ");
export const isoDateTime = z.string().min(16);
export const cents = z.number().int();

export const cabinSchema = z.enum(["economy", "premium", "business", "first"]);
export type Cabin = z.infer<typeof cabinSchema>;

export const fareSourceSchema = z.enum(["travelpayouts", "serpapi", "seats_aero", "duffel", "manual"]);
export type FareSource = z.infer<typeof fareSourceSchema>;

export const groundModeSchema = z.enum(["train", "bus", "car", "shuttle"]);
export type GroundMode = z.infer<typeof groundModeSchema>;

export const destinationTagSchema = z.enum(["sun", "city", "nature", "beach", "snow", "culture", "diving"]);
export type DestinationTag = z.infer<typeof destinationTagSchema>;

export const LEVER_IDS = [
  "L01_flexDates",
  "L02_nearbyAirports",
  "L03_openJaw",
  "L04_splitOneWays",
  "L05_selfTransfer",
  "L06_virtualInterline",
  "L07_longStopover",
  "L08_officialStopover",
  "L09_positioningHubs",
  "L10_exDeparture",
  "L11_fifthFreedom",
  "L12_marketCurrency",
  "L13_errorFares",
] as const;
export const leverIdSchema = z.enum(LEVER_IDS);
export type LeverId = z.infer<typeof leverIdSchema>;

export const bagsSchema = z.object({
  cabin: z.number().int().min(0).max(2),
  checked: z.number().int().min(0).max(4),
});
export type Bags = z.infer<typeof bagsSchema>;
