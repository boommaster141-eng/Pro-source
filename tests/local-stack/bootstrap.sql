-- LOCAL TEST ONLY. Recreates what a hosted Supabase project already provides. Never run on Supabase.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator login noinherit password 'local';
grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login createrole password 'local';
create role postgres_placeholder nologin;
create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- same permissive defaults as Supabase, so the migrations' revokes are genuinely exercised
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
