import type { AirportSeed } from "./airports";
import { CLUSTER_AIRPORTS, CLUSTERS, GROUND_LINKS } from "./cluster";
import { DESTINATIONS, TAGS } from "./destinations";

export interface SeedStep {
  table: string;
  rows: Record<string, unknown>[];
  conflict: string[];
  /** Colonnes mises à jour en cas de conflit (toutes sauf la clé par défaut). */
  update?: string[];
}

/** Vérifie la cohérence du seed avant d'écrire quoi que ce soit. */
export function validateSeed(airports: AirportSeed[]): void {
  const iatas = new Set(airports.map((a) => a.iata));
  const cities = new Set(airports.map((a) => a.city_code));
  const missingCluster = CLUSTER_AIRPORTS.filter((c) => !iatas.has(c.iata)).map((c) => c.iata);
  if (missingCluster.length) throw new Error(`Aéroports du cluster absents d'OurAirports : ${missingCluster.join(", ")}`);
  const missingDest = DESTINATIONS.filter((d) => !cities.has(d.city_code)).map((d) => d.city_code);
  if (missingDest.length) throw new Error(`Destinations sans aéroport : ${missingDest.join(", ")}`);
  const codes = DESTINATIONS.map((d) => d.city_code);
  const dup = codes.filter((c, i) => codes.indexOf(c) !== i);
  if (dup.length) throw new Error(`Destinations en double : ${dup.join(", ")}`);
  for (const d of DESTINATIONS) {
    const badTag = d.tags.find((t) => !(TAGS as readonly string[]).includes(t));
    if (badTag) throw new Error(`Tag inconnu ${badTag} pour ${d.city_code}`);
    if (d.best_months.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) throw new Error(`Mois invalide pour ${d.city_code}`);
    const country = airports.find((a) => a.city_code === d.city_code)?.country;
    if (country !== d.country) throw new Error(`Pays incohérent pour ${d.city_code} : ${d.country} ≠ ${country}`);
  }
}

/**
 * Étapes du seed, dans l'ordre des clés étrangères.
 * `small` : seulement les aéroports utiles au cluster et aux destinations (base distante sans DATABASE_URL).
 * stopover_rules et fifth_freedom_routes restent vides : pas de règle sans source vérifiée (§20.4).
 */
export function buildPlan(airports: AirportSeed[], options: { small?: boolean } = {}): SeedStep[] {
  validateSeed(airports);
  const clusterIatas = new Set(CLUSTER_AIRPORTS.map((c) => c.iata));
  return [
    {
      table: "airports",
      rows: (options.small ? airports.filter((a) => clusterIatas.has(a.iata)) : airports) as unknown as Record<string, unknown>[],
      conflict: ["iata"],
    },
    { table: "clusters", rows: CLUSTERS, conflict: ["id"] },
    { table: "cluster_airports", rows: CLUSTER_AIRPORTS, conflict: ["cluster_id", "iata"] },
    {
      table: "ground_links",
      rows: GROUND_LINKS,
      conflict: ["from_code", "to_code", "mode"],
      // Ne jamais écraser un prix ou une durée corrigés à la main (source ≠ 'seed').
      update: [],
    },
    {
      table: "destinations_meta",
      rows: DESTINATIONS as unknown as Record<string, unknown>[],
      conflict: ["city_code"],
      update: ["country", "tags", "daily_cost_cents", "best_months"],
    },
  ];
}

const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Identifiant SQL invalide : ${s}`);
  return s;
};

/** Requête d'upsert paramétrée : un seul paramètre JSON par table. */
export function upsertSql(step: SeedStep): string {
  const first = step.rows[0];
  if (!first) return "";
  const cols = Object.keys(first).map(ident);
  const update = (step.update ?? cols.filter((c) => !step.conflict.includes(c))).map(ident);
  const action = update.length ? `do update set ${update.map((c) => `${c} = excluded.${c}`).join(", ")}` : "do nothing";
  return (
    `insert into public.${ident(step.table)} (${cols.join(", ")})\n` +
    `select ${cols.join(", ")} from jsonb_populate_recordset(null::public.${ident(step.table)}, $1::jsonb)\n` +
    `on conflict (${step.conflict.map(ident).join(", ")}) ${action}`
  );
}

/** Même chose en SQL autonome (pour l'éditeur SQL Supabase ou le connecteur). */
export function toSqlScript(plan: SeedStep[]): string {
  return plan
    .filter((s) => s.rows.length)
    .map((s) => upsertSql(s).replace("$1::jsonb", `'${JSON.stringify(s.rows).replace(/'/g, "''")}'::jsonb`) + ";")
    .join("\n\n");
}
