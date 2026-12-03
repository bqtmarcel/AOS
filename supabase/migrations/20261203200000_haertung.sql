-- AOS · Härtung nach dem Supabase-Sicherheitscheck (03.12.2026)
-- 1) SECURITY-DEFINER-Hilfsfunktionen raus aus der öffentlichen API (Schema private, nicht über /rest/v1/rpc erreichbar)
-- 2) Trigger-Funktionen nicht mehr direkt aufrufbar
-- 3) Fester search_path für alle übrigen Funktionen
-- Zugriffsregeln (Policies) bleiben unverändert: sie verweisen intern auf die Funktion selbst, nicht auf ihren Namen.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- ---------- 1) Rollen-Hilfsfunktionen ----------
alter function public.has_role(text) set schema private;
alter function public.is_active() set schema private;
revoke all on function private.has_role(text), private.is_active() from public, anon;
grant execute on function private.has_role(text), private.is_active() to authenticated, service_role;

-- is_admin / is_staff bleiben öffentlich (laufen mit den Rechten des Aufrufers, verraten nur die eigene Rolle)
create or replace function public.is_admin() returns boolean
language sql stable set search_path = '' as $$ select private.has_role('admin'); $$;
create or replace function public.is_staff() returns boolean
language sql stable set search_path = '' as $$ select private.has_role('coach') or private.has_role('admin'); $$;
revoke all on function public.is_admin(), public.is_staff() from public, anon;
grant execute on function public.is_admin(), public.is_staff() to authenticated, service_role;

-- ---------- 2) Trigger-Funktionen: feuern weiter, sind aber nicht mehr per API aufrufbar ----------
revoke all on function public.on_auth_user_created(), public.profiles_guard() from public, anon, authenticated;
revoke all on function public.records_newest_wins(), public.touch_updated_at() from public, anon, authenticated;

-- ---------- 3) Fester search_path ----------
alter function public.records_newest_wins() set search_path = '';
alter function public.touch_updated_at() set search_path = '';
