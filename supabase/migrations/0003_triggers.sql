-- 0003_triggers.sql
-- Automatic behaviour that no screen or import can skip:
--   * a profile for every login (first one becomes Admin)
--   * default pipeline for every new project
--   * stage safety rules (keep one Won and one Lost stage)
--   * Lost needs a reason
--   * timeline entries for creation, stage changes and field edits, stamped with who and when

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_first boolean;
begin
  -- serialize so two simultaneous first sign-ups can't both become admin
  perform pg_advisory_xact_lock(hashtext('crm_first_user'));
  select not exists (select 1 from public.profiles) into v_first;

  insert into public.profiles (id, email, full_name, role, active)
  values (
    new.id,
    coalesce(lower(new.email), ''),
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    case when v_first then 'admin'::public.user_role else 'member'::public.user_role end,
    -- Only the very first user, or users the Admin adds through the CRM (the server sets
    -- app_metadata.crm_invited, which users cannot set themselves), start active.
    v_first or coalesce((new.raw_app_meta_data ->> 'crm_invited')::boolean, false)
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users created before this migration ran: the earliest becomes the active Admin,
-- anyone else waits for the Admin to give access.
insert into public.profiles (id, email, full_name, role, active)
select u.id,
       coalesce(lower(u.email), ''),
       coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(u.email, ''), '@', 1)),
       case when row_number() over (order by u.created_at) = 1 then 'admin'::public.user_role else 'member'::public.user_role end,
       row_number() over (order by u.created_at) = 1
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
  and not exists (select 1 from public.profiles);

-- Supabase's admin createUser saves app_metadata in a second step after the insert, so the
-- insert trigger above can't see crm_invited yet. Activate the profile when the flag appears.
-- (The Team page also activates explicitly; this is a safety net.)
create or replace function public.handle_user_invited()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set active = true where id = new.id and not active;
  return new;
end $$;

create trigger on_auth_user_invited
  after update of raw_app_meta_data on auth.users
  for each row
  when (coalesce((new.raw_app_meta_data ->> 'crm_invited')::boolean, false)
        and not coalesce((old.raw_app_meta_data ->> 'crm_invited')::boolean, false))
  execute function public.handle_user_invited();

create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(lower(new.email), '') where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- Projects: default pipeline
-- ---------------------------------------------------------------------------
create or replace function public.create_default_stages()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.stages (project_id, name, position, kind) values
    (new.id, 'Outreach',    0, 'open'),
    (new.id, 'Demo',        1, 'open'),
    (new.id, 'Negotiation', 2, 'open'),
    (new.id, 'Onboarded',   3, 'won'),
    (new.id, 'Lost',        4, 'lost');
  return new;
end $$;

create trigger projects_default_stages
  after insert on public.projects
  for each row execute function public.create_default_stages();

-- ---------------------------------------------------------------------------
-- Stages: keep at least one Won and one Lost stage; kind only changes on an empty stage.
-- (Deleting a stage that still has leads is blocked by the leads foreign key.)
-- ---------------------------------------------------------------------------
create or replace function public.guard_stage_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- The whole project is being deleted (cascade): nothing to protect.
  if tg_op = 'DELETE' and not exists (select 1 from public.projects where id = old.project_id) then
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if new.project_id <> old.project_id then
      raise exception using errcode = 'P0001', message = 'CRM: a stage cannot move to another project';
    end if;
    if new.kind = old.kind then
      return new;   -- rename / reorder
    end if;
  end if;

  -- Serialize stage deletes/kind changes per project so two admins can't both remove
  -- the last Won/Lost stage at the same moment.
  perform 1 from public.projects where id = old.project_id for update;

  if tg_op = 'UPDATE' then
    if exists (select 1 from public.leads where project_id = old.project_id and stage_id = old.id) then
      raise exception using errcode = 'P0001',
        message = 'CRM: move this stage''s leads out before changing its type';
    end if;
  end if;

  if old.kind in ('won', 'lost') and not exists (
    select 1 from public.stages
    where project_id = old.project_id and kind = old.kind and id <> old.id
  ) then
    raise exception using errcode = 'P0001',
      message = format('CRM: each project needs at least one %s stage', old.kind);
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger stages_guard
  before update or delete on public.stages
  for each row execute function public.guard_stage_change();

-- ---------------------------------------------------------------------------
-- Leads: tidy input, timestamps, Lost reason rule
-- ---------------------------------------------------------------------------
create or replace function public.leads_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind public.stage_kind;
begin
  if tg_op = 'INSERT' then
    new.created_at       := now();
    new.stage_changed_at := now();
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
  else
    if new.stage_id is distinct from old.stage_id then
      new.stage_changed_at := now();
    end if;
  end if;
  new.updated_at := now();

  -- tidy text: trim, blanks become empty (null)
  new.company_name := btrim(new.company_name);
  new.contact_name := nullif(btrim(new.contact_name), '');
  new.email        := nullif(lower(btrim(new.email)), '');
  new.phone        := nullif(btrim(new.phone), '');
  new.source       := nullif(btrim(new.source), '');
  new.notes        := nullif(btrim(new.notes), '');
  new.next_step    := nullif(btrim(new.next_step), '');
  new.lost_reason  := nullif(btrim(new.lost_reason), '');
  new.tags := coalesce(
    (select array_agg(t order by first_pos) from (
       select btrim(t) as t, min(pos) as first_pos
       from unnest(new.tags) with ordinality as u(t, pos)
       where btrim(t) <> '' group by btrim(t)) s),
    '{}');

  -- The owner must be an active person who can see this project (otherwise reminder
  -- emails could leak lead details to someone without access).
  if new.owner_id is not null
     and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id)
     and not exists (
       select 1 from public.profiles p
       where p.id = new.owner_id and p.active
         and (p.role = 'admin' or exists (
               select 1 from public.project_members m
               where m.project_id = new.project_id and m.user_id = new.owner_id)))
  then
    raise exception using errcode = '23514',
      message = 'CRM: the owner must be an active teammate with access to this project';
  end if;

  select kind into v_kind from public.stages where id = new.stage_id;
  if v_kind = 'lost' then
    if new.lost_reason is null then
      raise exception using errcode = '23514',
        message = 'CRM: a reason is required to move a lead to Lost';
    end if;
  else
    new.lost_reason := null;   -- reviving clears it (the old reason stays in the timeline)
  end if;

  return new;
