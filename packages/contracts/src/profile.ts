import { z } from "zod";
import { bagsSchema, country, groundModeSchema, iata } from "./common";

export const loyaltyEntrySchema = z.object({
  program: z.string().min(1).max(60),
  tier: z.string().max(40).optional(),
  miles: z.number().int().min(0).optional(),
});

export const profilePrefsSchema = z
  .object({
    avoid_overnight_airport: z.boolean().optional(),
    avoid_low_cost_without_bag: z.boolean().optional(),
    likes_stopovers: z.boolean().optional(),
    onboarded: z.boolean().optional(),
  })
  .loose();

export const planSchema = z.enum(["free", "pro", "business"]);

/** Ligne de la table `profiles` (SPEC.md §6.3), en snake_case comme en base. */
export const profileSchema = z.object({
  user_id: z.string().uuid(),
  display_name: z.string().max(80).nullable(),
  locale: z.enum(["fr", "en"]),
  currency: z.string().length(3),
  home_cluster: z.string().nullable(),
  extra_origins: z.array(iata),
  max_ground_min: z.number().int().min(0).max(24 * 60),
  ground_modes: z.array(groundModeSchema),
  bags: bagsSchema,
  nationalities: z.array(country),
  loyalty: z.array(loyaltyEntrySchema),
  prefs: profilePrefsSchema,
  plan: planSchema,
  stripe_customer_id: z.string().nullable(),
  created_at: z.string(),
});
export type Profile = z.infer<typeof profileSchema>;

/** Champs que l'utilisateur peut modifier (PATCH /api/me). Jamais `plan` ni `stripe_customer_id`. */
export const profileUpdateSchema = profileSchema
  .pick({
    display_name: true,
    locale: true,
    currency: true,
    home_cluster: true,
    extra_origins: true,
    max_ground_min: true,
    ground_modes: true,
    bags: true,
    nationalities: true,
    loyalty: true,
    prefs: true,
  })
  .partial()
  .strict();
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
