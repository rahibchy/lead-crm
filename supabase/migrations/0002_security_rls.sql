-- 0002_security_rls.sql
-- Row Level Security: who can see and change what.
--   * Admin (active): everything.
--   * Member (active): projects they were added to, and everything inside them.
--   * Removed (active = false), uninvited, or logged out: nothing.

-- ---------------------------------------------------------------------------
-- Table privileges. Logged-out visitors (anon) get nothing at all.
-- ---------------------------------------------------------------------------
-- Supabase grants ALL on every table to anon and authenticated by default; start from zero
-- and grant back exactly what is needed (RLS then filters the rows).
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.projects, public.project_members, public.stages, public.custom_fields
  to authenticated;
grant select, insert, delete on public.leads to authenticated;
-- Leads can never be moved to another project, nor their author/timestamps rewritten.
grant update (
  stage_id, company_name, contact_name, email, phone, deal_value, source, tags,
  owner_id, notes, next_step, next_follow_up, lost_reason, custom, board_position
) on public.leads to authenticated;
grant select, insert on public.activities to authenticated;        -- history is never edited
grant select on public.profiles, public.app_settings to authenticated;
grant update (full_name) on public.profiles to authenticated;      -- users may only rename themselves
grant update (currency, timezone, updated_at) on public.app_settings to authenticated;
revoke all on public.digest_log from authenticated;                -- server only

-- ---------------------------------------------------------------------------
-- Helper functions. SECURITY DEFINER so policies can read profiles/project_members
-- without recursing into their own RLS. Each depends only on auth.uid().
-- ---------------------------------------------------------------------------
create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin');
$$;

-- Projects the current user may open (all projects for an admin).
create or replace function public.my_project_ids()
returns setof uuid language sql stable security definer set search_path = '' rows 20 as $$
  select p.id from public.projects p
  where exists (select 1 from public.profiles pr where pr.id = auth.uid() and pr.active and pr.role = 'admin')
  union
  select m.project_id from public.project_members m
  join public.profiles pr on pr.id = m.user_id
  where m.user_id = auth.uid() and pr.active;
$$;

-- Functions get EXECUTE for PUBLIC by default (default-privilege revokes can't undo that), so revoke explicitly.
revoke execute on function public.is_active_user(), public.is_admin(), public.my_project_ids() from public, anon;
grant execute on function public.is_active_user(), public.is_admin(), public.my_project_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere (a table with RLS on and no policy is invisible).
-- ---------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.app_settings    enable row level security;
alter table public.projects        enable row level security;
alter table public.project_members enable row level security;
alter table public.stages          enable row level security;
alter table public.custom_fields   enable row level security;
alter table public.leads           enable row level security;
alter table public.activities      enable row level security;
alter table public.digest_log      enable row level security;

-- profiles: everyone sees their own row; active users see active teammates (for owner names);
-- admins also see removed/pending people.
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_admin())
    or (active and (select public.is_active_user()))
  );
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select public.is_active_user()))
  with check (id = (select auth.uid()));

-- app_settings
create policy settings_select on public.app_settings for select to authenticated
  using ((select public.is_active_user()));
create policy settings_update on public.app_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- projects
create policy projects_select on public.projects for select to authenticated
  using ((select public.is_admin()) or id in (select public.my_project_ids()));
create policy projects_insert on public.projects for insert to authenticated
  with check ((select public.is_admin()));
create policy projects_update on public.projects for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy projects_delete on public.projects for delete to authenticated
  using ((select public.is_admin()));

-- project_members: members see who else is on their projects; only admins change it.
create policy members_select on public.project_members for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids()));
create policy members_insert on public.project_members for insert to authenticated
  with check ((select public.is_admin()));
create policy members_delete on public.project_members for delete to authenticated
  using ((select public.is_admin()));

-- stages and custom_fields: readable inside your projects, changed by admins only.
create policy stages_select on public.stages for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids()));
create policy stages_insert on public.stages for insert to authenticated
  with check ((select public.is_admin()));
create policy stages_update on public.stages for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy stages_delete on public.stages for delete to authenticated
  using ((select public.is_admin()));

create policy fields_select on public.custom_fields for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids()));
create policy fields_insert on public.custom_fields for insert to authenticated
  with check ((select public.is_admin()));
create policy fields_update on public.custom_fields for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy fields_delete on public.custom_fields for delete to authenticated
  using ((select public.is_admin()));

-- leads: everyone on the project can add and edit; only admins delete.
create policy leads_select on public.leads for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids()));
create policy leads_insert on public.leads for insert to authenticated
  with check (project_id in (select public.my_project_ids()));
create policy leads_update on public.leads for update to authenticated
  using (project_id in (select public.my_project_ids()))
  with check (project_id in (select public.my_project_ids()));
create policy leads_delete on public.leads for delete to authenticated
  using ((select public.is_admin()));

-- activities: read inside your projects; users may only add notes, in their own name.
create policy activities_select on public.activities for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids()));
create policy activities_insert_note on public.activities for insert to authenticated
  with check (
    type = 'note'
    and actor_id = (select auth.uid())
    and project_id in (select public.my_project_ids())
  );

-- digest_log: no policies -> only the server (service role) can touch it.
