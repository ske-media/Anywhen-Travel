# Guide : obtenir et ranger les clés d'Anywhen

Ce guide te dit, étape par étape, quelles clés il faut, où les trouver et où les mettre.

**Règles de base**

- Une clé ne va **jamais** dans le chat, dans un e-mail ou dans git.
- En local, les clés vont dans deux fichiers, déjà ignorés par git :
  - `.env` à la racine (lu par le worker, les migrations et le seed) ;
  - `apps/web/.env.local` (lu par le site).
- En ligne, elles vont dans les réglages de l'hébergeur : Vercel pour le site, Railway ou Fly.io pour le worker.
- Le modèle complet est dans `.env.example`. Copie-le : `cp .env.example .env`.

Les noms de menus ci-dessous peuvent bouger un peu d'une version à l'autre des tableaux de bord. Si tu ne trouves pas, cherche le mot en gras.

---

## Ce qu'il faut à chaque phase

| Phase | Clés nécessaires |
|---|---|
| 0 (maintenant) | Supabase : URL, clé publique, `DATABASE_URL`. La clé `service_role` devient utile en phase 1. |
| 1 | Travelpayouts : token et marker |
| 2 | SerpApi, Anthropic, Stripe, Resend, VAPID, Telegram |
| 3 | seats.aero (client OAuth), clé de chiffrement |
| 4 | Duffel (seulement si le volume le justifie) |

Tant qu'une clé n'est pas là, l'app tourne avec `MockProvider` et les données fictives de `fixtures/`. Aucun appel payant ne part en dev ni en test.

---

## 1. Supabase (phase 0)

Le projet existe déjà : **Anywhen Travel**, région Francfort, identifiant `zvbhfckwhrfxpsorpmps`.
Les tables et la sécurité (RLS) sont en place.

### 1.1 URL et clé publique (pour le site)

1. Ouvre https://supabase.com/dashboard et choisis le projet **Anywhen Travel**.
2. Va dans **Project Settings**, puis **API Keys** (ou **Data API**).
3. Copie :
   - l'URL du projet → `NEXT_PUBLIC_SUPABASE_URL` (c'est `https://zvbhfckwhrfxpsorpmps.supabase.co`) ;
   - la clé **publishable** (ou **anon**) → `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Ces deux valeurs sont publiques par nature : elles finissent dans le navigateur. C'est la RLS qui protège les données.

### 1.2 Clé `service_role` (secrète)

Au même endroit, copie la clé **service_role** (ou **secret**) → `SUPABASE_SERVICE_ROLE_KEY`.
Elle contourne toute la sécurité : serveur uniquement, jamais dans une variable qui commence par `NEXT_PUBLIC_`.

### 1.3 `DATABASE_URL` (pour le worker, les migrations et le seed)

1. Dans le projet, clique sur **Connect** (en haut de page).
2. Choisis **Session pooler** (port 5432). La connexion **Direct** marche aussi si ton réseau gère l'IPv6.
   N'utilise pas le **Transaction pooler** (port 6543) : la file de jobs pg-boss a besoin d'une vraie session.
3. Copie la chaîne, remplace `[YOUR-PASSWORD]` par le mot de passe de la base, et colle-la dans `DATABASE_URL`.
4. Mot de passe oublié : **Project Settings**, **Database**, **Reset database password**.

### 1.4 Remplir la base

Le petit jeu de données (cluster Genève, trajets sol, 163 destinations) est déjà en base.
Pour charger aussi les quelque 3 200 aéroports du monde :

```bash
pnpm seed
```

La commande est sans risque à relancer : elle met à jour sans dupliquer.

### 1.5 Réglages d'authentification

Dans **Authentication**, puis **URL Configuration** :

- **Site URL** : l'adresse du site (`http://localhost:3000` en local, puis l'adresse Vercel).
- **Redirect URLs** : ajoute `http://localhost:3000/**` et `https://<ton-domaine>/**`.

Sans ça, les liens magiques et les e-mails de confirmation renvoient au mauvais endroit.
L'envoi d'e-mails intégré à Supabase est limité à quelques messages par heure : suffisant pour tester, pas pour un lancement (il faudra brancher Resend en SMTP).

---

## 2. Travelpayouts (phase 1) : prix en cache, gratuit

Travelpayouts fournit les prix en cache d'Aviasales (API de données) et les liens d'affiliation. C'est gratuit.

### 2.1 Créer le compte et rejoindre Aviasales

