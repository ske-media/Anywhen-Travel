# ANYWHEN — Cahier des charges technique et fonctionnel

> **Version** 1.0 · 3 décembre 2026 · Auteur : Steven C. K. ELDRING (ske-media)
> **Destinataire** : Claude Code (développement) et toute personne qui reprend le projet.
> **Nom** : Anywhen (« anywhere » + « anytime »). Cible principale : nomades digitaux et voyageurs sans contrainte de dates.
> Accroche FR : « Le monde entier, au prix le plus fou. » · Accroche EN : « Go anywhere. Leave anywhen. »

---

## Sommaire

0. Mode d'emploi pour Claude Code
1. Vision, objectifs, non-objectifs
2. Utilisateurs et user stories
3. Glossaire
4. Périmètre par phase
5. Architecture technique
6. Modèle de données
7. Fournisseurs de données
8. Ingestion et jobs planifiés
9. Le moteur de recherche
10. Recherche en langage naturel
11. API interne
12. Frontend
13. Comptes, abonnements, affiliation
14. Alertes et notifications
15. Sécurité, conformité, exclusions
16. Performance et observabilité
17. Tests et qualité
18. Plan de développement (phases, tâches, Definition of Done)
19. Variables d'environnement
20. Données de seed
21. Questions ouvertes et journal des décisions
Annexe A. Textes d'interface de référence

---

## 0. Mode d'emploi pour Claude Code

1. Lis `CLAUDE.md`, ce fichier en entier, puis `design/DESIGN.md` et les 5 images de `design/references/`.
2. Travaille **phase par phase** (§18). Chaque phase a sa liste de tâches cochables et sa Definition of Done (DoD).
3. Les sections marquées **[VÉRIFIER]** citent des APIs tierces : relis leur documentation officielle avant d'implémenter et adapte si elle a changé. Note l'écart dans le journal des décisions (§21).
4. Les valeurs marquées **[PARAMÈTRE]** sont des réglages par défaut, à mettre dans `packages/config` et non en dur.
5. En cas d'ambiguïté non bloquante : choisis l'option la plus simple qui respecte la spec, et note-la au §21. En cas d'ambiguïté bloquante (coût, légal, irréversible) : arrête-toi et pose la question.

---

## 1. Vision, objectifs, non-objectifs

### 1.1 Vision

Anywhen ne cherche pas « un vol ». Il cherche **le meilleur voyage possible** pour quelqu'un qui peut partir quand il veut. Il croise automatiquement dates, aéroports proches, compagnies, billets séparés, escales de plusieurs jours, villes d'arrivée et de départ différentes, et classes de cabine. Il ne montre que ce qui est vraiment exceptionnel, et **explique pourquoi c'est moins cher**.

### 1.2 Objectifs mesurables (12 mois après lancement)

| Objectif | Indicateur | Cible [PARAMÈTRE] |
|---|---|---|
| Trouver mieux que Google Flights | % de recherches où le meilleur résultat Anywhen est ≥ 15 % moins cher que le meilleur aller-retour direct depuis l'aéroport principal | ≥ 40 % |
| Rapidité perçue | Temps avant le 1er résultat affiché | < 1,5 s (p75) |
| Maîtrise des coûts | Coût API live moyen par recherche | < 0,05 CHF |
| Fiabilité | % de résultats « vérifiés » dont le prix a tenu jusqu'au clic de réservation | ≥ 85 % |
| Business | Abonnés payants | 1 000 |

### 1.3 Non-objectifs (v1)

