import pino from "pino";

/** Logs JSON structurés (SPEC.md §16). `searchId` sert d'identifiant de corrélation quand il existe. */
export function createLogger(level = "info") {
  return pino({ level, base: { service: "worker" }, timestamp: pino.stdTimeFunctions.isoTime });
}
export type Logger = ReturnType<typeof createLogger>;
