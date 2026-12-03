import { z } from "zod";
import { PROVIDER_REGISTRY } from "./params";

const optional = z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional());
const bool = z.preprocess(
  (v) => (v === undefined || v === "" ? false : v === true || v === "true" || v === "1"),
  z.boolean(),
);

const sharedSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  ALLOW_LIVE_PROVIDERS: bool,
  DAILY_LIVE_BUDGET_CHF: z.coerce.number().nonnegative().default(PROVIDER_REGISTRY.defaultDailyLiveBudgetChf),
  // Fournisseurs (requis à partir de la phase qui les utilise)
  TRAVELPAYOUTS_TOKEN: optional,
  TRAVELPAYOUTS_MARKER: optional,
  SERPAPI_KEY: optional,
  SEATS_AERO_CLIENT_ID: optional,
  SEATS_AERO_CLIENT_SECRET: optional,
  DUFFEL_TOKEN: optional,
  ANTHROPIC_API_KEY: optional,
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
  VAPID_PUBLIC_KEY: optional,
  VAPID_PRIVATE_KEY: optional,
  TELEGRAM_BOT_TOKEN: optional,
  SENTRY_DSN: optional,
  TOKEN_ENCRYPTION_KEY: optional,
});

export const workerEnvSchema = sharedSchema.extend({
  DATABASE_URL: z
    .string({ error: "DATABASE_URL est requis (connexion directe Postgres pour pg-boss)" })
    .regex(/^postgres(ql)?:\/\//, "DATABASE_URL doit commencer par postgres:// ou postgresql://"),
  SUPABASE_SERVICE_ROLE_KEY: optional,
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
});
export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export class EnvError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Configuration invalide :\n${issues.map((i) => `  - ${i}`).join("\n")}`);
    this.name = "EnvError";
  }
}

/** Valide l'environnement du worker. Lève EnvError (message lisible) si une variable requise manque. */
export function parseWorkerEnv(env: Record<string, string | undefined>): WorkerEnv {
  const parsed = workerEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new EnvError(parsed.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`));
  }
  return parsed.data;
}

/**
 * Les fournisseurs payants (SerpApi, seats.aero, Duffel) ne sont appelés
 * qu'en production ou avec ALLOW_LIVE_PROVIDERS=true. Jamais en test.
 */
export function liveProvidersAllowed(env: { NODE_ENV?: string; ALLOW_LIVE_PROVIDERS?: string | boolean }): boolean {
  if (env.NODE_ENV === "test") return false;
  const flag = env.ALLOW_LIVE_PROVIDERS;
  return env.NODE_ENV === "production" || flag === true || flag === "true" || flag === "1";
}
