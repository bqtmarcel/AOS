-- AOS · automatischer Test der Zugriffsregeln (Roadmap M1.2). Läuft in einer Transaktion und wird zurückgerollt.
begin;
select plan(38);

-- Hilfsfunktion: Anzahl der Zeilen, die eine Änderung tatsächlich betroffen hat (Zugriffsregeln filtern still)
create function pg_temp.zeilen(q text) returns int language plpgsql as $f$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $f$;

-- Testkonten: zwei Athleten (A, B) und ein Coach (C)
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-a000-00000000000a', 'a@test.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000b', 'b@test.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-a000-00000000000c', 'c@test.invalid', 'authenticated', 'authenticated');
update public.profiles set roles = array['coach'] where id = '00000000-0000-4000-a000-00000000000c';

select is((select count(*)::int from public.profiles where id in ('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-00000000000b','00000000-0000-4000-a000-00000000000c')),
  3, 'Neue Konten bekommen automatisch ein Profil');

update public.profiles set planner = '{"von":"A"}' where id = '00000000-0000-4000-a000-00000000000a';

-- ---- Athlet A ----
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into public.records (athlete_id, key, data, updated_at) values ('00000000-0000-4000-a000-00000000000a', 'sessions:t1', '{"v":1}', '2026-11-21T10:00:00Z') $$,
  'Athlet speichert eigene Daten');
select throws_ok($$ insert into public.records (athlete_id, key, data, updated_at) values ('00000000-0000-4000-a000-00000000000b', 'sessions:x', '{}', now()) $$,
  '42501', null, 'Athlet kann keine Daten für andere anlegen');
select throws_ok($$ update public.profiles set roles = array['athlete','admin'] where id = '00000000-0000-4000-a000-00000000000a' $$,
  '42501', null, 'Athlet kann sich keine Rollen geben');
-- Jüngste Änderung gewinnt: älterer Stand überschreibt nicht
update public.records set data = '{"v":0}', updated_at = '2026-11-21T09:00:00Z' where key = 'sessions:t1';
select is((select data->>'v' from public.records where key = 'sessions:t1'), '1', 'Älterer Stand überschreibt keinen neueren');
update public.records set data = '{"v":2}', updated_at = '2026-11-21T11:00:00Z' where key = 'sessions:t1';
select is((select data->>'v' from public.records where key = 'sessions:t1'), '2', 'Neuerer Stand wird übernommen');
select is((select count(*)::int from public.team_season), 1, 'Athlet liest die Teamdaten');
select is(pg_temp.zeilen($q$ update public.team_season set data = '{"x":1}' $q$), 0, 'Athlet ändert keine Teamdaten');
select is(pg_temp.zeilen($q$ update public.profiles set name = 'Athlet A' where id = '00000000-0000-4000-a000-00000000000a' $q$), 1,
  'Athlet ändert den eigenen Namen (Trigger feuert trotz entzogener Aufrufrechte)');

select is((select planner->>'von' from public.meine_regeln()), 'A', 'Athlet liest die eigenen Planungsregeln');
select throws_ok($$ update public.profiles set planner = '{}' where id = '00000000-0000-4000-a000-00000000000a' $$, '42501', null, 'Planungsregeln lassen sich nicht über das Profil ändern');

-- ---- Athlet B ----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into public.records (athlete_id, key, data, updated_at) values ('00000000-0000-4000-a000-00000000000b', 'sessions:t2', '{}', now());
insert into public.records (athlete_id, key, data, updated_at) values ('00000000-0000-4000-a000-00000000000b', 'push:_', '{"subs":[]}', now());
select is((select count(*)::int from public.records), 2, 'Athlet sieht nur eigene Daten');
select throws_ok($$ insert into public.records (athlete_id, key, data, updated_at) values ('00000000-0000-4000-a000-00000000000b', 'sessions:gross', to_jsonb(repeat('x', 600000)), now()) $$, '23514', null, 'Übergroße Datensätze werden abgelehnt');
select is((select count(*)::int from public.profiles), 1, 'Athlet sieht nur das eigene Profil');
select is(pg_temp.zeilen($q$ update public.records set data = '{"fremd":1}' where athlete_id = '00000000-0000-4000-a000-00000000000a' $q$), 0,
  'Athlet ändert keine fremden Daten');

