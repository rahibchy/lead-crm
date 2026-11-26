-- 0006_activity_actor_name.sql
-- Store the actor's name on each timeline entry, so history stays readable even after
-- someone is removed (members can't see removed people's profiles).
alter table public.activities add column actor_name text;

update public.activities a
   set actor_name = p.full_name
  from public.profiles p
 where p.id = a.actor_id and a.actor_name is null;

create or replace function public.activities_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.actor_id := auth.uid();
    if new.type = 'note' then
      new.data := '{}'::jsonb;   -- users can only write plain notes
    end if;
  end if;
  new.created_at := now();
  new.actor_name := case
    when new.actor_id is null then 'System'
    else coalesce((select nullif(full_name, '') from public.profiles where id = new.actor_id),
                  (select email from public.profiles where id = new.actor_id), 'Unknown')
  end;
  -- project always comes from the lead, never from the client
  select project_id into new.project_id from public.leads where id = new.lead_id;
  if new.type = 'note' and nullif(btrim(new.body), '') is null then
    raise exception using errcode = '23514', message = 'CRM: a note cannot be empty';
  end if;
  new.body := nullif(btrim(new.body), '');
  return new;
end $$;
