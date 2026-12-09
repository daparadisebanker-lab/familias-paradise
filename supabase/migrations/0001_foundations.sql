-- 0001 · Foundations: private schema, enums, claim helpers, generic triggers.
--
-- Conventions (see docs/ARCHITECTURE.md):
--   * Tables live in `public`; helper functions, the state-transition table and
--     security-definer functions live in the private schema `app`.
--   * Every table has row-level security ENABLED and FORCED, deny by default.
--   * Policies read identity the Supabase way: auth.uid() and auth.jwt() claims.
--     Claims set by the app (src/lib/db/actor.ts):
--       sub            uuid of the guardian / staff member / student
--       role           always 'authenticated' (the Postgres role)
--       app_kind       'guardian' | 'staff' | 'student'
--       app_staff_role 'teacher' | 'tutor' | 'coordinator' | 'psychology' | 'leadership' | 'admin'
--       sid            session id

-- Security-definer helpers below must be owned by a role that bypasses RLS (FORCE RLS
-- applies to table owners too). On Supabase the migration role `postgres` has BYPASSRLS;
-- on PGlite it is a superuser. Fail loudly if that assumption ever breaks.
do $$
begin
  if not exists (
    select 1 from pg_roles where rolname = current_user and (rolsuper or rolbypassrls)
  ) then
    raise exception 'Migrations must run as a role with BYPASSRLS (current: %)', current_user;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated')
     or not exists (select 1 from pg_roles where rolname = 'service_role')
     or not exists (select 1 from pg_roles where rolname = 'anon') then
    raise exception 'Supabase roles missing. On PGlite apply supabase/local/pglite-shim.sql first.';
  end if;
end
$$;

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

-- New tables must not silently become readable by the API roles (Supabase grants them by
-- default). Each table grants exactly what it needs in the RLS migration.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;

-- ── Enums ──────────────────────────────────────────────────────────────────────────────
create type public.stage as enum ('early_years', 'global_primary', 'global_secondary');
create type public.stage_variant as enum ('early_years', 'global_primary', 'global_secondary', 'dificil');
create type public.staff_role as enum ('teacher', 'tutor', 'coordinator', 'psychology', 'leadership', 'admin');
create type public.subject_kind as enum ('guardian', 'staff', 'student');
create type public.consent_kind as enum ('datos', 'imagen', 'voz', 'whatsapp');
create type public.window_status as enum (
  'sin_momento', 'capturado', 'transcrito', 'borrador', 'marcado', 'listo',
  'aprobado', 'programado', 'entregado', 'abierto', 'respondido',
  'dificil', 'descartado', 'fallido'
);
create type public.drafted_by as enum ('pipeline', 'staff', 'student');
create type public.behind_kind as enum ('aprendizaje', 'mapa', 'valor', 'ascend', 'aula', 'propuesta');
create type public.pdp_question as enum ('ser', 'oficio', 'caracter', 'contribucion');
create type public.window_check as enum (
  'hecho_concreto', 'aprendizaje_vinculado', 'pregunta_abierta', 'otro_estudiante', 'tema_sensible'
);
create type public.channel as enum ('whatsapp', 'email');
create type public.delivery_status as enum ('pendiente', 'enviado', 'entregado', 'fallido');
create type public.week_marker_kind as enum ('ausente', 'sin_clases_seccion');
create type public.submission_status as enum ('borrador', 'enviado', 'usado', 'retirado');
create type public.job_status as enum ('running', 'succeeded', 'failed');

-- ── Claim helpers (security invoker; read only the request settings) ──────────────────
create function app.actor_kind() returns public.subject_kind
language sql stable set search_path = ''
as $$ select nullif(auth.jwt() ->> 'app_kind', '')::public.subject_kind $$;

create function app.staff_role() returns public.staff_role
language sql stable set search_path = ''
as $$
  select case when auth.jwt() ->> 'app_kind' = 'staff'
              then nullif(auth.jwt() ->> 'app_staff_role', '')::public.staff_role end
$$;

create function app.is_guardian() returns boolean
language sql stable set search_path = ''
as $$ select coalesce(app.actor_kind() = 'guardian', false) $$;

create function app.is_student() returns boolean
language sql stable set search_path = ''
as $$ select coalesce(app.actor_kind() = 'student', false) $$;

create function app.is_staff() returns boolean
language sql stable set search_path = ''
as $$ select coalesce(app.actor_kind() = 'staff', false) $$;

create function app.has_staff_role(variadic roles public.staff_role[]) returns boolean
language sql stable set search_path = ''
as $$ select coalesce(app.staff_role() = any (roles), false) $$;

create function app.session_id() returns uuid
language sql stable set search_path = ''
as $$ select nullif(auth.jwt() ->> 'sid', '')::uuid $$;

grant execute on all functions in schema app to authenticated, service_role;

-- ── Generic triggers ─────────────────────────────────────────────────────────────────
create function app.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- Append-only tables: no UPDATE, DELETE or TRUNCATE for anyone, service_role included.
create function app.forbid_mutation() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = format('append_only: %s is append-only (%s refused)', tg_table_name, tg_op);
end
$$;
