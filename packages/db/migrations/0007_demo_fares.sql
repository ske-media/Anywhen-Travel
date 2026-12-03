-- Tarifs de DÉMONSTRATION (Journal des décisions, SPEC §21).
-- Tant qu'aucune clé fournisseur n'est branchée, cette fonction remplit `fare_quotes` avec des
-- prix synthétiques déterministes (source 'manual', source_ref 'demo') pour que la recherche
-- fonctionne de bout en bout. L'interface les signale comme « prix de démonstration ».
-- Elle n'est exécutable que par le propriétaire de la base (jamais par anon / authenticated).
--   select public.demo_generate_fares();          -- (re)génère
--   delete from fare_quotes where source = 'manual' and source_ref = 'demo';   -- retire tout

-- Volontairement sans `set search_path` : la clause empêcherait l'inlining et rend la génération ~10× plus lente.
-- La fonction n'appelle que pg_catalog.hashtext et n'est exécutable par aucun rôle client.
create or replace function public.demo_hash(p_key text, p_mod int)
returns int language sql immutable parallel safe as $$
  select ((pg_catalog.hashtext(p_key)::bigint & 2147483647) % p_mod)::int
$$;

create or replace function public.demo_generate_fares(p_days int default 150)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  delete from fare_quotes where source = 'manual' and source_ref = 'demo';

  with origins(iata, factor, coverage, freq, max_km, short_carriers) as (
    values
      ('GVA', 1.00, 100, 86, 99999, array['U2','LX','U2']),
      ('ZRH', 0.97, 100, 86, 99999, array['LX','LX','WK']),
      ('MXP', 0.80,  92, 70, 99999, array['U2','W6','AZ']),
      ('LYS', 0.89,  75, 62, 99999, array['U2','AF','V7']),
      ('BSL', 0.86,  55, 58,  9000, array['U2','U2','W6']),
      ('TRN', 0.78,  22, 45,  3500, array['FR','FR','W6']),
      ('BRN', 1.12,   6, 30,  2000, array['LX','LX','LX'])
  ),
  main_airport(city_code, iata) as (
    values ('LON','LHR'),('PAR','CDG'),('NYC','JFK'),('TYO','NRT'),('ROM','FCO'),('BJS','PEK'),
           ('BUE','EZE'),('BUH','OTP'),('CHI','ORD'),('JKT','CGK'),('OSA','KIX'),('REK','KEF'),
           ('RIO','GIG'),('SAO','GRU'),('SEL','ICN'),('STO','ARN'),('WAS','IAD'),('YMQ','YUL'),
           ('YTO','YYZ'),('SHA','PVG'),('TCI','TFS'),('MIL','MXP')
  ),
  dests as (
    select distinct on (m.city_code) m.city_code, a.iata, a.lat, a.lon, a.timezone
    from destinations_meta m
    join airports a on a.city_code = m.city_code
    left join main_airport ma on ma.city_code = m.city_code
    where a.iata not in (select iata from origins)
    order by m.city_code, (a.iata = coalesce(ma.iata, m.city_code)) desc, a.iata
  ),
  pairs as (
    select o.iata as o_iata, oa.timezone as o_tz, o.factor, o.freq, o.short_carriers,
           d.iata as d_iata, d.timezone as d_tz,
           (6371 * 2 * asin(sqrt(
              power(sin(radians(d.lat - oa.lat) / 2), 2) +
              cos(radians(oa.lat)) * cos(radians(d.lat)) * power(sin(radians(d.lon - oa.lon) / 2), 2)
           )))::numeric as km
    from origins o
    join airports oa on oa.iata = o.iata
    cross join dests d
    where demo_hash(o.iata || '>' || d.iata, 100) < o.coverage
  ),
  base as (
    select p.*, g.day, dir.dir, cab.cabin,
           (current_date + g.day) as dep_date,
           p.o_iata || p.d_iata || g.day::text || dir.dir::text || cab.cabin as k
    from pairs p
    cross join generate_series(1, p_days) as g(day)
    cross join (values (0), (1)) as dir(dir)
    cross join (values ('economy'), ('business')) as cab(cabin)
    where p.km <= (select max_km from origins where iata = p.o_iata)
      and demo_hash(p.o_iata || p.d_iata || g.day::text || dir.dir::text, 100) < p.freq
      and (cab.cabin = 'economy' or (p.km > 2500 and p.o_iata in ('GVA', 'ZRH', 'MXP', 'LYS')))
  ),
  shaped as (
    select b.*,
      case
        when b.km < 3000 then case when demo_hash(b.k || 's', 6) = 0 then 1 else 0 end
        when b.o_iata in ('GVA', 'ZRH', 'MXP') and demo_hash(b.o_iata || b.d_iata || 'direct', 4) = 0 then 0
        when demo_hash(b.k || 's', 9) = 0 then 2
        else 1
      end as stops,
      (38 + b.km * 0.041)
        * b.factor
        * case extract(isodow from b.dep_date)::int when 5 then 1.14 when 7 then 1.14 when 6 then 1.05 when 2 then 0.92 when 3 then 0.92 else 1 end
        * case
            when extract(month from b.dep_date) in (7, 8) then 1.22
            when (extract(month from b.dep_date) = 12 and extract(day from b.dep_date) >= 18)
              or (extract(month from b.dep_date) = 1 and extract(day from b.dep_date) <= 5) then 1.30
            when extract(month from b.dep_date) in (4, 10) then 1.05
            when extract(month from b.dep_date) in (1, 2, 11) then 0.90
            else 1
          end
        * case when b.day < 14 then 1.25 when b.day < 30 then 1.08 else 1 end
        * (0.82 + demo_hash(b.k || 'n', 37) / 100.0)
        * case when demo_hash(b.k || 'd', 41) = 0 then 0.60 else 1 end
        * case when b.cabin = 'business'
               then (3.1 + demo_hash(b.o_iata || b.d_iata || 'j', 9) / 10.0)
                    * case when demo_hash(b.k || 'jd', 29) = 0 then 0.55 else 1 end
               else 1 end
        as price_chf,
      make_time(6 + demo_hash(b.k || 't', 16), demo_hash(b.k || 'm', 12) * 5, 0) as dep_time
    from base b
  ),
  carried as (
    select s.*,
      case
        when s.stops = 0 and s.km < 3000 then s.short_carriers[1 + demo_hash(s.o_iata || s.d_iata || 'c', 3)]
        when s.stops = 0 then case s.o_iata when 'MXP' then 'AZ' else 'LX' end
        when s.km < 3000 then (array['LH','AF','KL','IB','BA','LX'])[1 + demo_hash(s.k || 'c', 6)]
        else (array['LX','LH','AF','KL','TK','QR','EK','EY','BA','IB'])[1 + demo_hash(s.k || 'c', 10)]
      end as carrier,
      (round(s.km / 820.0 * 60) + 35 + s.stops * (110 + demo_hash(s.k || 'l', 120)))::int as duration_min
    from shaped s
  ),
  timed as (
    select c.*,
      case when c.dir = 0 then c.o_iata else c.d_iata end as from_iata,
      case when c.dir = 0 then c.d_iata else c.o_iata end as to_iata,
      (((c.dep_date + c.dep_time) at time zone (case when c.dir = 0 then c.o_tz else c.d_tz end))
        + make_interval(mins => c.duration_min))
        at time zone (case when c.dir = 0 then c.d_tz else c.o_tz end) as arr_local
    from carried c
  )
  insert into fare_quotes (
    origin, destination, depart_date, return_date, cabin, carriers, stops, duration_min,
    depart_time, arrive_time, arrive_day_offset, price_cents, orig_price, orig_currency,
    baggage_included, market, source, source_ref, observed_at, verified, expires_at
  )
  select
    t.from_iata, t.to_iata, t.dep_date, null, t.cabin::cabin, array[t.carrier]::char(2)[], t.stops, t.duration_min,
    t.dep_time, t.arr_local::time, (t.arr_local::date - t.dep_date)::smallint,
    (round(t.price_chf) * 100)::int, round(t.price_chf), 'CHF',
    (t.cabin = 'business' or t.carrier not in ('U2', 'FR', 'W6', 'V7', 'WK')),
    'CH', 'manual', 'demo', now(), false, now() + interval '30 days'
  from timed t
  on conflict do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.demo_generate_fares(int) from public, anon, authenticated;
revoke all on function public.demo_hash(text, int) from public, anon, authenticated;
