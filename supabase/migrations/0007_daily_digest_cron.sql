-- 0007_daily_digest_cron.sql
-- Calls the app's digest endpoint every day at 08:00 Asia/Dhaka (02:00 UTC).
-- The endpoint URL and secret live in Supabase Vault (set by `npm run cron:setup`),
-- never in this file. Each run also counts as database activity, which helps keep the
-- free project from being paused for inactivity.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create schema if not exists internal;
revoke all on schema internal from public, anon, authenticated;

create or replace function internal.call_digest()
returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'crm_digest_url'),
    headers := jsonb_build_object(
                 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'crm_cron_secret'),
                 'Content-Type', 'application/json'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
$$;
revoke all on function internal.call_digest() from public, anon, authenticated;

-- (Re)create the schedule: 02:00 UTC = 08:00 in Dhaka (UTC+6, no daylight saving).
select cron.unschedule(jobid) from cron.job where jobname = 'crm-daily-digest';
select cron.schedule('crm-daily-digest', '0 2 * * *', 'select internal.call_digest()');