-- ---- Coach C ----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.records where athlete_id in ('00000000-0000-4000-a000-00000000000a','00000000-0000-4000-a000-00000000000b')), 2,
  'Coach liest die Daten aller Athleten');
select is((select count(*)::int from public.records where key = 'push:_' and athlete_id = '00000000-0000-4000-a000-00000000000b'), 0, 'Coach sieht keine Push-Abos der Athleten');
select is(pg_temp.zeilen($q$ update public.records set data = '{"coach":1}' $q$), 0, 'Coach kann nichts ändern');
select throws_ok($$ insert into public.records (athlete_id, key, data, updated_at) values ('00000000-0000-4000-a000-00000000000a', 'sessions:c', '{}', now()) $$,
  '42501', null, 'Coach kann für Athleten nichts anlegen');
select is(pg_temp.zeilen($q$ update public.profiles set name = 'x' where id = '00000000-0000-4000-a000-00000000000a' $q$), 0,
  'Coach ändert keine Profile anderer');

select is((select count(*)::int from (select id, name, roles, active from public.profiles) p where p.id = '00000000-0000-4000-a000-00000000000a'), 1, 'Coach sieht Name, Rollen und Status');
select throws_ok($$ select planner, nutrition from public.profiles $$, '42501', null, 'Coach liest keine persönlichen Planungs- und Ernährungsregeln');

-- ---- ohne Anmeldung ----
reset role; set local role anon;
select throws_ok($$ select count(*) from public.records $$, '42501', null, 'Ohne Anmeldung kein Zugriff');
select throws_ok($$ select * from public.meine_regeln() $$, '42501', null, 'Ohne Anmeldung keine Planungsregeln');
select throws_ok($$ select private.has_role('admin') $$, '42501', null, 'Ohne Anmeldung keine Rollen-Abfrage');

reset role;

-- ---- Ranglisten, Admin-Übersicht, Konto löschen (M4/M6) ----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
select lives_ok($$ insert into public.rankings (athlete_id, discipline, name, grp, value, score) values ('00000000-0000-4000-a000-00000000000a','squat','A','RB',150,100) $$, 'Athlet trägt sich in die Rangliste ein');
select throws_ok($$ insert into public.rankings (athlete_id, discipline, value) values ('00000000-0000-4000-a000-00000000000b','squat',200) $$, '42501', null, 'Athlet trägt niemand anderen ein');
select throws_ok($$ update public.rankings set grp = '"><img>' where athlete_id = '00000000-0000-4000-a000-00000000000a' $$, '23514', null, 'Rangliste: Gruppe nur als Kürzel');
select throws_ok($$ select * from public.admin_users() $$, '42501', null, 'Admin-Übersicht nur für den Admin');
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.rankings where athlete_id = '00000000-0000-4000-a000-00000000000a'), 1, 'Andere Athleten sehen die Rangliste');
reset role; select set_config('request.jwt.claims', '', true);
update public.profiles set active = false where id = '00000000-0000-4000-a000-00000000000a'; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
select is(pg_temp.zeilen($q$ update public.rankings set value = 1 $q$), 0, 'Gesperrtes Konto ändert keine Ranglisten-Einträge');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
select is(pg_temp.zeilen($q$ update public.rankings set value = 1 where athlete_id = '00000000-0000-4000-a000-00000000000a' $q$), 0, 'Fremde Ranglisten-Einträge bleiben unverändert');
select lives_ok($$ select public.delete_me() $$, 'Athlet löscht sein Konto');

-- ---- Härtung: interne Funktionen nicht über die API aufrufbar ----
reset role;
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('has_role','is_active')),
  'Rollen-Hilfsfunktionen liegen nicht mehr im öffentlichen Schema');
select ok(not has_function_privilege('anon', 'public.on_auth_user_created()', 'execute'), 'Trigger-Funktion für neue Konten nicht ohne Anmeldung aufrufbar');
select ok(not has_function_privilege('authenticated', 'public.profiles_guard()', 'execute'), 'Rollen-Schutz-Trigger nicht direkt aufrufbar');
select ok(not has_function_privilege('anon', 'private.is_active()', 'execute'), 'Aktiv-Prüfung nicht ohne Anmeldung aufrufbar');
select ok(not has_table_privilege('authenticated', 'public.push_state', 'select'), 'Versandstatus der Erinnerungen nur für den Server');

select * from finish();
rollback;
