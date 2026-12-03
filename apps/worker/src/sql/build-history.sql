-- build-history (SPEC.md §8, §9.7) : agrège fare_quotes → fare_history.
-- Sans paramètre, rejouable (upsert). Trois niveaux de route :
--   1 = aéroports 'GVA-BKK', 2 = pays 'CH-TH', 3 = régions 'europe-west>asia-southeast'.
-- lead_bucket = jours entre l'observation et le départ : 0:0-13, 1:14-44, 2:45-89, 3:90-179, 4:180+
-- (mêmes bornes que leadBucket() du moteur, DEAL_SCORE.leadBucketUpperDays).
-- Les agrégats sans nouvelle observation sont conservés tels quels : l'historique ne rétrécit pas
-- quand prune-quotes supprime les vieux prix.
with q as (
  select
    fq.cabin,
    extract(month from fq.depart_date)::smallint as month,
    (case when l.lead < 14 then 0 when l.lead < 45 then 1 when l.lead < 90 then 2 when l.lead < 180 then 3 else 4 end)::smallint as lead_bucket,
    case when fq.return_date is null then 'ow' else 'rt' end as trip_type,
    fq.price_cents,
    fq.origin || '-' || fq.destination as k1,
    ao.country || '-' || ad.country as k2,
    ao.region || '>' || ad.region as k3
  from fare_quotes fq
  cross join lateral (
    select greatest(0, fq.depart_date - (fq.observed_at at time zone 'UTC')::date) as lead
  ) l
  -- Le code peut être un aéroport ou un code ville (LON, TYO) : l'aéroport exact d'abord.
  left join lateral (
    select a.country, a.region from airports a
    where a.iata = fq.origin or a.city_code = fq.origin
    order by (a.iata = fq.origin) desc, a.iata limit 1
  ) ao on true
  left join lateral (
    select a.country, a.region from airports a
    where a.iata = fq.destination or a.city_code = fq.destination
    order by (a.iata = fq.destination) desc, a.iata limit 1
  ) ad on true
  where fq.price_cents > 0
),
keyed as (
  select v.route_key, v.route_level, q.cabin, q.month, q.lead_bucket, q.trip_type, q.price_cents
  from q
  cross join lateral (values (q.k1, 1::smallint), (q.k2, 2::smallint), (q.k3, 3::smallint)) as v(route_key, route_level)
  where v.route_key is not null
)
insert into fare_history (route_key, route_level, cabin, month, lead_bucket, trip_type, n, p05, p10, p25, p50, p75, min_cents, updated_at)
select
  route_key, route_level, cabin, month, lead_bucket, trip_type,
  count(*)::int,
  round(percentile_cont(0.05) within group (order by price_cents))::int,
  round(percentile_cont(0.10) within group (order by price_cents))::int,
  round(percentile_cont(0.25) within group (order by price_cents))::int,
  round(percentile_cont(0.50) within group (order by price_cents))::int,
  round(percentile_cont(0.75) within group (order by price_cents))::int,
  min(price_cents),
  now()
from keyed
group by route_key, route_level, cabin, month, lead_bucket, trip_type
on conflict (route_key, route_level, cabin, month, lead_bucket, trip_type) do update set
  n = excluded.n,
  p05 = excluded.p05, p10 = excluded.p10, p25 = excluded.p25, p50 = excluded.p50, p75 = excluded.p75,
  min_cents = excluded.min_cents,
  updated_at = excluded.updated_at;