end $$;

create trigger leads_before_write
  before insert or update on public.leads
  for each row execute function public.leads_before_write();

-- ---------------------------------------------------------------------------
-- Leads: timeline entries
-- ---------------------------------------------------------------------------
create or replace function public.leads_after_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old_name text; v_old_kind public.stage_kind;
  v_new_name text; v_new_kind public.stage_kind;
  v_changes  jsonb;
  v_custom   jsonb;
begin
  if tg_op = 'INSERT' then
    select name into v_new_name from public.stages where id = new.stage_id;
    insert into public.activities (lead_id, project_id, actor_id, type, body, data)
    values (new.id, new.project_id, auth.uid(), 'created', new.lost_reason,
            jsonb_build_object('stage', v_new_name));
    return null;
  end if;

  -- stage change / lost / revive
  if new.stage_id is distinct from old.stage_id then
    select name, kind into v_old_name, v_old_kind from public.stages where id = old.stage_id;
    select name, kind into v_new_name, v_new_kind from public.stages where id = new.stage_id;
    insert into public.activities (lead_id, project_id, actor_id, type, body, data)
    values (
      new.id, new.project_id, auth.uid(),
      case when v_new_kind = 'lost' then 'lost'::public.activity_type
           when v_old_kind = 'lost' then 'revived'::public.activity_type
           else 'stage_change'::public.activity_type end,
      case when v_new_kind = 'lost' then new.lost_reason end,
      jsonb_build_object('from', v_old_name, 'to', v_new_name,
                         'from_id', old.stage_id, 'to_id', new.stage_id)
    );
  end if;

  -- field edits (one timeline entry listing every changed field)
  select coalesce(jsonb_agg(jsonb_build_object('field', f.label, 'from', f.o, 'to', f.n) order by f.ord), '[]'::jsonb)
  into v_changes
  from (values
    (1,  'Company',        old.company_name,                 new.company_name),
    (2,  'Contact',        old.contact_name,                 new.contact_name),
    (3,  'Email',          old.email,                        new.email),
    (4,  'Phone',          old.phone,                        new.phone),
    (5,  'Deal value',     old.deal_value::text,             new.deal_value::text),
    (6,  'Source',         old.source,                       new.source),
    (7,  'Tags',           array_to_string(old.tags, ', '),  array_to_string(new.tags, ', ')),
    (8,  'Owner',
         (select full_name from public.profiles where id = old.owner_id),
         (select full_name from public.profiles where id = new.owner_id)),
    (9,  'Notes',          old.notes,                        new.notes),
    (10, 'Next step',      old.next_step,                    new.next_step),
    (11, 'Next follow-up', old.next_follow_up::text,         new.next_follow_up::text),
    -- a Lost reason edited while staying in Lost (moving in/out is logged above)
    (12, 'Lost reason',
         case when new.stage_id = old.stage_id then old.lost_reason end,
         case when new.stage_id = old.stage_id then new.lost_reason end)
  ) as f(ord, label, o, n)
  where f.o is distinct from f.n;

  select coalesce(jsonb_agg(jsonb_build_object(
           'field', coalesce(cf.label, k.key),
           'from',  old.custom ->> k.key,
           'to',    new.custom ->> k.key)), '[]'::jsonb)
  into v_custom
  from (select jsonb_object_keys(old.custom) as key
        union
        select jsonb_object_keys(new.custom)) k
  left join public.custom_fields cf on cf.project_id = new.project_id and cf.key = k.key
  where (old.custom -> k.key) is distinct from (new.custom -> k.key);

  v_changes := v_changes || v_custom;
  if jsonb_array_length(v_changes) > 0 then
    insert into public.activities (lead_id, project_id, actor_id, type, data)
    values (new.id, new.project_id, auth.uid(), 'field_edit', jsonb_build_object('changes', v_changes));
  end if;

  return null;
end $$;

create trigger leads_after_write
  after insert or update on public.leads
  for each row execute function public.leads_after_write();

-- ---------------------------------------------------------------------------
-- Notes: always in the writer's own name, always in the lead's own project
-- ---------------------------------------------------------------------------
create or replace function public.activities_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.actor_id := auth.uid();
    new.data := '{}'::jsonb;   -- users can only write plain notes
  end if;
  new.created_at := now();
  -- project always comes from the lead, never from the client
  select project_id into new.project_id from public.leads where id = new.lead_id;
  if new.type = 'note' and nullif(btrim(new.body), '') is null then
    raise exception using errcode = '23514', message = 'CRM: a note cannot be empty';
  end if;
  new.body := nullif(btrim(new.body), '');
  return new;
end $$;

create trigger activities_before_insert
  before insert on public.activities
  for each row execute function public.activities_before_insert();