1. Crée un compte sur https://www.travelpayouts.com.
2. Ajoute ton projet : le site Anywhen, avec son adresse (https://anywhen-travel.vercel.app pour l'instant).
3. Dans la liste des programmes, ouvre **Aviasales** et rejoins-le. Sans ce programme, l'API de données ne répond pas.

### 2.2 Récupérer le jeton et le marqueur

1. Clique sur ton profil en haut à droite, puis ouvre la page **API token** (https://www.travelpayouts.com/profile/api-token au moment où ce guide est écrit ; cherche « API token » dans le profil si le menu a bougé).
2. Copie le jeton → `TRAVELPAYOUTS_TOKEN`. C'est un secret : il va dans `.env`, dans les variables du worker, jamais dans le dépôt ni dans une discussion.
3. Sur la même page (ou dans le tableau de bord), relève ton identifiant partenaire, le **marker** (un nombre) → `TRAVELPAYOUTS_MARKER`. C'est lui qui t'attribue les commissions. Il n'est pas secret : il apparaît dans les liens.

### 2.3 Ce que ça change dans Anywhen

- Sans `TRAVELPAYOUTS_TOKEN`, le worker utilise `MockProvider` et les prix fictifs de `fixtures/`.
- Avec le jeton, le worker interroge la vraie API (`prices_for_dates` pour l'économie, `get_latest_prices` pour la business). L'API étant gratuite, `ALLOW_LIVE_PROVIDERS` ne la concerne pas.
- Le worker se limite à 2 requêtes par seconde. Travelpayouts répond `429` au-delà de sa limite par minute et indique le quota restant dans les en-têtes `X-Rate-Limit` et `X-Rate-Limit-Remaining`.
- Le bouton « Réserver » ouvre une recherche Aviasales qui porte ton marker.

### 2.4 À vérifier au premier branchement

Ces points viennent de la documentation mais n'ont pas pu être testés avec un vrai jeton (détail dans SPEC.md §21) :

1. Lance `pnpm --filter @anywhen/worker start --run ingest-demand` avec le jeton et regarde les logs : `failed` doit rester à 0.
2. Vérifie que des prix business arrivent (`cabin = 'business'` dans `fare_quotes`). Sinon, les paramètres de `get_latest_prices` sont à corriger.
3. Clique un bouton « Réserver », puis vérifie dans les statistiques Travelpayouts que le clic est compté. Sinon, génère les liens avec l'outil de liens de Travelpayouts.

À savoir : la recherche de vols en direct d'Aviasales est réservée aux projets d'au moins 50 000 utilisateurs actifs par mois. Anywhen n'utilise que l'API de données en cache.

## 3. SerpApi (phase 2) : vérification des prix en direct, payant

1. Crée un compte sur https://serpapi.com et choisis une formule.
2. Copie la clé affichée dans le tableau de bord → `SERPAPI_KEY`.
3. Garde `ALLOW_LIVE_PROVIDERS=false` en local. La clé ne sert qu'en production, ou pour un test manuel avec `ALLOW_LIVE_PROVIDERS=true`.
4. Règle `DAILY_LIVE_BUDGET_CHF` (20 par défaut) : une fois ce montant atteint dans la journée, Anywhen refuse tout nouvel appel payant.

Le budget mensuel maximal reste à décider (SPEC.md §21, question 3).

## 4. Les autres (phases 2 à 4)

| Service | Où | Variables |
|---|---|---|
| Anthropic | https://console.anthropic.com, **API Keys** | `ANTHROPIC_API_KEY` |
| Stripe | https://dashboard.stripe.com, **Developers**, **API keys** ; crée les 4 prix (Pro et Business, mensuel et annuel) et le webhook | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*` |
| Resend | https://resend.com, **API Keys** ; vérifie ton domaine d'envoi | `RESEND_API_KEY`, `EMAIL_FROM` |
| Web Push | Rien à acheter : `npx web-push generate-vapid-keys` | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` |
| Telegram | Parle à **@BotFather**, commande `/newbot` | `TELEGRAM_BOT_TOKEN` |
| seats.aero | Demande un client OAuth à seats.aero (usage commercial : accord écrit nécessaire) | `SEATS_AERO_CLIENT_ID`, `SEATS_AERO_CLIENT_SECRET` |
| Chiffrement | `openssl rand -base64 32` | `TOKEN_ENCRYPTION_KEY` |
| Sentry, PostHog (UE) | Tableaux de bord respectifs | `SENTRY_DSN`, `NEXT_PUBLIC_POSTHOG_KEY` |

---

## 5. Vérifier que tout marche

```bash
pnpm db:migrate
```

Doit répondre « Base à jour, rien à appliquer. »

```bash
pnpm --filter @anywhen/worker start --run fx-rates
```

Doit enregistrer une trentaine de taux de change du jour.

```bash
pnpm dev
```

Lance le site et le worker. Sans `DATABASE_URL`, le worker s'arrête tout de suite avec un message clair : c'est voulu.

## 6. En cas de fuite

Si une clé part dans git ou dans un message : révoque-la tout de suite dans le tableau de bord du service, crées-en une nouvelle, puis mets à jour `.env` et l'hébergeur. Supprimer le message ne suffit pas.
