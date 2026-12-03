-- AOS · Push-Erinnerungen zuverlässig stündlich (Roadmap M4.7)
-- Die GitHub-Action im Datenrepo lief per Zeitplan oft nur 1–3× am Tag. Jetzt löst pg_cron in Supabase jede Stunde
-- die Edge Function "erinnerungen" aus. Das Geheimnis für den Aufruf liegt im Supabase Vault (Name aos_cron_secret),
-- nicht in diesem öffentlichen Repo.

-- Versandstatus (was heute schon verschickt wurde) – nur der Server liest und schreibt
create table if not exists public.push_state (
  id int primary key check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.push_state enable row level security;
revoke all on public.push_state from anon, authenticated;
grant all on public.push_state to service_role;
insert into public.push_state (id) values (1) on conflict (id) do nothing;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Stündlich um :07 (wie bisher); die Funktion entscheidet selbst, ob eine Erinnerung fällig ist
do $$ begin
  if exists (select 1 from cron.job where jobname = 'aos-erinnerungen') then perform cron.unschedule('aos-erinnerungen'); end if;
end $$;
select cron.schedule('aos-erinnerungen', '7 * * * *', $job$
  select net.http_post(
    url := 'https://sraocwhvkisomjjoqznr.supabase.co/functions/v1/erinnerungen',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'aos_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
  where exists (select 1 from vault.decrypted_secrets where name = 'aos_cron_secret');
$job$);
