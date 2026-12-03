/**
 * Génère src/database.types.ts au format de `supabase gen types typescript`, sans Docker,
 * à partir du schéma public d'un Postgres migré :
 *   DATABASE_URL=postgres://… pnpm --filter @anywhen/db gen:types
 * Sortie identique (tables, colonnes, relations, enums) à celle du connecteur Supabase
 * pour le schéma de la Phase 0 ; si la CLI Supabase est disponible, elle fait foi.
 */
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../src/database.types.ts");

const NUMBER = new Set(["int2", "int4", "int8", "float4", "float8", "numeric", "oid"]);
const STRING = new Set(["text", "varchar", "bpchar", "uuid", "date", "time", "timetz", "timestamp", "timestamptz", "name"]);

async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const enums = await client.query<{ typname: string; labels: string[] }>(`
    select t.typname, array_agg(e.enumlabel::text order by e.enumsortorder) as labels
    from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' group by t.typname order by t.typname`);
  const enumNames = new Set(enums.rows.map((e) => e.typname));
  const cols = await client.query<{ tbl: string; col: string; typ: string; elem: string | null; notnull: boolean; hasdef: boolean }>(`
    select c.relname as tbl, a.attname as col, t.typname as typ, et.typname as elem,
           a.attnotnull as notnull, (a.atthasdef or a.attidentity <> '') as hasdef
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid and c.relkind = 'r'
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    join pg_type t on t.oid = a.atttypid
    left join pg_type et on et.oid = t.typelem and t.typcategory = 'A'
    where a.attnum > 0 and not a.attisdropped and c.relname not like '\\_%'
    order by c.relname, a.attname`);
  const fks = await client.query<{ tbl: string; name: string; cols: string[]; ref: string; refcols: string[]; one: boolean }>(`
    select c.relname as tbl, con.conname as name,
      (select array_agg(a.attname::text order by k.ord) from unnest(con.conkey) with ordinality k(attnum, ord)
         join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as cols,
      rc.relname as ref,
      (select array_agg(a.attname::text order by k.ord) from unnest(con.confkey) with ordinality k(attnum, ord)
         join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.attnum) as refcols,
      exists (select 1 from pg_index i where i.indrelid = con.conrelid and i.indisunique
              and i.indkey::int2[] = con.conkey) as one
    from pg_constraint con
    join pg_class c on c.oid = con.conrelid join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    join pg_class rc on rc.oid = con.confrelid join pg_namespace rn on rn.oid = rc.relnamespace and rn.nspname = 'public'
    where con.contype = 'f' order by c.relname, con.conname`);
  await client.end();

  const scalar = (typ: string, notnull: boolean): string => {
    if (enumNames.has(typ)) return `Database["public"]["Enums"]["${typ}"]`;
    if (NUMBER.has(typ)) return "number";
    if (STRING.has(typ)) return "string";
    if (typ === "bool") return "boolean";
    if (typ === "json" || typ === "jsonb") return notnull ? "NonNullable<Json>" : "Json";
    return "unknown";
  };
  const tsType = (c: { typ: string; elem: string | null; notnull: boolean }) => {
    const base = c.elem ? `${scalar(c.elem, true)}[]` : scalar(c.typ, c.notnull);
    return c.notnull ? base : `${base} | null`;
  };

  const tables = new Map<string, typeof cols.rows>();
  for (const c of cols.rows) tables.set(c.tbl, [...(tables.get(c.tbl) ?? []), c]);

  let out = `// Généré par packages/db/scripts/gen-types.ts (format \`supabase gen types\`). Ne pas modifier à la main.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
`;
  for (const [tbl, columns] of tables) {
    const block = (kind: "Row" | "Insert" | "Update") =>
      `        ${kind}: {\n` +
      columns
        .map((c) => {
          const opt = kind === "Update" || (kind === "Insert" && (!c.notnull || c.hasdef)) ? "?" : "";
          return `          ${c.col}${opt}: ${tsType(c)};\n`;
        })
        .join("") +
      "        };\n";
    const rels = fks.rows.filter((f) => f.tbl === tbl);
    out += `      ${tbl}: {\n${block("Row")}${block("Insert")}${block("Update")}        Relationships: [`;
    out += rels.length
      ? "\n" +
        rels
          .map(
            (f) =>
              `          {\n            foreignKeyName: "${f.name}";\n            columns: ${JSON.stringify(f.cols)};\n            isOneToOne: ${f.one};\n            referencedRelation: "${f.ref}";\n            referencedColumns: ${JSON.stringify(f.refcols)};\n          },\n`,
          )
          .join("") +
        "        ];\n"
      : "];\n";
    out += "      };\n";
  }
  out += `    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: {
${enums.rows.map((e) => `      ${e.typname}: ${e.labels.map((l) => JSON.stringify(l)).join(" | ")};\n`).join("")}    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];

export const Constants = {
  public: {
    Enums: {
${enums.rows.map((e) => `      ${e.typname}: ${JSON.stringify(e.labels)},\n`).join("")}    },
  },
} as const;
`;
  await writeFile(OUT, out);
  console.log(`${tables.size} tables → ${OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
