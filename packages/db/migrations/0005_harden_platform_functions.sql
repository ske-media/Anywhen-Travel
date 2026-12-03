-- Les projets Supabase récents posent une fonction d'event trigger public.rls_auto_enable()
-- (active RLS sur chaque nouvelle table). Elle est SECURITY DEFINER et exécutable par défaut
-- par anon / authenticated : on retire ce droit (l'event trigger continue de fonctionner).
-- Sans effet sur un Postgres où la fonction n'existe pas.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
