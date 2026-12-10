#!/usr/bin/env bash
# Rebuild the local Postgres mirror of the hosted demo: the Supabase roles (pglite-shim.sql),
# the demo's own roles (hosted-roles.sql), then the schema and the fictional seed exactly as
# the Vercel build loads them (pnpm db:hosted). Used by CI and as E2E_RESET_COMMAND.
#
#   MIRROR_ADMIN_URL   superuser connection, e.g. postgresql://postgres:postgres@127.0.0.1:5432/postgres
# Prints nothing on success. Never point it at a database you want to keep.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${MIRROR_ADMIN_URL:?set MIRROR_ADMIN_URL}"
hostport="${MIRROR_ADMIN_URL#*@}"; hostport="${hostport%%/*}"
db="${MIRROR_ADMIN_URL##*/}"

psql "$MIRROR_ADMIN_URL" -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
set client_min_messages = warning;
select pg_terminate_backend(pid) from pg_stat_activity
 where usename in ('familias_app', 'familias_migrator') and pid <> pg_backend_pid();
drop schema if exists app cascade;
drop schema if exists supabase_migrations cascade;
drop schema public cascade;
create schema public;
do $$
declare r text;
begin
  foreach r in array array['familias_app', 'familias_migrator'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('drop owned by %I', r);
      execute format('revoke all on database %I from %I cascade', current_database(), r);
      execute format('drop role %I', r);
    end if;
  end loop;
end
$$;
SQL
psql "$MIRROR_ADMIN_URL" -q -v ON_ERROR_STOP=1 -f supabase/local/pglite-shim.sql >/dev/null 2>&1
psql "$MIRROR_ADMIN_URL" -q -v ON_ERROR_STOP=1 -v migrator_password=mirror -v app_password=mirror \
  -f supabase/local/hosted-roles.sql >/dev/null

MIGRATION_DATABASE_URL="postgresql://familias_migrator:mirror@${hostport}/${db}" \
DATABASE_URL="postgresql://familias_app:mirror@${hostport}/${db}" \
FAMILIAS_DEMO=1 FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1 MEDIA_STORE=database \
  pnpm -s db:hosted >/dev/null 2>&1
