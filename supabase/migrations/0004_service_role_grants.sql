-- 0004_service_role_grants.sql
-- Newer Supabase projects don't auto-grant table access to API roles. The server
-- (secret key = service_role: team management, digest job, seed scripts) needs full access.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
