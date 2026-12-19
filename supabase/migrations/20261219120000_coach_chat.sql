-- AOS · Coach-Chat „Engine entscheidet, Chat übersetzt“ (AOS_DATA/docs/AOS_Coach_Chat_Architektur.md 8, Roadmap C3)
-- Chats sind privat: nur der Athlet selbst liest seine Nachrichten und Vorschläge – Coach und Admin nicht.
-- Geschrieben wird nur von der Funktion „coach“ (Server); der Athlet ändert nur den Status seiner Vorschläge
-- und darf seinen Verlauf löschen. Verbrauch (Tokens, Kosten) nur für Limits und Budget, ohne Inhalte.

-- ---------- Nachrichten ----------
create table public.coach_messages (
  id              bigint generated always as identity primary key,
  athlete_id      uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  rolle           text not null check (rolle in ('athlet','coach')),
  text            text not null check (length(text) <= 4000),
  werkzeuge       jsonb,                                   -- nur Namen + Parameter, keine Ergebnisse
  vorschlag_id    bigint,
  modell          text,
  engine_version  text
);
create index coach_messages_athlet on public.coach_messages (athlete_id, created_at desc);

-- ---------- Vorschläge (Änderungen, die der Athlet bestätigt) ----------
create table public.coach_vorschlaege (
  id              bigint generated always as identity primary key,
  athlete_id      uuid not null references public.profiles(id) on delete cascade,
  message_id      bigint references public.coach_messages(id) on delete set null,
  aktion          text not null check (aktion ~ '^[a-z_]{3,40}$'),
  parameter       jsonb not null default '{}'::jsonb,
  vorschau        jsonb not null default '[]'::jsonb,
  begruendungen   jsonb not null default '[]'::jsonb,
  basis_stand     timestamptz,
  engine_version  text,
  status          text not null default 'offen' check (status in ('offen','angenommen','abgelehnt','verfallen')),
  created_at      timestamptz not null default now(),
  entschieden_at  timestamptz,
  verfaellt_at    timestamptz not null default now() + interval '24 hours'
);
create index coach_vorschlaege_athlet on public.coach_vorschlaege (athlete_id, created_at desc);
create index coach_vorschlaege_message on public.coach_vorschlaege (message_id);
alter table public.coach_messages add constraint coach_messages_vorschlag
  foreign key (vorschlag_id) references public.coach_vorschlaege(id) on delete set null;
create index coach_messages_vorschlag on public.coach_messages (vorschlag_id);

-- ---------- Verbrauch je Athlet und Tag (Limits, Budget) ----------
create table public.coach_nutzung (
  athlete_id  uuid not null references public.profiles(id) on delete cascade,
  tag         date not null,
  anfragen    int not null default 0,
  tokens_ein  bigint not null default 0,
  tokens_aus  bigint not null default 0,
  kosten_usd  numeric(10,5) not null default 0,
  primary key (athlete_id, tag)
);

-- ---------- Zugriffsregeln ----------
alter table public.coach_messages    enable row level security;
alter table public.coach_vorschlaege enable row level security;
alter table public.coach_nutzung     enable row level security;

create policy coach_messages_read   on public.coach_messages for select to authenticated using (athlete_id = (select auth.uid()));
create policy coach_messages_delete on public.coach_messages for delete to authenticated using (athlete_id = (select auth.uid()));
create policy coach_vorschlaege_read   on public.coach_vorschlaege for select to authenticated using (athlete_id = (select auth.uid()));
create policy coach_vorschlaege_status on public.coach_vorschlaege for update to authenticated
  using (athlete_id = (select auth.uid()) and status = 'offen') with check (athlete_id = (select auth.uid()) and status in ('angenommen','abgelehnt'));
create policy coach_vorschlaege_delete on public.coach_vorschlaege for delete to authenticated using (athlete_id = (select auth.uid()));
create policy coach_nutzung_read on public.coach_nutzung for select to authenticated using (athlete_id = (select auth.uid()));

revoke all on public.coach_messages, public.coach_vorschlaege, public.coach_nutzung from anon, authenticated;
grant select, delete on public.coach_messages to authenticated;
grant select, delete on public.coach_vorschlaege to authenticated;
grant update (status, entschieden_at) on public.coach_vorschlaege to authenticated;
grant select on public.coach_nutzung to authenticated;
grant all on public.coach_messages, public.coach_vorschlaege, public.coach_nutzung to service_role;

-- ---------- Verbrauch zählen (nur der Server) ----------
-- service_role umgeht RLS; die Funktion zählt atomar hoch (Tageswechsel nach Wiener Zeit)
create or replace function public.coach_zaehlen(a uuid, ein bigint, aus bigint, usd numeric) returns void
language sql security invoker set search_path = '' as $$
  insert into public.coach_nutzung (athlete_id, tag, anfragen, tokens_ein, tokens_aus, kosten_usd)
  values (a, (now() at time zone 'Europe/Vienna')::date, 1, ein, aus, usd)
  on conflict (athlete_id, tag) do update set anfragen = public.coach_nutzung.anfragen + 1,
    tokens_ein = public.coach_nutzung.tokens_ein + excluded.tokens_ein, tokens_aus = public.coach_nutzung.tokens_aus + excluded.tokens_aus,
    kosten_usd = public.coach_nutzung.kosten_usd + excluded.kosten_usd;
$$;
revoke all on function public.coach_zaehlen(uuid, bigint, bigint, numeric) from public, anon, authenticated;
grant execute on function public.coach_zaehlen(uuid, bigint, bigint, numeric) to service_role;

-- Monatssummen für den Admin: nur Anzahl und Kosten, keine Inhalte, keine Namen
create or replace function public.coach_verbrauch_monat() returns table (monat text, anfragen bigint, athleten bigint, kosten_usd numeric)
language sql stable security definer set search_path = '' as $$
  select to_char(tag, 'YYYY-MM'), sum(anfragen)::bigint, count(distinct athlete_id)::bigint, round(sum(kosten_usd), 2)
  from public.coach_nutzung where public.is_admin() group by 1 order by 1 desc limit 12;
$$;
revoke all on function public.coach_verbrauch_monat() from public, anon;
grant execute on function public.coach_verbrauch_monat() to authenticated;

-- ---------- Einstellungen (nur Admin ändert; alle Angemeldeten lesen über ref_docs) ----------
insert into public.ref_docs (name, data) values ('coach_config',
  '{"an":true,"modell":"claude-haiku-5-5","limit_tag":30,"budget_monat_usd":20,"aufbewahrung_tage":90,"max_tokens":600}'::jsonb)
on conflict (name) do nothing;

-- ---------- Aufräumen: Nachrichten nach der Aufbewahrungszeit, Vorschläge nach 30 Tagen, offene verfallen ----------
do $$ begin
  if exists (select 1 from cron.job where jobname = 'aos-coach-aufraeumen') then perform cron.unschedule('aos-coach-aufraeumen'); end if;
end $$;
select cron.schedule('aos-coach-aufraeumen', '23 3 * * *', $job$
  delete from public.coach_messages where created_at < now() - make_interval(days =>
    coalesce((select (data->>'aufbewahrung_tage')::int from public.ref_docs where name = 'coach_config'), 90));
  delete from public.coach_vorschlaege where created_at < now() - interval '30 days';
  update public.coach_vorschlaege set status = 'verfallen' where status = 'offen' and verfaellt_at < now();
  delete from public.coach_nutzung where tag < (now() - interval '400 days')::date;
$job$);
