-- Sécurité (SPEC.md §6.3, §15.1)
-- Référentiel et prix : lecture publique, écriture réservée au rôle service (worker).
-- Tables utilisateur : chacun ne lit et n'écrit que ses lignes.
-- Le rôle service contourne RLS ; aucune policy d'écriture n'est donc nécessaire pour lui.

-- 1. On part de zéro : aucun droit implicite pour les rôles de l'API.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 2. RLS partout.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- 3. Lecture publique du référentiel et des prix.
do $$
declare t text;
begin
  foreach t in array array[
    'airports','clusters','cluster_airports','ground_links','destinations_meta','stopover_rules',
    'fifth_freedom_routes','cabin_products','visa_rules','fx_rates','baggage_fees','smart_hubs',
    'fare_quotes','fare_history','explore_matrix'
  ] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "lecture publique" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- 4. Profil : lecture de sa ligne ; mise à jour de ses préférences seulement.
--    `plan` et `stripe_customer_id` ne sont modifiables que par le serveur (webhook Stripe).
grant select on public.profiles to authenticated;
grant update (display_name, locale, currency, home_cluster, extra_origins, max_ground_min, ground_modes,
              bags, nationalities, loyalty, prefs) on public.profiles to authenticated;
create policy "lire son profil" on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "modifier son profil" on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 5. Recherches : lecture seule côté client (créées par les Route Handlers).
grant select on public.searches, public.search_results to authenticated;
create policy "lire ses recherches" on public.searches for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "lire ses résultats" on public.search_results for select to authenticated
  using (exists (select 1 from public.searches s where s.id = search_id and s.user_id = (select auth.uid())));

-- 6. Favoris et alertes : CRUD sur ses lignes.
grant select, insert, update, delete on public.saved_trips, public.alerts to authenticated;
create policy "ses favoris" on public.saved_trips for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ses alertes" on public.alerts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select on public.alert_events to authenticated;
create policy "lire ses notifications" on public.alert_events for select to authenticated
  using (exists (select 1 from public.alerts a where a.id = alert_id and a.user_id = (select auth.uid())));

-- 7. Comptes connectés : l'utilisateur voit qu'un compte est lié et peut le délier,
--    mais les jetons chiffrés ne sortent jamais du serveur.
grant select (user_id, provider, expires_at) on public.connected_accounts to authenticated;
grant delete on public.connected_accounts to authenticated;
create policy "voir ses comptes connectés" on public.connected_accounts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "délier ses comptes connectés" on public.connected_accounts for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 8. provider_usage et outbound_clicks : rôle service uniquement (RLS activé, aucune policy, aucun droit).
