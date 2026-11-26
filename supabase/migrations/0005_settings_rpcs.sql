-- 0005_settings_rpcs.sql
-- Settings operations that must happen all-or-nothing, plus a global guard so new
-- functions are never callable by PUBLIC (and therefore anon) by default.

-- Postgres grants EXECUTE on new functions to PUBLIC unless the creating role's global
-- default privileges say otherwise (a schema-scoped revoke can't undo that).
alter default privileges for role postgres revoke execute on functions from public;

-- ---------------------------------------------------------------------------
-- Delete a stage, first moving its leads to another stage of the same project.
-- Runs as the calling user (RLS + stage guards apply); one transaction.
-- ---------------------------------------------------------------------------
create or replace function public.delete_stage(p_stage uuid, p_move_to uuid default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_project     uuid;
  v_kind        public.stage_kind;
  v_target_proj uuid;
  v_target_kind public.stage_kind;
  v_count       int;
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'CRM: only admins can delete stages';
  end if;

  select project_id, kind into v_project, v_kind from public.stages where id = p_stage;
  if v_project is null then
    raise exception using errcode = 'P0002', message = 'CRM: stage not found';
  end if;

  select count(*) into v_count from public.leads where project_id = v_project and stage_id = p_stage;
  if v_count > 0 then
    if p_move_to is null then
      raise exception using errcode = 'P0001',
        message = format('CRM: this stage still has %s lead(s); choose where to move them', v_count);
    end if;
    select project_id, kind into v_target_proj, v_target_kind from public.stages where id = p_move_to;
    if v_target_proj is distinct from v_project or p_move_to = p_stage then
      raise exception using errcode = 'P0001', message = 'CRM: choose another stage in the same project';
    end if;
    if v_target_kind = 'lost' and v_kind <> 'lost' then
      raise exception using errcode = 'P0001',
        message = 'CRM: leads can''t be moved into a Lost stage in bulk (each one needs a reason)';
    end if;
    update public.leads set stage_id = p_move_to where project_id = v_project and stage_id = p_stage;
  end if;

  delete from public.stages where id = p_stage;
end $$;

-- ---------------------------------------------------------------------------
-- Reorder stages / custom fields: ids in their new order.
-- ---------------------------------------------------------------------------
create or replace function public.reorder_stages(p_project uuid, p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'CRM: only admins can reorder stages';
  end if;
  update public.stages s
     set position = array_position(p_ids, s.id) - 1
   where s.project_id = p_project and s.id = any (p_ids);
end $$;

create or replace function public.reorder_custom_fields(p_project uuid, p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception using errcode = '42501', message = 'CRM: only admins can reorder fields';
  end if;
  update public.custom_fields f
     set position = array_position(p_ids, f.id) - 1
   where f.project_id = p_project and f.id = any (p_ids);
end $$;

revoke execute on function
  public.delete_stage(uuid, uuid), public.reorder_stages(uuid, uuid[]), public.reorder_custom_fields(uuid, uuid[])
  from public, anon;
grant execute on function
  public.delete_stage(uuid, uuid), public.reorder_stages(uuid, uuid[]), public.reorder_custom_fields(uuid, uuid[])
  to authenticated;
