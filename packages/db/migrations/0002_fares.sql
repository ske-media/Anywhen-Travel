-- Prix (SPEC.md §6.2)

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
  segments         jsonb,                      -- détail des segments si connu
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
-- Idempotence de l'ingestion (§8) : même prix observé = même ligne (upsert)
create unique index fare_quotes_dedup_idx on fare_quotes
  (source, origin, destination, depart_date, return_date, cabin, carriers, price_cents) nulls not distinct;

-- Agrégats pour le Deal Score (§9.7), recalculés chaque nuit
create table fare_history (
  route_key        text not null,              -- 'GVA-BKK' ou groupe 'CH-TH' ou 'europe-west>asia-southeast'
  route_level      smallint not null,          -- 1 aéroports, 2 pays, 3 régions
  cabin            cabin not null,
  month            smallint not null,          -- mois de départ 1-12
  lead_bucket      smallint not null,          -- jours avant départ : 0:0-13, 1:14-44, 2:45-89, 3:90-179, 4:180+
  trip_type        text not null check (trip_type in ('ow','rt')),
  n                int not null,
  p05 int, p10 int, p25 int, p50 int, p75 int,
  min_cents int,
  updated_at       timestamptz not null default now(),
  primary key (route_key, route_level, cabin, month, lead_bucket, trip_type)
);

-- Précalcul « Surprends-moi »
create table explore_matrix (
  cluster_id       text not null references clusters,
  dest_city        char(3) not null,
  month            date not null,              -- 1er du mois
  cabin            cabin not null,
  stay_bucket      smallint not null,          -- 0: 2-4 j, 1: 5-9 j, 2: 10-16 j, 3: 17-30 j
  best_total_cents int not null,
  best_itinerary   jsonb not null,
  deal_score       smallint,
  computed_at      timestamptz not null default now(),
  primary key (cluster_id, dest_city, month, cabin, stay_bucket)
);
