-- 0001_tables.sql
-- Core tables for the CRM. Security (RLS) is in 0002, automatic behaviour (triggers) in 0003.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role     as enum ('admin', 'member');
create type public.stage_kind    as enum ('open', 'won', 'lost');
create type public.field_type    as enum ('text', 'number', 'date', 'dropdown');
create type public.activity_type as enum ('created', 'stage_change', 'field_edit', 'note', 'lost', 'revived');

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
-- One row per login. Rows are created automatically when an auth user is created (see 0003).
-- `active = false` means "access removed": every RLS policy checks it, so data disappears immediately.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  role        public.user_role not null default 'member',
  active      boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Workspace-wide settings: exactly one row.
create table public.app_settings (
  id          int primary key default 1 check (id = 1),
  currency    text not null default 'BDT' check (currency ~ '^[A-Z]{3}$'),
  timezone    text not null default 'Asia/Dhaka',
  updated_at  timestamptz not null default now()
);
insert into public.app_settings default values;

-- ---------------------------------------------------------------------------
-- Projects and who can see them
-- ---------------------------------------------------------------------------
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 100),
  is_demo     boolean not null default false,   -- seed data; removed by `npm run seed:remove`
  archived    boolean not null default false,
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table public.project_members (
  project_id  uuid not null references public.projects (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id);

-- ---------------------------------------------------------------------------
-- Pipeline stages (per project). `kind` drives win rate, Lost reason and Revive,
-- so renaming a stage never breaks anything.
-- ---------------------------------------------------------------------------
create table public.stages (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 50),
  position    int  not null default 0,
  kind        public.stage_kind not null default 'open',
  created_at  timestamptz not null default now(),
  unique (id, project_id)            -- lets leads reference (stage, project) together
);
create index stages_project_idx on public.stages (project_id, position);

-- ---------------------------------------------------------------------------
-- Custom fields (per project). Values live in leads.custom as { "<key>": value }.
-- ---------------------------------------------------------------------------
create table public.custom_fields (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects (id) on delete cascade,
  key         text not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label       text not null check (length(btrim(label)) between 1 and 60),
  type        public.field_type not null,
  options     text[] not null default '{}',   -- dropdown choices
  position    int  not null default 0,
  created_at  timestamptz not null default now(),
  unique (project_id, key)
);

-- ---------------------------------------------------------------------------
-- Leads. Only company_name and stage_id are required.
-- ---------------------------------------------------------------------------
create table public.leads (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects (id) on delete cascade,
  stage_id          uuid not null,
  company_name      text not null check (length(btrim(company_name)) between 1 and 200),
  contact_name      text,
  email             text,
  phone             text,
  deal_value        numeric(14, 2) check (deal_value >= 0),
  source            text,
  tags              text[] not null default '{}',
  owner_id          uuid references public.profiles (id) on delete set null default auth.uid(),
  notes             text,
  next_step         text,
  next_follow_up    date,                       -- a calendar date in Asia/Dhaka
  lost_reason       text,
  custom            jsonb not null default '{}'::jsonb check (jsonb_typeof(custom) = 'object'),
  board_position    double precision not null default 0,   -- order inside a Kanban column
  created_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  stage_changed_at  timestamptz not null default now(),
  -- the stage must belong to the same project (NO ACTION so deleting a whole project works)
  foreign key (stage_id, project_id) references public.stages (id, project_id)
);
create index leads_board_idx      on public.leads (project_id, stage_id, board_position);
create index leads_created_idx    on public.leads (project_id, created_at desc);
create index leads_followup_idx   on public.leads (owner_id, next_follow_up) where next_follow_up is not null;
create index leads_tags_idx       on public.leads using gin (tags);
create index leads_custom_idx     on public.leads using gin (custom jsonb_path_ops);
create index leads_company_trgm   on public.leads using gin (company_name extensions.gin_trgm_ops);
create index leads_email_idx      on public.leads (project_id, lower(email)) where email is not null;

-- ---------------------------------------------------------------------------
-- Activity timeline. Written by triggers (stage changes, edits) and by users (notes).
-- ---------------------------------------------------------------------------
create table public.activities (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.leads (id) on delete cascade,
  project_id  uuid not null references public.projects (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null default auth.uid(),
  type        public.activity_type not null,
  body        text,                                  -- note text / lost reason
  data        jsonb not null default '{}'::jsonb,    -- { from, to } or { changes: [...] }
  created_at  timestamptz not null default now()
);
create index activities_lead_idx    on public.activities (lead_id, created_at desc);
create index activities_project_idx on public.activities (project_id);

-- ---------------------------------------------------------------------------
-- Daily digest bookkeeping (server only): prevents sending the same digest twice.
-- ---------------------------------------------------------------------------
create table public.digest_log (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  digest_date  date not null,
  item_count   int  not null default 0,
  sent_at      timestamptz not null default now(),
  primary key (user_id, digest_date)
);
