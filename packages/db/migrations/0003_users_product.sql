-- Utilisateurs et produit (SPEC.md §6.3)

create table profiles (
  user_id          uuid primary key references auth.users on delete cascade,
  display_name     text,
  locale           text not null default 'fr',
  currency         char(3) not null default 'CHF',
  home_cluster     text references clusters default 'gva',
  extra_origins    char(3)[] not null default '{}',
  max_ground_min   int not null default 300,         -- §20.2 : 300 min pour inclure MXP
  ground_modes     text[] not null default '{train,bus,car}',
  bags             jsonb not null default '{"cabin":1,"checked":0}',
  nationalities    char(2)[] not null default '{}',
  loyalty          jsonb not null default '[]',      -- [{program, tier, miles}]
  prefs            jsonb not null default '{}',      -- ex. {avoid_overnight_airport:true, likes_stopovers:true}
  plan             text not null default 'free' check (plan in ('free','pro','business')),
  stripe_customer_id text,
  created_at       timestamptz not null default now()
);
create index profiles_home_cluster_idx on profiles (home_cluster);

create table searches (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users on delete cascade,   -- null = anonyme
  mode             text not null check (mode in ('known','explore','stopover')),
  raw_query        text,
  constraints      jsonb not null,                   -- SearchConstraints (§9.1)
  status           text not null default 'running',
  live_calls_used  smallint not null default 0,
  created_at       timestamptz not null default now()
);
create index searches_user_idx on searches (user_id, created_at desc);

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
create index saved_trips_user_idx on saved_trips (user_id);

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
create index alerts_user_idx on alerts (user_id);
create index alerts_active_idx on alerts (is_active) where is_active;

create table alert_events (
  id bigserial primary key,
  alert_id uuid references alerts on delete cascade,
  itinerary jsonb not null,
  total_cents int not null,
  sent_at timestamptz,
  channel text
);
create index alert_events_alert_idx on alert_events (alert_id);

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
  access_token_enc text not null,       -- chiffré côté application (TOKEN_ENCRYPTION_KEY)
  refresh_token_enc text,
  expires_at timestamptz,
  primary key (user_id, provider)
);

-- Création automatique du profil à l'inscription
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name, home_cluster)
  values (
    new.id,
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 80), ''),
    (select c.id from public.clusters c where c.id = 'gva')   -- null tant que le seed n'a pas tourné
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
