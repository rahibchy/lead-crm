-- 0010_lost_custom_admin.sql
-- 1) Moving a lead to Lost clears its follow-up date, so dead leads stop showing as overdue.
--    A date set in the same save, or added later, is kept.
-- 2) Custom fields are merged key by key, so two people editing one lead don't overwrite each other.
-- 3) The last active admin can't be demoted or removed, even by two admins at the same moment.

create or replace function public.leads_clear_follow_up_on_lost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.stage_id is distinct from old.stage_id
     and new.next_follow_up is not distinct from old.next_follow_up
     and (select kind from public.stages where id = new.stage_id) = 'lost'
     and (select kind from public.stages where id = old.stage_id) <> 'lost'
  then
    new.next_follow_up := null;
  end if;
  return new;
end $$;

create trigger leads_clear_follow_up_on_lost
  before update on public.leads
  for each row execute function public.leads_clear_follow_up_on_lost();

-- p_changes holds only the fields the person changed; a null value clears that field.
-- Runs as the calling user, so row security applies.
create or replace function public.merge_lead_custom(p_lead uuid, p_changes jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.leads set custom = jsonb_strip_nulls(custom || p_changes) where id = p_lead;
  if not found then
    raise exception using errcode = 'P0002', message = 'CRM: this lead was deleted or you no longer have access to it';
  end if;
end $$;
revoke execute on function public.merge_lead_custom(uuid, jsonb) from public, anon;
grant execute on function public.merge_lead_custom(uuid, jsonb) to authenticated;

create or replace function public.guard_last_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- one at a time, so the second of two demotions sees the first
  perform pg_advisory_xact_lock(hashtext('crm_last_admin'));
  if not exists (select 1 from public.profiles where role = 'admin' and active and id <> old.id) then
    raise exception using errcode = 'P0001', message = 'CRM: you can''t remove or demote the last admin';
  end if;
  return new;
end $$;

create trigger profiles_guard_last_admin
  before update on public.profiles
  for each row
  when (old.role = 'admin' and old.active and not (new.role = 'admin' and new.active))
  execute function public.guard_last_admin();
