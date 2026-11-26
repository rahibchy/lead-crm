-- 0008_hardening.sql
-- 1) Only real time zone names can be saved (a typo would otherwise break date logic).
-- 2) The daily job does nothing until `npm run cron:setup` has stored the app's address.

create or replace function public.is_valid_timezone(tz text)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = tz);
$$;
revoke execute on function public.is_valid_timezone(text) from public, anon;
grant execute on function public.is_valid_timezone(text) to authenticated, service_role;

alter table public.app_settings
  add constraint app_settings_timezone_valid check (public.is_valid_timezone(timezone));

create or replace function internal.call_digest()
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_url    text := (select decrypted_secret from vault.decrypted_secrets where name = 'crm_digest_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'crm_cron_secret');
begin
  if v_url is null or v_secret is null then
    return null; -- not configured yet
  end if;
  return net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end $$;
revoke all on function internal.call_digest() from public, anon, authenticated;
