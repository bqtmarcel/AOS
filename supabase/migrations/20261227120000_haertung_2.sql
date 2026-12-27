-- AOS · Härtung vor dem Teamstart (Roadmap H3, H5).

-- 1) Coach und Admin lesen nur die Datenbereiche, die die Coach-Übersicht zeigt: Einheiten, Gewicht, Tests, Ziele, Profil.
--    Push-Abos der Geräte, Ernährung und Kalender bleiben beim Athleten.
drop policy records_read on public.records;
create policy records_read on public.records for select to authenticated using (
  athlete_id = (select auth.uid())
  or ((select public.is_staff()) and (key = 'profile:_' or split_part(key, ':', 1) in ('sessions', 'bodyweight', 'tests', 'goals')))
);

-- 2) Gesperrte Konten ändern keine Ranglisten-Einträge mehr; Werte und Texte nur in sinnvollen Grenzen.
drop policy rankings_upd on public.rankings;
create policy rankings_upd on public.rankings for update to authenticated
  using (athlete_id = auth.uid() and private.is_active()) with check (athlete_id = auth.uid() and private.is_active());
alter table public.rankings
  add constraint rankings_name_kurz check (length(name) <= 120),
  add constraint rankings_grp_code check (grp ~ '^[A-Z]{0,4}$'),
  add constraint rankings_value_grenze check (value < 2000);

-- 3) Ein Datensatz höchstens 512 KB (größter echter Datensatz im Dezember 2026: rund 13 KB).
alter table public.records add constraint records_groesse check (data is null or octet_length(data::text) <= 524288);

-- 4) Coach-Chat: Tageslimit in einem Schritt prüfen und zählen. coach_zaehlen ergänzt danach nur noch Tokens und Kosten.
create or replace function public.coach_anfrage(a uuid, grenze int) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  if grenze < 1 then return false; end if;
  insert into public.coach_nutzung as n (athlete_id, tag, anfragen)
  values (a, (now() at time zone 'Europe/Vienna')::date, 1)
  on conflict (athlete_id, tag) do update set anfragen = n.anfragen + 1 where n.anfragen < grenze;
  return found;
end $$;
revoke all on function public.coach_anfrage(uuid, int) from public, anon, authenticated;
grant execute on function public.coach_anfrage(uuid, int) to service_role;

create or replace function public.coach_zaehlen(a uuid, ein bigint, aus bigint, usd numeric) returns void
language sql security invoker set search_path = '' as $$
  insert into public.coach_nutzung (athlete_id, tag, anfragen, tokens_ein, tokens_aus, kosten_usd)
  values (a, (now() at time zone 'Europe/Vienna')::date, 1, ein, aus, usd)
  on conflict (athlete_id, tag) do update set
    tokens_ein = public.coach_nutzung.tokens_ein + excluded.tokens_ein, tokens_aus = public.coach_nutzung.tokens_aus + excluded.tokens_aus,
    kosten_usd = public.coach_nutzung.kosten_usd + excluded.kosten_usd;
$$;
