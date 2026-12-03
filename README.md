# Anywhen

Comparateur de vols pour voyageurs flexibles : dates libres, aéroports proches, escales longues, mode « partout », business class.

- Cahier des charges : [`SPEC.md`](SPEC.md) (source de vérité)
- Design system : [`design/DESIGN.md`](design/DESIGN.md)
- Clés et services : [`docs/guide-cles-api.md`](docs/guide-cles-api.md)

## Démarrer

```bash
pnpm install
cp .env.example .env        # puis remplis au moins DATABASE_URL (voir le guide)
pnpm dev                    # web + worker
```

| Commande | Rôle |
|---|---|
| `pnpm test` | tous les tests (Vitest) |
| `pnpm test:engine` | tests du moteur seulement |
| `pnpm lint && pnpm typecheck` | qualité |
| `pnpm db:migrate` | applique `packages/db/migrations` |
| `pnpm seed` | aéroports, cluster Genève, trajets sol, destinations (idempotent) |
| `pnpm --filter @anywhen/db gen:types` | régénère les types de la base |
| `pnpm --filter @anywhen/worker start --run fx-rates` | exécute un job une fois |

## Organisation

```
apps/web          Next.js (landing, auth, app)
apps/worker       jobs pg-boss : ingestion, vérification live, alertes
packages/engine   moteur pur, sans I/O, testé
packages/providers  adaptateurs d'API, MockProvider, ProviderRegistry (budget, retry, coupe-circuit)
packages/contracts  schémas Zod partagés
packages/config   réglages [PARAMÈTRE], droits par plan, validation d'environnement
packages/db       migrations SQL, types, pool Postgres
packages/seed     données de départ
packages/ui       design system
fixtures/         données fictives pour le dev et les tests
```

## Sans Supabase local

Les migrations tournent sur un Postgres nu : charge d'abord `packages/db/scripts/local-auth-stub.sql`
(il imite le schéma `auth` et les rôles de Supabase), puis `pnpm db:migrate` et `pnpm seed`. C'est ce que fait la CI.

## Règles

Aucun appel payant en dev ni en test : `MockProvider` et `fixtures/` par défaut. Les fournisseurs live ne s'activent
qu'en production ou avec `ALLOW_LIVE_PROVIDERS=true`. Voir [`CLAUDE.md`](CLAUDE.md).
