-- API de recherche côté web (SPEC.md §11), sans clé service dans le front.
-- Les Route Handlers Next appellent ces fonctions avec la clé publique et la session de l'utilisateur.
-- Les tables `searches`, `search_results`, `outbound_clicks` restent fermées en écriture directe.

alter table public.searches add column access_token uuid not null default gen_random_uuid();
-- Le jeton ne sert qu'aux recherches anonymes ; il n'est jamais lisible par un select direct.
revoke select on public.searches from authenticated;
grant select (id, user_id, mode, raw_query, constraints, status, live_calls_used, created_at)
  on public.searches to authenticated;

-- Compteur de débit (§11) : une ligne par clé et par fenêtre.
create table public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;   -- aucune policy : accès par fonction uniquement

-- Incrémente le compteur et dit si la limite est respectée.
create function public.api_rate_hit(p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  if p_key is null or length(p_key) > 128 or p_window_seconds < 1 then
    return false;
  end if;
  insert into public.rate_limits as r (key, window_start, hits) values (p_key, v_start, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;

-- Prix utiles à une recherche : aller (origines → destinations) et retour (destinations → origines).
-- Lecture publique : fonction « invoker », elle ne donne rien de plus que la table.
create function public.api_search_quotes(
  p_origins text[], p_dests text[],
  p_out_from date, p_out_to date,
  p_in_from date, p_in_to date,
  p_cabin public.cabin
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  -- Les colonnes sont en char(3) : on convertit les paramètres (et non les colonnes) pour garder les index,
  -- et on sépare aller et retour en deux lectures d'index plutôt qu'un OR.
  with q as (
    (select fq.* from public.fare_quotes fq
      where fq.origin = any(p_origins::bpchar[]) and fq.destination = any(p_dests::bpchar[])
        and fq.depart_date between p_out_from and p_out_to
        and fq.cabin = p_cabin and fq.expires_at > now())
    union all
    (select fq.* from public.fare_quotes fq
      where p_in_from is not null and fq.return_date is null
        and fq.origin = any(p_dests::bpchar[]) and fq.destination = any(p_origins::bpchar[])
        and fq.depart_date between p_in_from and p_in_to
        and fq.cabin = p_cabin and fq.expires_at > now())
  )
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb)
  from (
    select id, origin, destination, depart_date, return_date, cabin, carriers, stops, duration_min,
           depart_time, arrive_time, arrive_day_offset, price_cents, orig_price, orig_currency,
           baggage_included, market, source, source_ref, observed_at, verified, expires_at
    from q
    order by price_cents
    limit 40000
  ) r;
$$;

-- Enregistre une recherche et ses résultats (calculés par le moteur dans le Route Handler).
create function public.api_create_search(p_mode text, p_raw_query text, p_constraints jsonb, p_results jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_token uuid;
begin
  if jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) > 50 then
    raise exception 'results: tableau de 50 éléments au plus' using errcode = '22023';
  end if;
  if pg_column_size(p_results) > 3000000 or pg_column_size(p_constraints) > 20000 or length(coalesce(p_raw_query, '')) > 500 then
    raise exception 'charge utile trop grande' using errcode = '22023';
  end if;

  insert into public.searches (user_id, mode, raw_query, constraints, status)
  values ((select auth.uid()), p_mode, p_raw_query, p_constraints, 'done')
  returning id, access_token into v_id, v_token;

  insert into public.search_results (search_id, rank, itinerary, total_cents, deal_score, status)
  select v_id, (r.ord - 1)::smallint, r.item -> 'itinerary',
         (r.item ->> 'totalCents')::int, (r.item ->> 'dealScore')::smallint, 'cache'
  from jsonb_array_elements(p_results) with ordinality as r(item, ord);

  return jsonb_build_object('id', v_id, 'token', v_token);
end;
$$;

-- Lit une recherche : son propriétaire, ou quiconque présente le jeton (recherche anonyme).
create function public.api_get_search(p_id uuid, p_token uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id, 'mode', s.mode, 'rawQuery', s.raw_query, 'constraints', s.constraints,
    'status', s.status, 'createdAt', s.created_at,
    'results', coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', r.rank, 'itinerary', r.itinerary, 'totalCents', r.total_cents,
        'dealScore', r.deal_score, 'status', r.status) order by r.rank)
      from public.search_results r where r.search_id = s.id), '[]'::jsonb)
  )
  from public.searches s
  where s.id = p_id
    and ((s.user_id is not null and s.user_id = (select auth.uid()))
         or (p_token is not null and s.access_token = p_token));
$$;

-- Journalise un clic sortant vers un partenaire (§13.3).
create function public.api_log_click(p_search_id uuid, p_partner text, p_url text, p_total_cents int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_url !~ '^https://[a-z0-9.-]+/' or length(p_url) > 2000 or length(p_partner) > 40 then
    raise exception 'clic invalide' using errcode = '22023';
  end if;
  insert into public.outbound_clicks (user_id, search_id, partner, url, total_cents)
  values ((select auth.uid()), p_search_id, p_partner, p_url, p_total_cents);
end;
$$;

revoke execute on function public.api_rate_hit(text, int, int),
  public.api_search_quotes(text[], text[], date, date, date, date, public.cabin),
  public.api_create_search(text, text, jsonb, jsonb),
  public.api_get_search(uuid, uuid),
  public.api_log_click(uuid, text, text, int) from public;
grant execute on function public.api_rate_hit(text, int, int),
  public.api_search_quotes(text[], text[], date, date, date, date, public.cabin),
  public.api_create_search(text, text, jsonb, jsonb),
  public.api_get_search(uuid, uuid),
  public.api_log_click(uuid, text, text, int) to anon, authenticated;
