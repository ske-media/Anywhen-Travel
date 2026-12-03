-- Référentiel (SPEC.md §6.1)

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
create index airports_country_idx on airports (country);
create index airports_city_code_idx on airports (city_code);

create table clusters (
  id            text primary key,      -- 'gva'
  name          text not null,         -- 'Genève et environs'
  home_iata     char(3) not null references airports
);
create index clusters_home_iata_idx on clusters (home_iata);

create table cluster_airports (
  cluster_id    text references clusters on delete cascade,
  iata          char(3) references airports,
  primary key (cluster_id, iata)
);
create index cluster_airports_iata_idx on cluster_airports (iata);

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

create table stopover_rules (           -- programmes stopover officiels : aucune règle sans source vérifiée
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

create table visa_rules (              -- simplifié, affiché avec avertissement
  nationality    char(2) not null,
  country        char(2) not null,
  entry          text not null check (entry in ('free','eta','evisa','voa','required')),
  transit_airside text not null check (transit_airside in ('free','required','unknown')),
  max_days       smallint,
  source_url     text,
  verified_at    date,
  primary key (nationality, country)
);

-- Ajouts hors §6.1, cités ailleurs dans la spec

create table fx_rates (                -- §7.2, job fx-rates
  date           date not null,
  currency       char(3) not null,
  rate_to_chf    numeric(18,8) not null check (rate_to_chf > 0),   -- 1 unité de devise = rate_to_chf CHF
  primary key (date, currency)
);

create table baggage_fees (            -- §9.6, forfait bagage par compagnie low-cost
  carrier        char(2) primary key,
  checked_fee_cents int not null,
  cabin_fee_cents   int not null default 0,
  source_url     text,
  verified_at    date
);

create table smart_hubs (              -- §9.4 L09, recalculé chaque nuit
  cluster_id     text not null references clusters on delete cascade,
  dest_region    text not null,
  hub_iata       char(3) not null,
  cabin          text not null check (cabin in ('economy','premium','business','first')),
  discount       real not null,        -- part d'économie du p25 par rapport au cluster
  computed_at    timestamptz not null default now(),
  primary key (cluster_id, dest_region, hub_iata, cabin)
);
