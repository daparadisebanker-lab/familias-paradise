-- Roles for a hosted (Supabase) project that holds the fictional demo. Run once, as
-- `postgres`, before the first `pnpm db:hosted`; CI runs it on a plain Postgres after
-- pglite-shim.sql to mirror the hosted setup. Not a migration.
--
--   psql -v migrator_password=… -v app_password=… -f supabase/local/hosted-roles.sql
--
-- familias_migrator  owns the schema (0001 requires BYPASSRLS); used only by the build.
-- familias_app       the app's connection; withActor/asSystem switch to anon, authenticated
--                    or service_role per transaction, so it inherits nothing by itself.

create role familias_migrator login bypassrls inherit password :'migrator_password';
grant familias_migrator to current_user;
grant authenticated to familias_migrator; -- usage on schema auth, auth.uid() and auth.jwt()
grant create on database :"DBNAME" to familias_migrator;
grant create, usage on schema public to familias_migrator;

create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key, statements text[], name text
);
grant usage, create on schema supabase_migrations to familias_migrator;
grant select, insert on supabase_migrations.schema_migrations to familias_migrator;

create role familias_app login noinherit password :'app_password';
grant anon, authenticated, service_role to familias_app;
