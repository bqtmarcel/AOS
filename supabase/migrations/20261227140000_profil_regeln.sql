-- AOS · Härtung (Roadmap H12): Persönliche Planungs- und Ernährungsregeln im Profil liest nur der Athlet selbst.
-- Coach und Admin sehen über profiles nur Name, Rollen und Status. Zeilenregeln (RLS) bleiben unverändert.
revoke select, update on public.profiles from authenticated;
grant select (id, name, roles, active, created_at, updated_at) on public.profiles to authenticated;
grant update (name, roles, active) on public.profiles to authenticated;

create or replace function public.meine_regeln() returns table (planner jsonb, nutrition jsonb)
language sql stable security definer set search_path = '' as $$
  select p.planner, p.nutrition from public.profiles p where p.id = (select auth.uid());
$$;
revoke all on function public.meine_regeln() from public, anon;
grant execute on function public.meine_regeln() to authenticated;
