# CLAUDE.md — Anywhen

Tu développes **Anywhen**, un comparateur de vols pour voyageurs flexibles (dates libres, aéroports proches, escales longues, mode « partout », business class).

## Documents de référence (à lire avant toute tâche)

1. `SPEC.md` : le cahier des charges complet. C'est la source de vérité.
2. `design/DESIGN.md` : le design system (tokens, composants, écrans).
3. `design/references/*.webp` : les 5 références visuelles. Ouvre-les avant tout travail d'interface.

## Règles de travail

- Avance **phase par phase** (SPEC.md §18). Ne commence pas une phase tant que la précédente ne respecte pas sa « Definition of Done ».
- Avant de coder une intégration d'API externe, **vérifie la doc officielle actuelle** : les endpoints et paramètres cités dans SPEC.md datent de décembre 2026 et peuvent avoir changé.
- Toute logique du moteur (`packages/engine`) est **pure, sans I/O, et testée** (Vitest) avec des fixtures. Pas de PR moteur sans tests.
- Aucun appel payant (SerpApi, seats.aero) en test ou en dev : utilise `MockProvider` et les fixtures `fixtures/`. Les vraies clés ne servent qu'en `NODE_ENV=production` ou avec `ALLOW_LIVE_PROVIDERS=true`.
- Toutes les chaînes de l'UI passent par l'i18n (`fr` par défaut, `en` ensuite). Interface en français.
- Montants en **CHF** par défaut, stockés en centimes entiers (`price_cents`), devise d'origine conservée à côté.
- Ne jamais implémenter : hidden-city / skiplagging, fuel dumping, scraping direct de sites de compagnies ou d'ITA Matrix (SPEC.md §15.3).
- Commits petits et descriptifs. Mets à jour `SPEC.md` § « Journal des décisions » si tu t'écartes de la spec.

## Commandes

```bash
pnpm install
pnpm dev            # web + worker en local
pnpm test           # tous les tests
pnpm test:engine    # tests du moteur seulement
pnpm db:migrate     # migrations Supabase
pnpm seed           # aéroports, clusters, trajets sol, règles
pnpm lint && pnpm typecheck
```
