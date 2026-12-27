-- AOS · Zugriffsregeln Coach-Chat (Roadmap C3): Chats sind privat, schreiben nur der Server.
begin;
select plan(20);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-b000-00000000000a', 'ca@test.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-00000000000b', 'cb@test.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-b000-00000000000c', 'cc@test.invalid', 'authenticated', 'authenticated');
update public.profiles set roles = array['coach','admin'] where id = '00000000-0000-4000-b000-00000000000c';

-- Server (service_role) legt Nachricht und Vorschlag für Athlet A an und zählt den Verbrauch
set local role service_role;
insert into public.coach_messages (athlete_id, rolle, text) values ('00000000-0000-4000-b000-00000000000a', 'athlet', 'Donnerstag geht nicht');
insert into public.coach_vorschlaege (athlete_id, aktion, parameter) values ('00000000-0000-4000-b000-00000000000a', 'tag_frei', '{"datum":"2027-01-14"}');
select ok(public.coach_anfrage('00000000-0000-4000-b000-00000000000a', 2), 'Erste Anfrage des Tages ist frei');
select lives_ok($$ select public.coach_zaehlen('00000000-0000-4000-b000-00000000000a', 1000, 200, 0.0015) $$, 'Server zählt den Verbrauch');
select ok(public.coach_anfrage('00000000-0000-4000-b000-00000000000a', 2), 'Zweite Anfrage ist frei');
select ok(not public.coach_anfrage('00000000-0000-4000-b000-00000000000a', 2), 'Über dem Tageslimit lehnt die Datenbank ab');
select lives_ok($$ select public.coach_zaehlen('00000000-0000-4000-b000-00000000000a', 1000, 200, 0.0015) $$, 'Server zählt ein zweites Mal');
select is((select anfragen from public.coach_nutzung where athlete_id = '00000000-0000-4000-b000-00000000000a'), 2, 'Zweite Anfrage desselben Tages wird hochgezählt');

-- ---- Athlet A ----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-b000-00000000000a","role":"authenticated"}', true);
select is((select count(*)::int from public.coach_messages), 1, 'Athlet liest seine Nachrichten');
select throws_ok($$ insert into public.coach_messages (athlete_id, rolle, text) values ('00000000-0000-4000-b000-00000000000a', 'coach', 'gefälscht') $$,
  '42501', null, 'Athlet kann keine Nachrichten selbst anlegen');
select throws_ok($$ select public.coach_zaehlen('00000000-0000-4000-b000-00000000000a', 0, 0, 0) $$, '42501', null, 'Athlet kann den Verbrauch nicht verändern');
select throws_ok($$ update public.coach_nutzung set anfragen = 0 $$, '42501', null, 'Athlet setzt sein Tageslimit nicht zurück');
select throws_ok($$ update public.coach_vorschlaege set aktion = 'trainingstage' $$, '42501', null, 'Athlet ändert am Vorschlag nur den Status');
with x as (update public.coach_vorschlaege set status = 'angenommen', entschieden_at = now() returning 1) select is((select count(*)::int from x), 1, 'Athlet nimmt seinen Vorschlag an');
with x as (update public.coach_vorschlaege set status = 'offen' returning 1) select is((select count(*)::int from x), 0, 'Entschiedener Vorschlag bleibt entschieden');

-- ---- Athlet B ----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-b000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from public.coach_messages), 0, 'Athlet B sieht keine Nachrichten von A');
select is((select count(*)::int from public.coach_vorschlaege), 0, 'Athlet B sieht keine Vorschläge von A');
with x as (delete from public.coach_messages returning 1) select is((select count(*)::int from x), 0, 'Athlet B löscht keine Nachrichten von A');

-- ---- Coach + Admin ----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-b000-00000000000c","role":"authenticated"}', true);
select is((select count(*)::int from public.coach_messages), 0, 'Coach/Admin liest keine Chats');
select is((select count(*)::int from public.coach_nutzung), 0, 'Coach/Admin sieht keinen Verbrauch einzelner Athleten');
select ok((select anfragen from public.coach_verbrauch_monat() where monat = to_char(now() at time zone 'Europe/Vienna', 'YYYY-MM')) >= 2, 'Admin sieht nur Monatssummen');

-- ---- Athlet A löscht seinen Verlauf ----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-b000-00000000000a","role":"authenticated"}', true);
with x as (delete from public.coach_messages returning 1) select is((select count(*)::int from x), 1, 'Athlet löscht seinen Verlauf');

reset role;
select * from finish();
rollback;