- Ne **pas** vendre de billets soi-même (redirection affiliée uniquement jusqu'en phase 4).
- Ne **pas** gérer hôtels ni voitures (sauf estimation du coût de séjour pendant une escale).
- Ne **pas** faire d'app native : webapp responsive + PWA installable.
- Ne **pas** couvrir le monde entier comme origine dès le départ : lancement avec le **cluster Genève** (§20.2), puis ouverture progressive.

---

## 2. Utilisateurs et user stories

### 2.1 Personas

- **Léa, 29 ans, freelance** : peut partir n'importe quand, budget serré, adore les escales découverte.
- **Marc, 61 ans, jeune retraité** : voyage 4 fois par an, veut du confort, prêt à partir de Milan si ça vaut le coup.
- **Sofia, 38 ans, cadre** : collectionne les miles, veut la business pour les long-courriers au meilleur prix.
- **Couple sans enfant** : « on a 10 jours en janvier, on veut du soleil, max 1 500 CHF à deux ».

### 2.2 User stories (avec critères d'acceptation)

**US-01 Recherche classique flexible**
En tant qu'utilisateur, je saisis une destination et une fenêtre de dates large pour obtenir les meilleures combinaisons.
- [ ] Je peux saisir une ville, un aéroport, un pays ou une région comme destination.
- [ ] Je peux saisir une fenêtre de départ (ex. 1er février au 30 avril) et une durée de séjour min/max.
- [ ] Les résultats incluent automatiquement les aéroports de mon cluster de départ si l'option est activée (par défaut : oui).
- [ ] Chaque résultat affiche le coût total réel, le Deal Score et la liste des leviers utilisés.

**US-02 Surprends-moi**
Je ne donne aucune destination, seulement budget, durée, période et envies.
- [ ] Le globe affiche au moins 50 destinations classées en moins de 2 s (cache précalculé).
- [ ] Je peux filtrer par envie (soleil, ville, nature, plage, neige, culture), par durée de vol max et par budget avec un curseur qui filtre en direct.

**US-03 Voyage-escale**
J'accepte une ou plusieurs escales de 1 à 7 jours si ça fait économiser.
- [ ] Je règle le nombre max d'escales longues (0 à 2) et leur durée (1 à 7 nuits).
- [ ] Le résultat montre l'escale comme un bloc de la frise, avec un mini-guide de la ville et l'indication de visa.
- [ ] Le gain affiché tient compte du coût de séjour estimé de l'escale, sauf si je le désactive.

**US-04 Business class**
Je veux comparer la business, et trouver une business « au prix de l'éco ».
- [ ] Sur chaque résultat, je bascule Éco / Premium / Business ; prix, ratio business/éco et score confort se recalculent.
- [ ] Je peux demander une « cabine mixte » : business seulement sur les segments de plus de N heures [PARAMÈTRE N = 5].
- [ ] Je vois le badge « Business accessible » quand le ratio business/éco est sous le seuil [PARAMÈTRE 2,5].
- [ ] (Phase 3) Si j'ai connecté mon compte seats.aero, je vois l'option miles à côté du prix cash, avec la valeur par mile.

**US-05 Comprendre l'économie**
- [ ] Chaque résultat affiche « Pourquoi c'est moins cher » : chaque levier et son économie en CHF par rapport à la référence (§9.8).

**US-06 Fraîcheur et confiance**
- [ ] Un prix issu du cache affiche « vu il y a X h » et un indice de confiance.
- [ ] Les meilleurs résultats passent en « vérifié » en direct pendant que je regarde la page.

**US-07 Alertes**
- [ ] Je crée une alerte en langage naturel ou depuis une recherche (« préviens-moi si… »).
- [ ] Je reçois la notification (e-mail, push PWA, Telegram) dans l'heure qui suit l'apparition du prix [PARAMÈTRE].

**US-08 Réserver**
- [ ] Le bouton « Réserver » ouvre le partenaire (lien affilié) dans un nouvel onglet, après une vérification live si le prix date de plus de 30 min [PARAMÈTRE].
- [ ] Pour un voyage en billets séparés, chaque billet a son propre bouton, dans l'ordre, avec un rappel clair des risques.

**US-09 Profil**
- [ ] Je renseigne : aéroports acceptés et moyen d'y aller, bagages habituels, nationalité(s), programmes de fidélité, devise d'affichage.

---

## 3. Glossaire

| Terme | Définition |
|---|---|
| **Cluster** | Groupe d'aéroports qu'un utilisateur accepte comme départ ou arrivée (ex. cluster Genève : GVA, LYS, BSL, ZRH, MXP, TRN). |
| **Trajet sol** | Liaison terrestre entre deux aéroports ou villes (train, bus, voiture), avec durée et coût. |
| **Segment** | Un vol unique (A→B, un numéro de vol). |
| **Billet** | Ensemble de segments vendus ensemble (protégés en cas de retard). |
| **Billets séparés (self-transfer)** | Voyage composé de plusieurs billets indépendants. Une correspondance manquée n'est pas protégée. |
| **Escale longue** | Arrêt volontaire de ≥ 1 nuit dans une ville intermédiaire. |
| **Open-jaw** | Arrivée dans une ville, retour depuis une autre. |
| **Départ ex-** | Commencer le voyage dans un autre pays que le sien pour profiter d'un prix plus bas, avec un vol ou trajet de positionnement. |
| **5e liberté** | Vol d'une compagnie entre deux pays étrangers, prolongeant une de ses lignes (ex. Emirates Milan–New York). |
| **Levier** | Technique qui fait baisser le prix (§9.4). |
| **Deal Score** | Note 0-100 : plus elle est haute, plus le prix est exceptionnel par rapport à l'historique (§9.7). |
| **Coût total réel** | Prix des billets + bagages + trajets sol + nuits forcées + pénalité de risque − bonus d'escale (§9.6). |
| **Prix chaud / tiède / froid** | Vérifié en live récemment / tiré d'un cache tiers / historique ou prédiction (§7.1). |

---

## 4. Périmètre par phase

| Phase | Nom | Contenu principal |
|---|---|---|
| **0** | Fondations | Monorepo, CI, design system, auth, base de données, seed, `MockProvider` |
| **1** | MVP « Je sais où » | Cluster Genève, dates flexibles, aéroports proches + trajets sol, AR vs 2 AS, Deal Score, cache Travelpayouts, cartes résultat, page détail, affiliation |
| **2** | V1 « Explorer » | Surprends-moi + globe, escales longues, open-jaw, billets séparés, vérification live SerpApi, recherche en langage naturel, alertes, Stripe (Pro) |
| **3** | V2 « Business » | Module business complet, cabine mixte, départs ex-, 5e liberté, score confort, seats.aero (OAuth utilisateur), plan Business |
| **4** | V3 « Pro » | Erreurs tarifaires temps réel, « Acheter ou attendre », autres clusters d'origine, réservation directe (Duffel) si justifiée, anglais |

Détail des tâches : §18.

---

## 5. Architecture technique

### 5.1 Stack

| Couche | Choix | Raison |
|---|---|---|
| Langage | **TypeScript** partout (strict) | Un seul langage pour Claude Code, types partagés front/moteur |
| Monorepo | **pnpm** workspaces + **Turborepo** | Builds et tests incrémentaux |
| Web | **Next.js 15+** (App Router, RSC, Route Handlers), **React 19** | SSR pour la landing (SEO), streaming pour les résultats |
| UI | **Tailwind CSS v4** + composants maison (`packages/ui`), **Radix UI** pour l'accessibilité, **Framer Motion**, **lucide-react** | Fidélité au design system |
| Globe | **react-globe.gl** (Three.js) ou **Mapbox GL** en projection globe | Mode Surprends-moi |
| Graphes | **visx** ou **Recharts** | Historique de prix, jauges |
| Base de données | **Supabase** (Postgres 16, Auth, RLS) | Déjà utilisé par ske-media |
| File de jobs | **pg-boss** (sur le même Postgres) | Pas de Redis obligatoire au départ |
| Cache chaud | Table Postgres `fare_quotes` + LRU en mémoire dans le worker ; **Upstash Redis** optionnel en phase 2 si besoin | Simplicité |
| Worker | Service Node long-running (`apps/worker`) : ingestion, vérifications live, alertes, précalculs | Les jobs longs ne tournent pas sur Vercel |
| Moteur | Package TypeScript pur `packages/engine`, sans I/O, chargé par le worker et par les Route Handlers | Testable, rapide |
| Validation | **Zod** (schémas partagés `packages/contracts`) | Contrats API typés |
| LLM | **API Anthropic**, modèle `claude-haiku-5-5` pour le parsing de requêtes, `claude-sonnet-5-5` pour les mini-guides | Coût faible, sortie JSON |
| Paiement | **Stripe** Billing + Customer Portal | Abonnements |
| E-mails | **Resend** + React Email | Alertes, transactionnel |
| Push | Web Push (VAPID) via la PWA ; **Telegram Bot API** | Alertes |
| Hébergement | Web sur **Vercel** ; worker sur **Railway** ou **Fly.io** (région Europe) ; Supabase région Europe (Francfort ou Zurich si disponible) | Données en Europe |
| Observabilité | **Sentry** (erreurs), **PostHog** (produit, hébergé UE), logs JSON (pino) | §16 |
| Tests | **Vitest**, **Playwright**, **MSW** pour mocker les APIs | §17 |

### 5.2 Vue d'ensemble

```
                    ┌────────────────────────────────────────┐
                    │  Fournisseurs                          │
                    │  Travelpayouts (cache, gratuit)        │
                    │  SerpApi Google Flights (live)         │
                    │  seats.aero (award, OAuth utilisateur) │
                    │  Données ouvertes (aéroports, trains)  │
                    └───────────────┬────────────────────────┘
                                    │  ProviderRegistry (budget, retry, rate limit)
                    ┌───────────────▼────────────────────────┐
                    │ apps/worker                            │
                    │  - jobs pg-boss (ingestion, alertes,   │
                    │    précalcul Explore, agrégats)        │
                    │  - vérification live                   │
                    └───────┬───────────────────────▲────────┘
                            │ écrit                 │ lit
                    ┌───────▼───────────────────────┴────────┐
                    │ Supabase Postgres                      │
                    │  fare_quotes, fare_history, airports,  │
                    │  ground_links, rules, users, alerts…   │
                    └───────▲───────────────────────┬────────┘
                            │                       │
                    ┌───────┴───────────────────────▼────────┐
                    │ apps/web (Next.js)                     │
                    │  - Route Handlers /api/*               │
                    │  - packages/engine (recherche)         │
                    │  - SSE : résultats progressifs         │
                    └───────────────┬────────────────────────┘
                                    │
                              Navigateur (PWA)
```

Flux d'une recherche :
1. `POST /api/search` → validation Zod → enregistrement `searches` → le Route Handler lance le moteur sur les données en base (**chaud + tiède + froid**) → renvoie un `searchId`.
2. Le client ouvre `GET /api/search/:id/stream` (SSE). Il reçoit d'abord les résultats du cache (< 1,5 s).
3. En parallèle, un job `verify-search` est mis en file : le worker vérifie en live les N meilleures pistes (§9.9) et publie les mises à jour (Postgres `LISTEN/NOTIFY` ou Supabase Realtime) que le flux SSE relaie : `verified`, `price_changed`, `unavailable`, `new_result`.
4. Le flux se ferme quand le budget de vérification est épuisé ou après 25 s [PARAMÈTRE].

### 5.3 Structure du repo

```
anywhen/
├─ CLAUDE.md
├─ SPEC.md
├─ design/
│  ├─ DESIGN.md
│  └─ references/*.webp
├─ apps/
│  ├─ web/                    # Next.js
│  │  ├─ src/app/
│  │  │  ├─ (marketing)/      # landing, tarifs, légal
│  │  │  ├─ (auth)/           # connexion, inscription, reset
│  │  │  ├─ (app)/            # recherche, résultats, détail, explore, alertes, profil
│  │  │  └─ api/              # Route Handlers
│  │  ├─ src/components/      # composants spécifiques à l'app
│  │  ├─ src/lib/             # clients Supabase, Stripe, analytics
│  │  ├─ src/i18n/            # fr.json, en.json
│  │  └─ src/styles/tokens.css
│  └─ worker/
│     ├─ src/jobs/            # un fichier par job
│     ├─ src/verify/          # orchestration de la vérification live
│     └─ src/index.ts
├─ packages/
│  ├─ engine/                 # moteur pur (graphe, leviers, scoring) + tests
│  ├─ providers/              # adaptateurs API + MockProvider + registry
│  ├─ contracts/              # schémas Zod partagés (requêtes, résultats, événements SSE)
│  ├─ db/                     # migrations SQL, types générés, requêtes
│  ├─ ui/                     # design system (GlassPanel, BoardingPassCard…)
│  ├─ config/                 # paramètres [PARAMÈTRE], feature flags
│  └─ seed/                   # scripts et données de seed
├─ fixtures/                  # réponses API enregistrées pour les tests
└─ .github/workflows/         # CI
```

---

## 6. Modèle de données

Migrations SQL dans `packages/db/migrations`. Types TS générés par `supabase gen types`. **RLS activé** sur toutes les tables liées à un utilisateur.

### 6.1 Référentiel

```sql
create table airports (
  iata          char(3) primary key,
  name          text not null,
  city          text not null,
  city_code     char(3),               -- code ville IATA (ex. MIL pour MXP/LIN/BGY)
  country       char(2) not null,
  region        text,                  -- ex. 'europe-west', 'asia-southeast'
  lat           double precision not null,
  lon           double precision not null,
  timezone      text not null,
  size          smallint not null default 1,   -- 1 petit … 3 hub
  is_active     boolean not null default true
);
create index on airports (country);
create index on airports (city_code);

create table clusters (
  id            text primary key,      -- 'gva'
  name          text not null,         -- 'Genève et environs'
  home_iata     char(3) not null references airports
);

create table cluster_airports (
  cluster_id    text references clusters on delete cascade,
  iata          char(3) references airports,
  primary key (cluster_id, iata)
);

create table ground_links (
  id             bigserial primary key,
  from_code      char(3) not null,      -- aéroport ou code ville
  to_code        char(3) not null,
  mode           text not null check (mode in ('train','bus','car','shuttle')),
  duration_min   int not null,
  price_cents    int,                   -- null = inconnu, utiliser estimation par km
  currency       char(3) not null default 'CHF',
  source         text not null,         -- 'seed', 'manual', 'api:…'
  updated_at     timestamptz not null default now(),
  unique (from_code, to_code, mode)
);

create table destinations_meta (
  city_code      char(3) primary key,
  country        char(2) not null,
  tags           text[] not null default '{}',   -- 'sun','city','nature','beach','snow','culture','diving'
  daily_cost_cents int,                          -- coût de séjour moyen / jour (hébergement milieu de gamme + repas)
  best_months    smallint[] default '{}',
  hero_image_url text,
  updated_at     timestamptz not null default now()
);

create table stopover_rules (           -- programmes stopover officiels [VÉRIFIER chaque règle]
  id             bigserial primary key,
  carrier        char(2) not null,
  hub_iata       char(3) not null,
  max_nights     smallint not null,
  extra_cost_cents int not null default 0,
  cabins         text[] not null default '{economy,premium,business,first}',
  conditions     text,
  source_url     text not null,
  verified_at    date not null
);

create table fifth_freedom_routes (
  id             bigserial primary key,
  carrier        char(2) not null,
  origin         char(3) not null,
  destination    char(3) not null,
  aircraft       text,
  business_product text,                -- ex. 'lit plat 1-2-1'
  source_url     text not null,
  verified_at    date not null
);

create table cabin_products (           -- base produit pour le score confort
  carrier        char(2) not null,
  aircraft       text not null,         -- ex. 'A350-900'
  cabin          text not null check (cabin in ('economy','premium','business','first')),
  lie_flat       boolean,
  direct_aisle   boolean,
  door           boolean,
  wifi           boolean,
  seat_pitch_in  smallint,
  comfort_score  smallint,              -- 0-100 calculé
  primary key (carrier, aircraft, cabin)
);

create table visa_rules (              -- simplifié, [VÉRIFIER], affiché avec avertissement
  nationality    char(2) not null,
  country        char(2) not null,
  entry          text not null check (entry in ('free','eta','evisa','voa','required')),
  transit_airside text not null check (transit_airside in ('free','required','unknown')),
  max_days       smallint,
  source_url     text,
  verified_at    date,
  primary key (nationality, country)
);
```

### 6.2 Prix

```sql
create type cabin as enum ('economy','premium','business','first');
create type fare_source as enum ('travelpayouts','serpapi','seats_aero','duffel','manual');

-- Chaque prix observé, d'un segment ou d'un billet complet
create table fare_quotes (
  id               bigserial primary key,
  origin           char(3) not null,
  destination      char(3) not null,
  depart_date      date not null,
  return_date      date,                       -- null = aller simple
  cabin            cabin not null default 'economy',
  carriers         char(2)[] not null default '{}',
  stops            smallint not null default 0,
  duration_min     int,
  depart_time      time,
  arrive_time      time,
  arrive_day_offset smallint default 0,
  segments         jsonb,                      -- détail des segments si connu (numéros de vol, avion, horaires)
  price_cents      int not null,               -- en CHF
  orig_price       numeric(12,2) not null,
  orig_currency    char(3) not null,
  baggage_included boolean,                    -- null = inconnu
  market           char(2),                    -- marché / point de vente
  source           fare_source not null,
  source_ref       text,                       -- token, id de recherche, deep link
  observed_at      timestamptz not null default now(),
  verified         boolean not null default false,
  expires_at       timestamptz not null        -- calculé selon §7.1
);
create index fare_quotes_route_idx on fare_quotes (origin, destination, depart_date, cabin);
create index fare_quotes_dest_idx  on fare_quotes (destination, depart_date);
create index fare_quotes_exp_idx   on fare_quotes (expires_at);

-- Agrégats pour le Deal Score (§9.7), recalculés chaque nuit
create table fare_history (
  route_key        text not null,              -- 'GVA-BKK' ou groupe 'CH-TH' ou 'europe-west>asia-southeast'
  route_level      smallint not null,          -- 1 aéroports, 2 pays, 3 régions
  cabin            cabin not null,
  month            smallint not null,          -- mois de départ 1-12
  lead_bucket      smallint not null,          -- jours avant départ : 0:0-13, 1:14-44, 2:45-89, 3:90-179, 4:180+
  trip_type        text not null,              -- 'ow' | 'rt'
  n                int not null,
  p05 int, p10 int, p25 int, p50 int, p75 int,
  min_cents int,
  updated_at       timestamptz not null default now(),
  primary key (route_key, route_level, cabin, month, lead_bucket, trip_type)
);

-- Précalcul « Surprends-moi » : meilleur prix par (cluster, destination ville, mois, cabine, durée)
create table explore_matrix (
  cluster_id       text not null references clusters,
  dest_city        char(3) not null,
  month            date not null,              -- 1er du mois
  cabin            cabin not null,
  stay_bucket      smallint not null,          -- 0: 2-4 j, 1: 5-9 j, 2: 10-16 j, 3: 17-30 j
  best_total_cents int not null,
  best_itinerary   jsonb not null,             -- itinéraire compact
  deal_score       smallint,
  computed_at      timestamptz not null default now(),
  primary key (cluster_id, dest_city, month, cabin, stay_bucket)
);
```

Rétention : `fare_quotes` expirés depuis > 30 jours sont résumés dans `fare_history` puis supprimés (job `prune-quotes`). Prévoir le **partitionnement par mois** de `fare_quotes` dès la phase 2 si la table dépasse 50 M de lignes.

### 6.3 Utilisateurs et produit

```sql
create table profiles (
  user_id          uuid primary key references auth.users on delete cascade,
  display_name     text,
  locale           text not null default 'fr',
  currency         char(3) not null default 'CHF',
  home_cluster     text references clusters default 'gva',
  extra_origins    char(3)[] not null default '{}',
  max_ground_min   int not null default 240,
  ground_modes     text[] not null default '{train,bus,car}',
  bags             jsonb not null default '{"cabin":1,"checked":0}',
  nationalities    char(2)[] not null default '{}',
  loyalty          jsonb not null default '[]',      -- [{program, tier, miles}]
  prefs            jsonb not null default '{}',      -- ex. {avoid_overnight_airport:true, likes_stopovers:true}
  plan             text not null default 'free' check (plan in ('free','pro','business')),
  stripe_customer_id text,
  created_at       timestamptz not null default now()
);

create table searches (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users,       -- null = anonyme
  mode             text not null check (mode in ('known','explore','stopover')),
  raw_query        text,                             -- phrase en langage naturel
  constraints      jsonb not null,                   -- SearchConstraints (§9.1)
  status           text not null default 'running',
  live_calls_used  smallint not null default 0,
  created_at       timestamptz not null default now()
);

create table search_results (
  search_id        uuid references searches on delete cascade,
  rank             smallint not null,
  itinerary        jsonb not null,                   -- Itinerary (§9.2)
  total_cents      int not null,
  deal_score       smallint,
  status           text not null default 'cache' check (status in ('cache','verifying','verified','changed','unavailable')),
  updated_at       timestamptz not null default now(),
  primary key (search_id, rank)
);

create table saved_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  itinerary jsonb not null,
  note text,
  created_at timestamptz not null default now()
);

create table alerts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users on delete cascade,
  name             text not null,
  raw_query        text,
  constraints      jsonb not null,
  threshold        jsonb not null,             -- {max_total_cents?, min_deal_score?, max_ratio_business_eco?}
  channels         text[] not null default '{email}',
  frequency        text not null default 'instant' check (frequency in ('instant','daily','weekly')),
  is_active        boolean not null default true,
  last_sent_at     timestamptz,
  last_best_cents  int,
  created_at       timestamptz not null default now()
);

create table alert_events (
  id bigserial primary key,
  alert_id uuid references alerts on delete cascade,
  itinerary jsonb not null,
  total_cents int not null,
  sent_at timestamptz,
  channel text
);

create table provider_usage (           -- comptabilité du budget API
  day              date not null,
  provider         text not null,
  calls            int not null default 0,
  cost_micro_chf   bigint not null default 0,
  primary key (day, provider)
);

create table outbound_clicks (          -- suivi affiliation
  id bigserial primary key,
  user_id uuid,
  search_id uuid,
  partner text not null,
  url text not null,
  total_cents int,
  clicked_at timestamptz not null default now()
);

create table connected_accounts (       -- seats.aero OAuth (phase 3)
  user_id uuid references auth.users on delete cascade,
  provider text not null,
  access_token_enc text not null,       -- chiffré (pgsodium / clé KMS)
  refresh_token_enc text,
  expires_at timestamptz,
  primary key (user_id, provider)
);
```

RLS : un utilisateur ne lit et n'écrit que ses lignes dans `profiles`, `searches`, `search_results` (via `searches.user_id`), `saved_trips`, `alerts`, `alert_events`, `connected_accounts`. Les tables de référentiel et de prix sont en lecture publique, écriture réservée au rôle service (worker).

---

## 7. Fournisseurs de données

### 7.1 Niveaux de fraîcheur et confiance

| Niveau | Source | Durée de validité (`expires_at`) [PARAMÈTRE] | Confiance initiale |
|---|---|---|---|
| Chaud | Vérification live (SerpApi) | 45 min | 0,95 |
| Tiède | Cache Travelpayouts | 48 h après `observed_at` (le cache tiers conserve 2 à 7 jours) | 0,70 |
| Tiède award | seats.aero cache | 24 h | 0,60 |
| Froid | `fare_history` (p25 de la route) | n/a (estimation) | 0,30 |

Confiance au moment t : `conf(t) = conf0 × exp(−age_h / τ)` avec τ = 12 h (tiède) ou 1 h (chaud) [PARAMÈTRE]. Affichée à l'utilisateur en 3 niveaux : élevée (≥ 0,8), moyenne (≥ 0,5), faible.

### 7.2 Interface commune

```ts
// packages/providers/src/types.ts
export interface FareQuery {
  origin: string;            // IATA aéroport ou ville
  destination?: string;      // absent = exploration
  departDate?: string;       // YYYY-MM-DD
  departMonth?: string;      // YYYY-MM (requêtes calendrier)
  returnDate?: string;
  oneWay: boolean;
  cabin: 'economy' | 'premium' | 'business' | 'first';
  adults: number;
  currency: string;          // 'CHF'
  market?: string;           // 'ch', 'fr'…
}

export interface NormalizedFare {
  origin: string; destination: string;
  departDate: string; returnDate?: string;
  cabin: Cabin; carriers: string[]; stops: number;
  durationMin?: number; departTime?: string; arriveTime?: string;
  segments?: Segment[];
  priceCents: number;        // converti en CHF
  origPrice: number; origCurrency: string;
  baggageIncluded?: boolean;
  market?: string;
  source: FareSource; sourceRef?: string;
  observedAt: string;
  deepLink?: string;         // lien affilié prêt à l'emploi si disponible
}

export interface FareProvider {
  id: FareSource;
  kind: 'cache' | 'live' | 'award';
  costPerCallMicroChf: number;              // pour le budget
  search(q: FareQuery, ctx: CallContext): Promise<NormalizedFare[]>;
  health(): Promise<boolean>;
}
```

`ProviderRegistry` (dans `packages/providers`) gère pour chaque fournisseur : limite de débit (token bucket), 2 tentatives avec backoff exponentiel + jitter, coupe-circuit (5 échecs → pause 5 min), journalisation dans `provider_usage`, et **refus si le budget journalier est dépassé** [PARAMÈTRE `DAILY_LIVE_BUDGET_CHF`].

`MockProvider` : lit `fixtures/<provider>/*.json`, utilisé par défaut en dev et en test.

Conversion de devise : taux BCE ou BNS récupérés chaque jour (job `fx-rates`), stockés dans `fx_rates(date, currency, rate_to_chf)`.

### 7.3 Travelpayouts / Aviasales Data API — cache gratuit **[VÉRIFIER]**

- Accès : compte Travelpayouts + programme Aviasales. Jeton via l'en-tête `X-Access-Token` (ou paramètre `token`). Respecter les limites de débit publiées.
- Les prix viennent des recherches des utilisateurs Aviasales, conservés de 2 à 7 jours, **segmentés par marché** : tester plusieurs marchés (`market`) pour la couverture.
- Endpoints utiles (à confirmer) :
  - `GET /aviasales/v3/prices_for_dates` : prix par route pour un jour ou un mois, aller simple ou AR, filtre direct.
  - `GET /aviasales/v3/grouped_prices` : meilleurs prix groupés par date de départ ou par destination → base de l'Explore.
  - `GET /aviasales/v3/get_latest_prices` : derniers prix trouvés, filtrables, avec `trip_class` (0 éco, 1 business, 2 first).
  - `GET /v2/prices/month-matrix` : calendrier d'un mois.
  - `GET /v2/prices/nearest-places-matrix` : prix vers les villes proches de l'origine et de la destination.
  - Fichiers de données : `https://api.travelpayouts.com/data/en/airports.json`, `cities.json`, `countries.json`, `airlines.json` (seed).
- Les liens profonds Aviasales portent le marqueur d'affiliation (`marker`) : ils servent de bouton « Réserver » en phase 1.
- Limite : l'API de recherche live d'Aviasales est réservée aux projets d'au moins 50 000 utilisateurs actifs mensuels. **Ne pas l'utiliser avant ce seuil.**

### 7.4 SerpApi — Google Flights live **[VÉRIFIER]**

- `GET https://serpapi.com/search?engine=google_flights` avec `departure_id`, `arrival_id` (plusieurs codes séparés par des virgules acceptés), `outbound_date`, `return_date`, `type` (1 AR, 2 AS, 3 multi-villes), `travel_class` (1 éco, 2 premium, 3 business, 4 first), `adults`, `currency=CHF`, `gl`, `hl=fr`, `stops`, `max_price`…
- AR : la 1re requête renvoie les allers avec un `departure_token` ; une 2e requête avec ce jeton renvoie les retours. **Compter 2 appels par AR vérifié.** Préférer vérifier deux allers simples quand l'itinéraire est en billets séparés.
- `booking_token` → options de réservation (vendeurs, prix) : utilisé seulement au clic « Réserver » (1 appel).
- `engine=google_flights_calendar` : calendrier de prix d'une route (pour la grille thermique, phase 2).
- `engine=google_travel_explore` : destinations depuis une origine avec prix (complément de l'Explore). Le cache SerpApi de ce moteur dure 1 h.
- Les vols renvoient des `extensions` (ex. lit plat, prise, wifi) → alimentent le score confort.
- Risque : c'est du scraping de Google opéré par SerpApi. Garder le fournisseur derrière l'interface, prévoir un remplaçant (SearchApi.io, Scrapingdog, ou autre) avec le même adaptateur.

### 7.5 seats.aero — award business / first (phase 3) **[VÉRIFIER]**

- API partenaire : `https://seats.aero/partnerapi/…`, en-tête `Partner-Authorization`. Endpoints : recherche en cache par route et dates, disponibilités en masse par programme, détail des trajets (`/trips/{id}`), recherche live (partenaires seulement).
- **Conditions** : la clé Pro personnelle est limitée à 1 000 appels par jour et à un usage non commercial ; un usage commercial demande un accord écrit.
- **Implémentation retenue** : chaque utilisateur connecte **son propre compte seats.aero Pro** via le flux OAuth2 de seats.aero ; Anywhen appelle l'API avec le jeton de l'utilisateur (`Partner-Authorization: Bearer seats:ota:…`). Pas de clé commerciale partagée tant qu'aucun accord n'est signé.
- Afficher : programme, miles requis, taxes, disponibilité « saver » vs dynamique, et la valeur obtenue par mile = (prix cash business − taxes) / miles.

### 7.6 Duffel (phase 4, optionnel)

Réservation directe. Facturation à la commande (environ 3 USD) + frais au-delà de 1 500 recherches par commande. **Ne jamais utiliser Duffel pour l'exploration.** Uniquement pour pricer et réserver un itinéraire déjà choisi.

### 7.7 Données ouvertes

- Aéroports : OurAirports (CSV, domaine public) + fichiers Travelpayouts.
- Trajets sol : seed manuel pour le cluster Genève (§20.3) ; plus tard API d'horaires ferroviaires (CFF/SBB open data, SNCF) si nécessaire.
- Fuseaux horaires : champ `timezone` des aéroports.

### 7.8 Fournisseurs exclus

- ITA Matrix : pas d'API publique, scraping contraire à ses conditions.
- Amadeus Self-Service : fermé depuis le 17 juillet 2026.
- Kiwi Tequila : plus d'inscription en libre-service.

---

## 8. Ingestion et jobs planifiés

Tous les jobs sont dans `apps/worker/src/jobs`, déclarés dans pg-boss avec `singletonKey` pour éviter les doublons. Horaires en Europe/Zurich.

| Job | Fréquence | Rôle |
|---|---|---|
| `fx-rates` | chaque jour 06:00 | Taux de change → `fx_rates` |
| `ingest-cluster-routes` | chaque nuit 01:00-05:00, réparti | Pour chaque aéroport du cluster × chaque destination de la liste « top 400 villes » [PARAMÈTRE] × 12 prochains mois : `grouped_prices` / `prices_for_dates` Travelpayouts, éco + business |
| `ingest-smart-hubs` | chaque nuit | Même chose depuis les hubs de positionnement (§9.4, levier 9) vers le monde |
| `ingest-demand` | toutes les heures | Rafraîchit les routes les plus cherchées des 7 derniers jours (pondéré par volume et volatilité) |
| `build-history` | chaque nuit 05:30 | Agrège `fare_quotes` → `fare_history` (3 niveaux de route) |
| `precompute-explore` | chaque nuit 06:00 | Lance le moteur en mode Explore pour le cluster × 12 mois × 4 durées × 2 cabines → `explore_matrix` |
| `evaluate-alerts` | toutes les 15 min | Évalue les alertes actives sur les nouveaux prix (§14) |
| `verify-search` | à la demande | Vérification live d'une recherche (§9.9) |
| `detect-anomalies` | toutes les 15 min (phase 4) | Erreurs tarifaires : prix < p05 × 0,6 de la route [PARAMÈTRE] |
| `prune-quotes` | chaque nuit | Supprime les quotes expirées > 30 jours |
| `refresh-meta` | chaque semaine | Images et tags des destinations, coût de séjour |

Règles d'ingestion :
- Respect strict des limites de débit de chaque API ; étaler sur la nuit.
- **Idempotence** : clé `(source, origin, destination, depart_date, return_date, cabin, carriers, price)` → upsert.
- Chaque prix est normalisé en CHF au taux du jour, `orig_price` / `orig_currency` conservés.

---

## 9. Le moteur de recherche

Package `packages/engine`. **Fonctions pures** : elles reçoivent un `GraphSnapshot` et des `SearchConstraints`, et renvoient des `Itinerary[]`. Aucune lecture de base ni appel réseau dans ce package.

### 9.1 Contraintes d'entrée

```ts
export interface SearchConstraints {
  mode: 'known' | 'explore' | 'stopover';
  origins: { cluster?: string; airports?: string[]; includeNearby: boolean; maxGroundMin: number };
  destinations?: {                  // absent en mode explore
    cities?: string[]; airports?: string[]; countries?: string[]; regions?: string[];
    includeNearby: boolean;         // aéroports proches à l'arrivée + open-jaw
  };
  dates: {
    departFrom: string; departTo: string;   // fenêtre de départ
    stayMinDays?: number; stayMaxDays?: number;   // absent = aller simple
    weekdaysOnly?: number[];        // 0-6, optionnel
    returnLatest?: string;
  };
  travelers: { adults: number; children?: number };
  cabin: 'economy' | 'premium' | 'business' | 'first';
  mixedCabin?: { enabled: boolean; premiumAboveHours: number };
  budget?: { maxTotalCents?: number; perPerson: boolean };
  stopovers: { maxLong: 0 | 1 | 2; minNights: number; maxNights: number; countStayCost: boolean };
  allowSelfTransfer: boolean;
  maxStopsPerDirection: number;     // escales courtes (correspondances)
  maxTravelHoursPerDirection?: number;
  bags: { cabin: number; checked: number };
  tags?: string[];                  // envies en mode explore
  nationalities: string[];          // pour visas
  prefs: { avoidOvernightAirport: boolean; avoidLowCostWithoutBag: boolean; likesStopovers: boolean };
  levers?: Partial<Record<LeverId, boolean>>;   // tout activé par défaut
}
```

### 9.2 Sortie

```ts
export interface Itinerary {
  id: string;                        // hash stable du contenu
  legs: Leg[];                       // dans l'ordre chronologique
  tickets: Ticket[];                 // regroupement des segments par billet
  directions: { outbound: Leg[]; inbound?: Leg[] };
  cost: CostBreakdown;               // §9.6
  durationMin: { outbound: number; inbound?: number };
  dealScore: number | null;          // 0-100
  dealConfidence: number;            // 0-1
  levers: LeverApplied[];            // ce qui a été utilisé + économie de chacun
  risk: { selfTransfer: boolean; minConnectionMin: number; overnightAirport: boolean; score: number };
  comfort?: { score: number; lieFlatHours: number };
  cabinComparison?: { economy?: number; premium?: number; business?: number; ratioBusinessEco?: number };
  freshness: { oldestObservedAt: string; verified: boolean; confidence: number };
  visas: { country: string; status: 'ok' | 'check' | 'required' }[];
  explanation: string[];             // phrases prêtes à afficher
}

export type Leg =
  | { kind: 'flight'; fareQuoteId?: number; from: string; to: string; depart: string; arrive: string; carrier: string; flightNo?: string; cabin: Cabin; aircraft?: string }
  | { kind: 'ground'; from: string; to: string; mode: 'train' | 'bus' | 'car' | 'shuttle'; durationMin: number; priceCents: number }
  | { kind: 'stay'; city: string; nights: number; estCostCents: number; isOfficialStopover: boolean };
```

### 9.3 Le graphe temporel

- **Nœud** = `(code, jour)` où code = aéroport. Un nœud virtuel `SOURCE` relié à tous les aéroports d'origine (via trajets sol), un nœud `SINK` relié à toutes les arrivées acceptées.
- **Arêtes** :
  - `flight` : une ligne de `fare_quotes` valide (non expirée ou historique froid si demandé), ou un billet complet A→B avec escales courtes incluses.
  - `ground` : `ground_links` (dans le cluster et entre villes d'open-jaw ; trajets ≤ `maxGroundMin`).
  - `stay` : du nœud `(X, j)` vers `(X, j+n)` pour n ∈ [minNights, maxNights], seulement si X est une ville d'escale candidate (hub avec ≥ 2 sorties vers la zone de destination).
  - `transfer` : correspondance dans le même aéroport ou entre aéroports d'une même ville, avec temps minimum (§9.5).
- Construction : `buildGraph(snapshot, constraints)` filtre les quotes sur la fenêtre de dates ± 1 jour, les cabines utiles, les routes qui peuvent mener à la destination (pré-élagage géographique : on rejette une arête qui éloigne de la destination de plus de 40 % de la distance directe [PARAMÈTRE], sauf vers un hub de positionnement connu).

Le `GraphSnapshot` est chargé par le worker depuis Postgres et gardé en mémoire (rechargé toutes les 15 min) ; les Route Handlers chargent un sous-graphe filtré par les origines et la fenêtre de dates.

### 9.4 Les 13 leviers

Chaque levier est une fonction `(graph, constraints) => candidats` ou une règle de construction du graphe. Chacun est **désactivable** et **testé séparément**.

| ID | Levier | Implémentation |
|---|---|---|
| `L01_flexDates` | Dates flexibles | Toute la fenêtre est explorée ; les durées de séjour [min, max] sont parcourues. |
| `L02_nearbyAirports` | Aéroports proches | Arêtes `ground` depuis `SOURCE` vers chaque aéroport du cluster ; même chose à l'arrivée (aéroports à moins de `maxGroundMin` de la destination). |
| `L03_openJaw` | Open-jaw | Destination « zone » : arrivée en A, départ de B, avec arête `ground` A→B (ou vol court) et séjour réparti. Seulement si A et B sont à < 600 km [PARAMÈTRE] ou dans le même pays. |
| `L04_splitOneWays` | 2 allers simples | Pour chaque AR candidat, on compare au meilleur couple (AS aller, AS retour) toutes compagnies confondues. |
| `L05_selfTransfer` | Billets séparés | Chaîne de billets indépendants via un hub intermédiaire, avec temps de correspondance « séparé » (§9.5). Requiert `allowSelfTransfer`. |
| `L06_virtualInterline` | Interlining virtuel | Généralisation de L05 à 2 hubs max. |
| `L07_longStopover` | Escale longue volontaire | Arêtes `stay` dans les hubs candidats ; coût du séjour compté si `countStayCost`. |
| `L08_officialStopover` | Programmes stopover | Si un billet passe par un hub listé dans `stopover_rules` avec la compagnie correspondante, l'arête `stay` est marquée « officielle » et son surcoût de billet = `extra_cost_cents`. |
| `L09_positioningHubs` | Hubs de positionnement | Liste `smart_hubs` par région de destination, calculée chaque nuit : hubs dont le p25 vers la région est ≥ 20 % sous celui du cluster [PARAMÈTRE]. On ajoute vol (ou train) de positionnement + long-courrier depuis le hub. |
| `L10_exDeparture` | Départs ex- | Comme L09 mais le **billet entier** (aller et retour) part et revient au hub étranger, avec deux positionnements. Prioritaire en business. |
| `L11_fifthFreedom` | 5e liberté | Les routes de `fifth_freedom_routes` sont injectées comme arêtes privilégiées ; tag dans l'explication. |
| `L12_marketCurrency` | Marché et devise | Une même route peut avoir des quotes de plusieurs `market` ; on garde le moins cher **réservable depuis la Suisse** (pas de restriction de résidence connue), et on affiche le marché. |
| `L13_errorFares` | Erreurs tarifaires | Signal d'anomalie (prix < p05 × 0,6) : badge « Prix anormal — peut être annulé » et alerte immédiate. |

### 9.5 Règles de correspondance

| Cas | Temps minimum [PARAMÈTRE] |
|---|---|
| Même billet, même aéroport | celui de la compagnie (donnée du fournisseur), sinon 60 min |
| Billets séparés, même aéroport, bagage cabine seul | 3 h |
| Billets séparés avec bagage en soute | 4 h |
| Billets séparés, arrivée après 20:00 | correspondance le lendemain ou + 1 h |
| Changement d'aéroport dans la même ville | durée du trajet sol + 3 h |
| Long-courrier vers billet séparé | + 1 h supplémentaire |

Nuit en aéroport : correspondance entre 23:00 et 06:00 → `overnightAirport = true`, pénalité (§9.6) ou exclusion si `avoidOvernightAirport`.

### 9.6 Coût total réel

```
total = Σ prix_billets
      + Σ bagages_estimés            (si baggageIncluded = false et bags.checked > 0 : forfait par compagnie low-cost, table baggage_fees [PARAMÈTRE])
      + Σ trajets_sol
      + Σ nuits_forcées              (correspondance de nuit hors aéroport : prix hôtel moyen de la ville)
      + λ × risque                   (λ = 60 CHF par billet séparé + 0,5 CHF par minute de marge sous 4 h [PARAMÈTRE])
      − β × bonus_escale             (β = 0 si l'utilisateur n'aime pas les escales ; sinon 25 CHF par nuit d'escale volontaire [PARAMÈTRE])
      + coût_séjour_escale           (si countStayCost : daily_cost_cents × nuits)
```

Le prix affiché en gros est **le total réel** ; la décomposition est visible dans la page détail. Le prix « billets seuls » est affiché en petit.

### 9.7 Deal Score

1. Choisir la distribution de référence dans `fare_history` : clé (route, cabine, mois de départ, tranche de délai, type de voyage). Si `n < 30` au niveau aéroports, remonter au niveau pays, puis région.
2. Calculer le percentile `p` du prix billets (hors trajets sol) dans cette distribution (interpolation entre p05, p10, p25, p50, p75).
3. `dealScore = round(100 × (1 − p))`, borné [0, 100].
4. `dealConfidence = min(1, n / 200) × confiance_du_prix (§7.1)`.
5. Étiquettes : ≥ 90 « Exceptionnel », ≥ 75 « Très bon », ≥ 60 « Bon », sinon pas d'étiquette.

Pour les itinéraires composés, la référence est le **meilleur billet simple** de la même paire origine principale → destination principale (le gain vient précisément des leviers).

### 9.8 Référence et explication

- **Référence** = meilleur aller-retour (ou aller simple) sans levier depuis l'aéroport principal du cluster (`home_iata`) vers l'aéroport principal de la destination, aux mêmes dates que le résultat ± 3 jours, même cabine. Si aucune donnée : p50 de `fare_history`.
- `economie_totale = reference − total`.
- Attribution par levier : on recalcule le meilleur itinéraire **en désactivant chaque levier utilisé un par un** (contrefactuel, sur le graphe déjà construit, donc peu coûteux). L'économie attribuée au levier = coût sans le levier − coût avec. Normaliser pour que la somme = économie totale.
- `explanation` : phrases générées par gabarits (pas de LLM), ex. :
  - « Départ de Milan-Malpensa : −180 CHF (4 h de train depuis Genève inclus) »
  - « 3 nuits à Istanbul en chemin : −140 CHF »
  - « Deux allers simples sur deux compagnies : −95 CHF »

### 9.9 Algorithme de recherche

Recherche **multi-critères par étiquettes (label-setting)** sur le graphe temporel, critères minimisés : `(coût, durée, inconfort, risque)`.

```
function search(graph, C):
  frontier ← file de priorité sur score scalaire s(label)   // s = coût + α·durée + γ·inconfort + λ·risque
  push label(SOURCE, cost=0, …)
  bags[node] ← ensemble de Pareto des labels arrivés à node
  while frontier non vide and expansions < MAX_EXPANSIONS:
    L ← pop(frontier)
    if L.node == SINK: results.add(L); continue
    if lowerBound(L) > worstKeptResult(K): continue          // élagage
    for e in outgoing(L.node) filtrées par contraintes(L, C):
      L' ← extend(L, e)
      if violates(L', C): continue
      if dominated(L', bags[L'.node]): continue
      bags[L'.node].insertAndPrune(L')
      push L'
  return topK(results, K)
```

- `lowerBound(L)` = coût courant + **coût minimal connu** du nœud courant jusqu'à `SINK` (précalculé par un Dijkstra inverse sur le seul critère coût).
- `MAX_EXPANSIONS` = 200 000 [PARAMÈTRE] ; K = 200 candidats avant re-classement.
- Mode **known** : SINK = aéroports de destination (+ proches). Aller, puis retour comme 2e recherche couplée (contrainte de durée de séjour), puis assemblage des meilleures paires ; comparaison avec les AR complets (L04).
- Mode **explore** : on lit d'abord `explore_matrix` (instantané) ; si l'utilisateur affine, recherche en faisceau (**beam search**, largeur B = 64 [PARAMÈTRE]) depuis SOURCE vers toutes les villes de `destinations_meta` correspondant aux tags, profondeur max 4 arêtes vol.
- Mode **stopover** : identique à known avec `stopovers.maxLong ≥ 1` et β > 0.
- Durée cible : < 400 ms pour un mode known sur un cluster de 6 aéroports et une fenêtre de 90 jours (sur une machine 2 vCPU). Mesurer en benchmark (§17).

### 9.10 Diversité et classement final

1. Trier par `scoreFinal = dealScore pondéré × confiance − pénalités`, ou selon le tri choisi.
2. Re-classement **MMR** (maximal marginal relevance) : pénaliser un résultat trop proche d'un résultat déjà retenu (même destination + même compagnie principale + dates à ± 2 jours). λ_MMR = 0,7 [PARAMÈTRE].
3. Garder 50 résultats affichables, dont les 20 premiers candidats à la vérification.

### 9.11 Vérification live (budget)

- Budget par recherche [PARAMÈTRE] : Free 6 appels, Pro 30, Business 40.
- Ordre de vérification : trier les candidats par **valeur de l'information** = `(gain_potentiel_vs_rang_suivant) × (1 − confiance)`. Un candidat vérifié il y a < 45 min (cache chaud partagé) n'est pas revérifié.
- Pour chaque candidat, vérifier chaque billet (1 appel AS, 2 appels AR). Mettre à jour la quote (`verified=true`, nouveau prix), recalculer le total et le Deal Score, émettre l'événement SSE.
- Si un prix a augmenté de > 10 % : marquer `changed`, relancer un mini-tour de recherche sur le graphe mis à jour pour proposer une alternative.
- Les prix vérifiés sont réinjectés dans `fare_quotes` (bénéfice pour tous).

### 9.12 Module business (phase 3)

- Toute recherche business lance aussi la même recherche en éco (cache uniquement) pour calculer `ratioBusinessEco`.
- **Cabine mixte** : pour chaque itinéraire éco, essayer de remplacer chaque segment de durée ≥ `premiumAboveHours` par sa version business (si quote disponible). Afficher le surcoût et le gain de confort.
- **Score confort** : `cabin_products` (lit plat 40 pts, accès direct couloir 20, porte 10, wifi 10, âge cabine ≤ 5 ans 10, extensions Google Flights 10) ; à défaut, valeur moyenne de la compagnie.
- **Prix par heure de lit plat** = prix business ÷ heures de vol de nuit en lit plat.
- Leviers prioritaires en business : L10, L11, L12, puis L09.
- **Miles** : si l'utilisateur a connecté seats.aero, pour les meilleurs résultats, requête award sur les segments long-courriers ; afficher l'option miles et `valeur_par_mile`.

---

## 10. Recherche en langage naturel

- Endpoint `POST /api/parse-query` : `{ text, locale, profileDefaults }` → `SearchConstraints` partiel + `clarifications[]`.
- Modèle : `claude-haiku-5-5` via l'API Anthropic, **sortie JSON forcée** (outil avec schéma JSON dérivé du schéma Zod `SearchConstraints`). Température 0.
- Le prompt système contient : la date du jour, le cluster de l'utilisateur, la liste des tags autorisés, les règles d'interprétation (« en janvier » = 1er au 31 janvier de l'année à venir la plus proche ; « 2 semaines » = séjour 12 à 16 jours ; « pas cher » = pas de contrainte de budget, tri par prix ; « à deux » = 2 adultes…).
- La sortie est **toujours revalidée par Zod**. Les champs invalides sont ignorés et signalés.
- L'interface affiche les contraintes comprises sous forme de **puces modifiables** avant de lancer la recherche (ou lance directement si confiance élevée, l'utilisateur peut corriger ensuite).
- Coût par requête suivi dans `provider_usage` (provider = 'anthropic').
- Exemples de tests (fixtures) : 30 phrases variées avec la sortie attendue.

---

## 11. API interne

Route Handlers Next.js sous `/api`. Toutes les entrées et sorties sont validées par les schémas de `packages/contracts`. Auth par session Supabase (cookie). Limitation de débit par IP et par utilisateur (Upstash Ratelimit ou table Postgres).

| Méthode | Route | Description | Auth |
|---|---|---|---|
| POST | `/api/parse-query` | Langage naturel → contraintes | facultative (limite plus basse si anonyme) |
| POST | `/api/search` | Lance une recherche ; renvoie `{ searchId }` | facultative |
| GET | `/api/search/:id` | État et résultats courants | propriétaire ou anonyme avec jeton |
| GET | `/api/search/:id/stream` | **SSE** : `results` (lot initial), `result_update`, `result_new`, `budget`, `done`, `error` | idem |
| GET | `/api/explore` | Lecture de `explore_matrix` (+ filtres) | facultative |
| GET | `/api/itinerary/:id` | Détail d'un itinéraire (avec historique de prix de la route) | facultative |
| POST | `/api/itinerary/:id/cabins` | Comparaison des cabines (déclenche des appels selon le plan) | connecté |
| POST | `/api/book/:id` | Vérifie si nécessaire, journalise le clic, renvoie l'URL affiliée | facultative |
| GET | `/api/airports?q=` | Autocomplétion (aéroports, villes, pays, régions) | publique |
| GET/POST/PATCH/DELETE | `/api/alerts` | CRUD alertes | connecté |
| GET/POST/DELETE | `/api/saved` | Voyages sauvegardés | connecté |
| GET/PATCH | `/api/me` | Profil | connecté |
| POST | `/api/billing/checkout` | Session Stripe Checkout | connecté |
| POST | `/api/billing/portal` | Portail client Stripe | connecté |
| POST | `/api/webhooks/stripe` | Webhook Stripe (signature vérifiée) | Stripe |
| GET | `/api/oauth/seats-aero/callback` | Retour OAuth seats.aero | connecté |

Format d'erreur unique : `{ error: { code, message, details? } }`, codes HTTP standards. Les événements SSE sont typés (union discriminée `type`).

---

## 12. Frontend

Design : voir `design/DESIGN.md`. Mobile d'abord, puis desktop (≥ 1024 px : liste de résultats à gauche, détail à droite).

### 12.1 Routes

| Route | Écran | Rendu |
|---|---|---|
| `/` | Landing (réf. 05) | SSG + ISR |
| `/tarifs`, `/comment-ca-marche`, `/business`, `/faq` | Marketing | SSG |
| `/mentions-legales`, `/confidentialite`, `/cgu` | Légal | SSG |
| `/connexion`, `/inscription`, `/mot-de-passe` | Auth (réf. 03) | client |
| `/bienvenue` | Onboarding 3 étapes | client |
| `/app` | Recherche (réf. 01) | client |
| `/app/explorer` | Globe Surprends-moi | client |
| `/app/resultats/[searchId]` | Résultats en direct (réf. 04) | client + SSE |
| `/app/voyage/[itineraryId]` | Détail (réf. 01 droite, 02) | SSR + client |
| `/app/calendrier` | Grille thermique | client |
| `/app/alertes` | Alertes | client |
| `/app/favoris` | Voyages sauvegardés | client |
| `/app/profil` | Profil, abonnement, comptes connectés | client |

### 12.2 Comportements clés

- **Barre de recherche** : un seul champ. Si le texte ressemble à une phrase → `/api/parse-query`, sinon autocomplétion de lieu. Bouton filtre (citron) ouvre la feuille des contraintes détaillées.
- **Résultats** : squelettes de cartes d'embarquement pendant le chargement, puis cascade. Chaque carte montre un état : `cache` (badge orange « vu il y a 6 h »), `verifying` (petite animation), `verified` (coche citron), `changed` (ancien prix barré), `unavailable` (grisée, repliée en bas).
- **Carte d'embarquement** : couleur attribuée par rang (lime, violet, rose, ciel, sable en boucle). IATA de départ et d'arrivée principales, pastille durée totale, dates, talon : total réel, Deal Score, nombre d'escales, badges (Business accessible, Escale offerte, Billets séparés, Prix anormal).
- **Détail** : tuiles en grille 3 × 2 (Deal Score, Durée, Escales, Confort, Bagages, Risque), « Pourquoi c'est moins cher », frise, historique de prix (graphique, 12 derniers mois), visas, boutons de réservation par billet.
- **Globe** : points des destinations ; survol = carte mini ; clic = feuille du bas avec les 3 meilleures options ; curseur budget filtre en direct (côté client sur les données déjà chargées).
- **Calendrier** : grille aller (lignes) × durée (colonnes) colorée par percentile ; clic = recherche précise.
- **États vides et erreurs** : chaque écran a un état vide illustré et un message utile (ex. « Rien sous 600 CHF. Le meilleur est à 690 CHF le 14 mars, je te préviens s'il baisse ? »).
- **PWA** : manifeste, icônes, service worker (cache des pages statiques, notifications push).
- **i18n** : `next-intl`, français par défaut, anglais en phase 4. Formats suisses (`fr-CH` : 1 234,50 CHF ; dates « 14 mars 2027 »).
- **Analytics** (PostHog, consentement préalable) : `search_started`, `results_shown`, `result_verified`, `itinerary_opened`, `cabin_switched`, `book_clicked`, `alert_created`, `plan_upgraded`.

### 12.3 Accessibilité et qualité

- WCAG 2.2 AA. Navigation clavier complète, lecteurs d'écran (le globe a une liste alternative).
- Lighthouse mobile ≥ 90 en performance et accessibilité sur `/` et `/app`.
- Images en AVIF/WebP via `next/image`, photos de destinations libres de droits (Unsplash API ou banque achetée) avec attribution si requise.

---

## 13. Comptes, abonnements, affiliation

### 13.1 Auth

Supabase Auth : e-mail + mot de passe, lien magique, Google, Apple. Écrans selon la réf. 03. Recherche possible sans compte (3 recherches par jour [PARAMÈTRE]), compte requis pour alertes, favoris, vérifications étendues.

### 13.2 Plans [PARAMÈTRE, prix à valider]

| Plan | Prix indicatif | Droits |
|---|---|---|
| Free | 0 | Recherches sur cache, Deal Score, 6 vérifications live par recherche, 2 alertes (quotidiennes), explore limité à 3 mois |
| Pro | 7 CHF / mois ou 59 CHF / an | 30 vérifications / recherche, explore complet, escales longues, billets séparés, 20 alertes instantanées, erreurs tarifaires |
| Business | 17 CHF / mois ou 149 CHF / an | Tout Pro + module business, cabine mixte, départs ex-, 5e liberté, seats.aero, 40 vérifications / recherche |

- Stripe Checkout + Customer Portal ; webhook → `profiles.plan`. Essai gratuit 7 jours [PARAMÈTRE].
- Contrôle des droits côté serveur uniquement (`packages/config/entitlements.ts`).
- TVA : prévoir Stripe Tax (Suisse et UE).

### 13.3 Affiliation

- Phase 1 : liens profonds Aviasales / Travelpayouts avec `marker`. Phase 2+ : ajouter d'autres partenaires disponibles via Travelpayouts (agences, compagnies).
- `POST /api/book/:id` journalise le clic dans `outbound_clicks` avant la redirection.
- Mention claire dans l'interface et les CGU : « Anywhen peut toucher une commission, sans surcoût pour toi. »

---

## 14. Alertes et notifications

- Une alerte = des `SearchConstraints` + un seuil (`max_total_cents`, `min_deal_score`, `max_ratio_business_eco`).
- `evaluate-alerts` : pour chaque alerte active, relance le moteur **sur les données en base seulement** (aucun appel live), compare au seuil et à `last_best_cents` (n'envoyer que si amélioration ≥ 5 % [PARAMÈTRE]). Si déclenchée : 1 vérification live du meilleur résultat avant envoi (si budget), puis notification.
- Canaux : e-mail (Resend, gabarit React Email aux couleurs du design), Web Push (PWA), Telegram (l'utilisateur lie son compte via `/start <code>`).
- Anti-spam : max 3 notifications par alerte et par jour, regroupement quotidien possible.
- Lien de désinscription en un clic dans chaque e-mail.

---

## 15. Sécurité, conformité, exclusions

### 15.1 Sécurité

- Secrets uniquement en variables d'environnement (§19), jamais dans le code ni côté client. Les clés fournisseurs ne sortent jamais du serveur.
- RLS Supabase partout ; le rôle service n'est utilisé que par le worker et les Route Handlers qui en ont besoin.
- Jetons OAuth seats.aero **chiffrés** au repos.
- Validation Zod de toutes les entrées ; en-têtes de sécurité (CSP stricte, HSTS) ; protection CSRF sur les mutations ; limitation de débit.
- Webhooks Stripe : vérification de signature.
- Dépendances : Dependabot / Renovate, `pnpm audit` en CI.

### 15.2 Données personnelles (nLPD suisse, RGPD)

- Hébergement en Europe. Registre des traitements. Politique de confidentialité claire.
- Consentement pour l'analytics (bannière avec refus aussi simple que l'acceptation).
- Export et suppression du compte depuis le profil.
- Nationalité et programmes de fidélité : uniquement pour les calculs, jamais partagés.

### 15.3 Exclusions volontaires (ne jamais implémenter)

- **Hidden city / skiplagging** : contraire aux conditions des compagnies, risque d'annulation du reste du billet et de sanctions.
- **Fuel dumping** et autres manipulations de construction tarifaire.
- **Scraping direct** de sites de compagnies, d'agences ou d'ITA Matrix.
- Contournement de restrictions de résidence d'un marché (L12 ne garde que des tarifs réservables depuis la Suisse).

### 15.4 Avertissements produit obligatoires

- Billets séparés : bannière rouge sur la carte et dans le détail, avec la marge appliquée et le conseil d'assurance correspondance.
- Erreur tarifaire : « Ce prix peut être annulé par la compagnie. Attends la confirmation avant de réserver hôtel ou train. »
- Visas : « Information indicative, vérifie auprès des autorités avant de partir. »
- Prix du cache : âge visible et confiance.

---

## 16. Performance et observabilité

| Mesure | Cible [PARAMÈTRE] |
|---|---|
| 1er lot de résultats (`results` SSE) | p75 < 1,5 s, p95 < 3 s |
| Moteur mode known (benchmark) | < 400 ms |
| Explore (lecture matrice) | < 300 ms |
| Fin de vérification live | < 20 s |
| LCP landing mobile | < 2,0 s |
| Coût live moyen par recherche | < 0,05 CHF |
| Disponibilité | 99,5 % |

- Sentry sur web et worker, avec traces des recherches.
- Tableau de bord interne `/admin` (rôle admin) : appels et coûts par fournisseur et par jour, taux de prix tenus, nombre de quotes par niveau, file de jobs, recherches lentes, alertes envoyées.
- Logs JSON structurés avec `searchId` comme identifiant de corrélation.

---

## 17. Tests et qualité

- **Unitaires (Vitest)** — `packages/engine` couvert à ≥ 90 % de lignes :
  - un fichier de test par levier, avec un mini-graphe de fixture qui prouve que le levier trouve l'économie attendue et qu'il ne s'active pas quand il est désactivé ;
  - règles de correspondance (§9.5), coût total (§9.6), Deal Score (§9.7) avec distributions de test, attribution contrefactuelle (§9.8), domination de Pareto, élagage, MMR.
- **Fournisseurs** : tests d'adaptateur sur réponses enregistrées (`fixtures/`), MSW pour simuler erreurs, limites de débit et lenteurs.
- **Parsing LLM** : 30 phrases de référence (§10), exécutées en CI seulement si `ANTHROPIC_API_KEY` est présent, sinon ignorées.
- **Intégration** : base Supabase locale (`supabase start`), migrations + seed, puis scénario complet `POST /api/search` → SSE → résultats.
- **E2E (Playwright)** : parcours recherche → résultats → détail → réserver (MockProvider) ; création d'alerte ; inscription et passage en Pro (Stripe en mode test).
- **Benchmark** : `pnpm bench:engine` sur un snapshot réaliste (≥ 500 000 quotes) ; échec CI si régression > 20 %.
- **CI GitHub Actions** : lint, typecheck, tests unitaires, intégration, build, e2e sur PR ; déploiement preview Vercel.
- **Revue visuelle** : capture Playwright des écrans clés comparée aux références (contrôle humain).

---

## 18. Plan de développement

Chaque phase se termine par une démo et la validation de sa DoD.

### Phase 0 — Fondations

- [ ] Monorepo pnpm + Turborepo, TypeScript strict, ESLint, Prettier, Vitest, Playwright, CI.
- [ ] Supabase : projet, migrations §6, RLS, types générés.
- [ ] `packages/ui` : tokens et composants de `design/DESIGN.md` (GlassPanel, PillButton, CategoryChip, FeatureTile, BottomNav, BoardingPassCard, DealScoreGauge, Badge, DayPicker, TripTimeline, CabinSwitch) + page Storybook ou `/dev/ui`.
- [ ] Auth (écrans réf. 03), onboarding, profil minimal.
- [ ] `packages/providers` : interface, registry, `MockProvider`, fixtures.
- [ ] Seed : aéroports, cluster Genève, trajets sol, destinations top 400 avec tags.
- [ ] Worker : squelette pg-boss, job `fx-rates`.

**DoD 0** : `pnpm dev` démarre web + worker ; on peut créer un compte ; `/dev/ui` montre tous les composants fidèles aux références ; CI verte.

### Phase 1 — MVP « Je sais où »

- [ ] Adaptateur Travelpayouts (§7.3) + jobs `ingest-cluster-routes`, `ingest-demand`, `build-history`, `prune-quotes`.
- [ ] Moteur : graphe, L01, L02, L04, coût total, Deal Score, référence et explication, MMR.
- [ ] `/api/search`, `/api/search/:id/stream` (lot initial cache seulement), `/api/itinerary/:id`, `/api/book/:id`, `/api/airports`.
- [ ] Écrans : recherche, résultats (cartes d'embarquement), détail, landing.
- [ ] Affiliation Aviasales + suivi des clics.
- [ ] Légal : mentions, confidentialité, CGU (textes à faire relire).

**DoD 1** : depuis le cluster Genève, une recherche sur 90 jours vers 10 destinations tests renvoie des résultats en < 1,5 s avec Deal Score et explications ; au moins un cas de test où « départ de Milan » ou « 2 allers simples » bat le direct GVA ; 50 testeurs invités.

### Phase 2 — V1 « Explorer »

- [ ] Adaptateur SerpApi (§7.4) + job `verify-search` + budget + événements SSE complets.
- [ ] Leviers L03, L05, L06, L07, L08, L09, L12 ; règles de correspondance ; visas.
- [ ] Mode explore : `precompute-explore`, `/api/explore`, écran globe.
- [ ] Langage naturel (§10).
- [ ] Calendrier thermique (SerpApi calendar ou cache).
- [ ] Alertes (§14) : e-mail, push, Telegram.
- [ ] Stripe : plans Free / Pro, droits.
- [ ] `/admin` : coûts et santé.

**DoD 2** : lancement public en Suisse romande ; coût live moyen < 0,05 CHF par recherche mesuré sur 7 jours ; ≥ 85 % des prix vérifiés tiennent jusqu'au clic.

### Phase 3 — V2 « Business »

- [ ] Recherche business + comparaison des cabines + ratio + badge.
- [ ] Cabine mixte, score confort (`cabin_products` seed pour les 30 compagnies principales), prix par heure de lit plat.
- [ ] Leviers L10, L11 (seed `fifth_freedom_routes`).
- [ ] OAuth seats.aero, option miles, valeur par mile.
- [ ] Plan Business.

**DoD 3** : pour 20 routes long-courriers test, Anywhen affiche au moins une option business avec ratio < 2,5× ou une option via départ ex- / 5e liberté quand elle existe dans les données.

### Phase 4 — V3 « Pro »

- [ ] L13 erreurs tarifaires temps réel + alertes immédiates.
- [ ] « Acheter ou attendre » (modèle simple sur `fare_history` : probabilité de baisse avant la date limite).
- [ ] Clusters supplémentaires (Lausanne-Sion, Zurich, Lyon, Paris…), choix du cluster dans le profil.
- [ ] Anglais.
- [ ] Duffel (si le volume le justifie).

---

## 19. Variables d'environnement

```bash
# Web + worker
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=                    # connexion directe Postgres pour pg-boss

# Fournisseurs
TRAVELPAYOUTS_TOKEN=
TRAVELPAYOUTS_MARKER=
SERPAPI_KEY=
SEATS_AERO_CLIENT_ID=
SEATS_AERO_CLIENT_SECRET=
DUFFEL_TOKEN=                    # phase 4
ALLOW_LIVE_PROVIDERS=false       # true seulement en prod ou test manuel
DAILY_LIVE_BUDGET_CHF=20

# IA
ANTHROPIC_API_KEY=

# Paiement
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRICE_PRO_MONTHLY=
STRIPE_PRICE_PRO_YEARLY=
STRIPE_PRICE_BUSINESS_MONTHLY=
STRIPE_PRICE_BUSINESS_YEARLY=

# Notifications
RESEND_API_KEY=
EMAIL_FROM="Anywhen <alertes@anywhen.app>"
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
TELEGRAM_BOT_TOKEN=

# Observabilité
SENTRY_DSN=
NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=https://eu.posthog.com

# Chiffrement
TOKEN_ENCRYPTION_KEY=            # 32 octets base64
```

Fournir `.env.example` complet. Le web et le worker refusent de démarrer si une variable requise manque (validation Zod au démarrage).

---

## 20. Données de seed

### 20.1 Aéroports

OurAirports (`airports.csv`) filtré sur `large_airport` et `medium_airport` avec code IATA et service régulier, complété par `cities.json` Travelpayouts pour les codes villes.

### 20.2 Cluster Genève (`gva`)

| IATA | Aéroport | Rôle |
|---|---|---|
| GVA | Genève | principal (`home_iata`) |
| LYS | Lyon Saint-Exupéry | proche |
| BSL | Bâle-Mulhouse (EuroAirport, aussi MLH) | proche |
| ZRH | Zurich | proche |
| MXP | Milan Malpensa | proche, fort en long-courrier |
| TRN | Turin | proche |
| BRN | Berne | petit, optionnel |

Champs `max_ground_min` par défaut : 300 min (pour inclure MXP).

### 20.3 Trajets sol depuis Genève **[À VÉRIFIER — valeurs approximatives à confirmer avant prod]**

| De | Vers | Mode | Durée approx. | Prix |
|---|---|---|---|---|
| GVA | LYS | bus / voiture | ~2 h | à renseigner |
| GVA | ZRH | train | ~2 h 45 | à renseigner |
| GVA | BSL | train + bus | ~3 h | à renseigner |
| GVA | MXP | train via Milan / voiture | ~4 h | à renseigner |
| GVA | TRN | voiture | ~3 h | à renseigner |
| GVA | BRN | train | ~2 h | à renseigner |

Prix inconnu → estimation `0,25 CHF/km` (train) ou `0,70 CHF/km` voiture + parking [PARAMÈTRE], signalée « estimation » dans l'interface.

### 20.4 Règles stopover et 5e liberté

À remplir à la main avec sources (`source_url`, `verified_at`) avant d'activer L08 et L11. Exemples à vérifier : Icelandair (Reykjavik), TAP (Lisbonne, Porto), Turkish Airlines (Istanbul), Emirates Milan–New York. **Ne pas activer une règle sans source vérifiée.**

### 20.5 Destinations

Top 400 villes (par volume de recherche Travelpayouts depuis la Suisse et la France voisine) avec tags, mois idéaux, coût de séjour journalier estimé (à sourcer), image.

---

## 21. Questions ouvertes et journal des décisions

### Questions ouvertes (à trancher par Steven)

1. Nom Anywhen : vérifier Swissreg (IPI), EUIPO / TMview et USPTO avant le lancement. Une demande américaine « ANYWHEN » est en cours depuis mars 2025 en classe 35 (site de comparaison de devis) : à évaluer avec un conseil en marques. Choisir le domaine (anywhen.app, anywhen.travel, getanywhen.com…) et réserver les pseudos réseaux.
2. Prix des plans et durée de l'essai.
3. Budget mensuel maximal pour SerpApi au lancement.
4. Clusters d'origine après Genève, et ordre.
5. Banque d'images pour les destinations (Unsplash gratuit ou achat).
6. Ajout d'un partenaire d'assurance correspondance (affiliation) ?

### Journal des décisions

| Date | Décision | Raison |
|---|---|---|
| 2026-12-03 | TypeScript partout, moteur en package pur | Un seul langage, testabilité |
| 2026-12-03 | pg-boss plutôt que Redis/BullMQ au départ | Moins d'infra |
| 2026-12-03 | seats.aero via OAuth de l'utilisateur | Conditions d'usage non commercial de la clé Pro |
| 2026-12-03 | Nom retenu : Anywhen (remplace Voltige), cible nomades digitaux | Choix de Steven ; nom international, dit la promesse des dates libres |
| 2026-12-03 | Affiliation avant réservation directe | Pas de contrainte de ratio recherches/commande, pas de statut d'agence |
| 2026-12-03 | Projet Supabase existant « Anywhen Travel » (Francfort, Postgres 17) réutilisé au lieu d'en créer un | Il existait déjà, vide, dans l'organisation Anywhen |
| 2026-12-03 | Pas de Supabase local dans l'environnement de développement cloud ; migrations et seed testés sur un Postgres 16 nu avec un stub du schéma `auth` (`packages/db/scripts/local-auth-stub.sql`) | Les images Docker de Supabase ne sont pas téléchargeables depuis cet environnement |
| 2026-12-03 | Types de la base générés par `packages/db/scripts/gen-types.ts` (même format que `supabase gen types`) | La CLI Supabase a besoin de Docker |
| 2026-12-03 | TypeScript 5.9 (et non 7), Next.js 16, Zod 4, pg-boss 12 | Versions stables compatibles avec l'outillage (typescript-eslint) à cette date |
| 2026-12-03 | `profiles.max_ground_min` par défaut à 300 (le SQL du §6.3 dit 240) | Le §20.2 demande 300 min pour inclure Milan-Malpensa |
| 2026-12-03 | Droits par colonne sur `profiles` : l'utilisateur ne peut pas modifier `plan` ni `stripe_customer_id` ; les jetons de `connected_accounts` ne sont pas lisibles côté client | RLS ne filtre pas les colonnes ; les droits de plan se contrôlent côté serveur (§13.2) |
| 2026-12-03 | Tables ajoutées : `fx_rates`, `baggage_fees`, `smart_hubs` ; index unique d'idempotence sur `fare_quotes` | Citées aux §7.2, §9.6, §9.4 et §8 sans définition SQL au §6 |
| 2026-12-03 | `searches.user_id` en `on delete cascade` | Suppression de compte (§15.2) |
| 2026-12-03 | Seed destinations : 163 villes choisies à la main, coûts de séjour estimés et non sourcés. À compléter à 400 en phase 1 avec les volumes Travelpayouts | Pas d'accès à Travelpayouts en phase 0 ; ne pas présenter une estimation comme un fait |
| 2026-12-03 | Seed aéroports : fuseau dérivé des coordonnées (tz-lookup) ; code ville = métropoles connues, sinon code de l'aéroport ; région dérivée du pays | OurAirports ne fournit ni fuseau ni code ville ; `cities.json` de Travelpayouts affinera en phase 1 |
| 2026-12-03 | Trajets sol du cluster : durées approximatives du §20.3, prix laissés vides (estimation au km) | Aucun prix vérifié disponible |
| 2026-12-03 | Fixtures de la phase 0 synthétiques (générées, dates relatives), pas des réponses d'API enregistrées | Aucune clé fournisseur ; les réponses réelles seront enregistrées avec les adaptateurs (phases 1 et 2) |
| 2026-12-03 | `stopover_rules` et `fifth_freedom_routes` laissées vides ; flags L08 et L11 coupés | §20.4 : pas de règle sans source vérifiée |
| 2026-12-03 | Job pg-boss : file `exclusive` plutôt que `singletonKey` | Même effet (pas de doublon en file) avec l'API pg-boss 12 |
| 2026-12-03 | Travelpayouts, **confirmé** par la doc officielle : `GET /aviasales/v3/prices_for_dates` (paramètres `origin`, `destination`, `departure_at`, `return_at`, `one_way`, `unique`, `sorting`, `currency`, `token` ; réponse `data[]` avec `price`, `airline`, `departure_at`, `return_at`, `transfers`, `duration`, `link` relatif) ; existence de `get_latest_prices` et `grouped_prices` ; méthodes v1/v2 dépréciées ; HTTP 429 au-delà de la limite par minute, en-têtes `X-Rate-Limit` et `X-Rate-Limit-Remaining` | Vérification §7.3 par recherche web ; la doc et l'API ne sont pas joignables depuis l'environnement de dev |
| 2026-12-03 | Travelpayouts, **différent de la spec** : `prices_for_dates` ne filtre pas la classe et ne date pas chaque prix. Économie → `prices_for_dates` (`observed_at` = instant de l'appel, le prix peut avoir jusqu'à 48 h) ; business et first → `get_latest_prices` avec `trip_class` ; premium économie non couverte. `/v2/prices/month-matrix` et `nearest-places-matrix` non utilisés (v2 dépréciée) | Seul `get_latest_prices` expose `trip_class` |
| 2026-12-03 | Travelpayouts, **NON vérifié** (aucun appel réel possible, pas de jeton) : paramètres et forme de réponse de `grouped_prices` et de `get_latest_prices` v3, valeurs de `trip_class`, paramètre `market`, devise `chf` acceptée, limite de débit exacte (300 à 600/min selon les sources), en-tête `X-Access-Token` (les exemples officiels passent `token` en paramètre). Les réponses de `fixtures/travelpayouts-raw/` sont écrites à la main | À valider au premier branchement (docs/guide-cles-api.md §2.4) |
| 2026-12-03 | Lien « Réserver » : `https://www.aviasales.com/search/<ORIG><JJMM><DEST>[<JJMM>][classe]<adultes>?marker=…`. **NON vérifié** : forme déduite d'un exemple officiel de `link` ; lettres de classe (`c` business, `w` premium, `f` first) et attribution par simple `?marker=` non confirmées (Travelpayouts recommande son outil de liens) | Pas de doc officielle du format ; à tester avec le vrai marker |
| 2026-12-03 | Ingestion : débit Travelpayouts plafonné à 2 requêtes/s ; plan nocturne (aéroports de cluster × destinations × 12 mois × éco/business × AR/aller simple, environ 31 000 requêtes) borné à 4 h et décalé chaque nuit, donc un cycle complet prend jusqu'à 2 nuits | Limite officielle non relue : rester sous la plus basse valeur citée |
| 2026-12-03 | `ingest-demand` pondère par volume de recherches seulement, pas par volatilité | La volatilité demande un historique de prix qui n'existe pas encore |
| 2026-12-03 | `build-history` : upsert sans suppression (les agrégats sans nouvelle observation sont conservés) ; délai avant départ compté depuis `observed_at` ; percentiles par `percentile_cont` arrondis au centime | `prune-quotes` supprime les prix après 30 jours : sans cela l'historique rétrécirait |
| 2026-12-03 | Moteur phase 1 : le graphe temporel est construit paresseusement par recherche (nœuds origine, (destination, jour), retour daté) ; la borne inférieure est une programmation dynamique mémoïsée au lieu d'un Dijkstra inverse | Le graphe du mode known est un DAG en couches : même résultat, moins de travail |
| 2026-12-03 | Attribution (§9.8) : les contrefactuels L02 et L04 sont recalculés aux dates du résultat ± 3 jours, celui de L01 aux dates d'ancrage (début de fenêtre, séjour minimal). La référence étant prise aux mêmes dates ± 3 jours, un résultat qui n'utilise que L01 affiche une économie de 0 ; l'écart face aux dates d'ancrage est dans `levers[].data.withoutLeverCents` | Rester cohérent avec la référence du §9.8 et ne pas compter deux fois les dates |
| 2026-12-03 | Contrat : champs optionnels ajoutés — `levers[].data` (détail structuré), `itinerary.reference`, `flightLeg.stops` | L'interface doit afficher aéroport de départ, minutes de trajet sol, référence par résultat et nombre d'escales |
| 2026-12-03 | Classement (§9.10) : pertinence = 0,6 × Deal Score pondéré par la confiance + 0,4 × rang de prix (`ENGINE.rankDealWeight`) | Sans historique le Deal Score est nul : il faut quand même classer par prix |
| 2026-12-03 | Deal Score d'un aller-retour sans historique « rt » : composition des distributions « ow » des deux sens (somme des quantiles, n = le plus petit) | Les données réelles ne contiennent que des allers simples |
| 2026-12-03 | Phase 1 : enfants comptés au prix adulte ; trajet sol par voyageur sauf voiture (une fois) ; `weekdaysOnly` filtre le jour de départ seulement ; `maxTravelHoursPerDirection` porte sur le vol, pas sur le trajet sol ; durée d'un billet aller-retour supposée identique dans les deux sens, horaire du retour inconnu = 00:00 | Les quotes ne portent ni prix enfant ni détail du retour |
| 2026-12-03 | Couverture du moteur non mesurée par outil : `@vitest/coverage-v8` n'est pas installé et aucun `pnpm install` n'a été fait pendant le travail en parallèle | À installer puis ajouter le script `test:coverage` |
- **Phase 1, API web sans clé service** : les Route Handlers n'utilisent que la clé publique Supabase. Les écritures (`searches`, `search_results`, `outbound_clicks`, limitation de débit) passent par des fonctions SQL `security definer` (`api_create_search`, `api_get_search`, `api_log_click`, `api_rate_hit`, migration 0006). Une recherche anonyme se relit avec un jeton rangé dans un cookie httpOnly.
- **Phase 1, tarifs de démonstration** : tant qu'aucun jeton Travelpayouts n'est branché, `demo_generate_fares()` (migration 0007) remplit `fare_quotes` de prix simulés (source `manual`, `source_ref = 'demo'`), régénérés chaque nuit par pg_cron (`demo-fares`, puis `demo-history` qui rejoue le SQL de `build-history`). L'interface affiche un bandeau « Prix de démonstration ». À retirer au premier branchement réel : `select cron.unschedule('demo-fares'); select cron.unschedule('demo-history'); delete from fare_quotes where source_ref = 'demo'; truncate fare_history;`.
- **Phase 1, destinations** : la recherche accepte une ville, un aéroport ou un pays ; les régions (US-01) sont reportées à la phase 2. Les noms de villes affichés viennent de `apps/web/src/i18n/cities.*.json`.
- **Phase 1, SSE** : `/api/search/:id/stream` émet le lot initial puis `done` ; la page résultats est rendue côté serveur avec ce même lot (pas d'EventSource tant qu'il n'y a pas de vérification live).
- **Phase 1, limites** : fenêtre de départ bornée à 120 jours par recherche ; sans compte, 3 recherches par jour par empreinte d'adresse IP (jamais l'adresse en clair), en production seulement.
- **Phase 1, pages marketing** : `/tarifs`, `/comment-ca-marche`, `/business`, `/faq` sont des ancres de la landing, pas des pages séparées.
- **Phase 1, DoD** : mesuré sur 10 destinations, fenêtre de 90 jours : 0,7 à 1,3 s de chargement des données + 8 à 14 ms de moteur par recherche ; « départ de Milan » et « 2 allers simples » battent le direct GVA dans les tests du moteur et sur les données de démonstration. « 50 testeurs invités » reste à faire par Steven.

---

## Annexe A. Textes d'interface de référence

- Titre landing : « Le monde entier, au prix le plus fou. »
- Sous-titre : « Dis-nous quand tu peux partir. On teste toutes les dates, tous les aéroports, toutes les escales, et on te montre seulement les vraies affaires. »
- Champ de recherche : « Où veux-tu aller ? Ou dis-moi juste quand tu es libre… »
- Modes : « Je sais où » · « Surprends-moi » · « Voyage-escale »
- Bloc économie : « Pourquoi c'est moins cher »
- Badge cache : « Vu il y a 6 h »
- Badge vérifié : « Prix vérifié »
- Badge risque : « Billets séparés : correspondance non protégée »
- Badge business : « Business accessible »
- Vide : « Rien sous ton budget pour l'instant. Le meilleur est à 690 CHF le 14 mars. Je te préviens s'il baisse ? »
- Bouton principal : « Trouver mon vol »
- Réserver : « Réserver chez [partenaire] »
