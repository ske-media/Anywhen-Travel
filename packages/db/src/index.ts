import pg from "pg";

export type { Database, Json, Tables, TablesInsert, TablesUpdate, Enums } from "./database.types";
export { Constants } from "./database.types";

export type Pool = pg.Pool;

/**
 * Pool Postgres direct (rôle propriétaire : contourne RLS). Réservé au worker, au seed et aux
 * Route Handlers serveur qui en ont besoin. Jamais côté client.
 */
export function createPool(databaseUrl: string, options: { max?: number; applicationName?: string } = {}): pg.Pool {
  // Les dates (type 1082) restent des chaînes AAAA-MM-JJ : pas de conversion en Date avec décalage de fuseau.
  const types = { getTypeParser: (oid: number, format?: "text" | "binary") => (oid === 1082 ? (v: string) => v : pg.types.getTypeParser(oid, format as "text")) };
  return new pg.Pool({
    connectionString: databaseUrl,
    max: options.max ?? 5,
    application_name: options.applicationName ?? "anywhen",
    types: types as pg.CustomTypesConfig,
  });
}
