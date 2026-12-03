/**
 * Applique les migrations SQL de packages/db/migrations dans l'ordre.
 *   DATABASE_URL=postgres://… pnpm db:migrate
 * Chaque fichier est appliqué dans une transaction et noté dans public._migrations.
 * Sur Supabase, les mêmes fichiers peuvent aussi être appliqués par le connecteur MCP
 * (table supabase_migrations.schema_migrations) : le script les détecte et ne les rejoue pas.
 */
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "../migrations");

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL est requis. Voir docs/guide-cles-api.md.");
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("select pg_advisory_lock(727001)");
    await client.query(
      "create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    await client.query("alter table public._migrations enable row level security");
    const applied = new Set<string>(
      (await client.query<{ name: string }>("select name from public._migrations")).rows.map((r) => r.name),
    );
    // Migrations déjà posées par le connecteur / la CLI Supabase.
    const hasSupabase = await client.query("select to_regclass('supabase_migrations.schema_migrations') as t");
    if (hasSupabase.rows[0]?.t) {
      const rows = await client.query<{ name: string }>("select name from supabase_migrations.schema_migrations");
      for (const r of rows.rows) applied.add(r.name);
    }

    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
    let count = 0;
    for (const file of files) {
      const name = file.replace(/\.sql$/, "");
      if (applied.has(name)) continue;
      const sql = await readFile(join(MIGRATIONS_DIR, file), "utf8");
      process.stdout.write(`→ ${name} … `);
      try {
        await client.query("begin");
        await client.query(sql);
        await client.query("insert into public._migrations (name) values ($1)", [name]);
        await client.query("commit");
        console.log("ok");
        count += 1;
      } catch (err) {
        await client.query("rollback");
        console.log("ÉCHEC");
        throw err;
      }
    }
    console.log(count === 0 ? "Base à jour, rien à appliquer." : `${count} migration(s) appliquée(s).`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
