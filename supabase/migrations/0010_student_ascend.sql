-- 0010 · Paradise Ascend: where each Global Secondary student stands on the path.
--
-- Paradise Ascend is part of Global Secondary (included in the fee). It accompanies each
-- student, with their family, in deciding what comes after school: what to study, where
-- (in Tacna, in another city of Peru or abroad) and how to apply. It never pushes a student
-- to study abroad or to stay: it helps them decide. The path and its wording come from the
-- school's website (content/recorrido-global-secondary.json · ascendRoute, and the Ascend
-- page: «La ruta, grado por grado», «Tres preguntas, tres resultados»).
--
-- Two tables:
--   ascend_steps    the path, as reference data (written here, read by everyone signed in).
--   ascend_records  what was done, per student: a conversation with the tutor, an
--                   exploration, a piece of evidence (recorded by the tutor), a decision or an
--                   open question (noted by the student), and when. Append-only.
-- There are no scores, levels or percentages anywhere: a record says what happened, never
-- how well. Leadership and coordination read counts only (app.ascend_counts).

create type public.ascend_stage as enum ('se_conoce', 'explora', 'compara', 'decide');
-- The three places the website names, in its order. None ranks above another.
create type public.ascend_route as enum ('tacna', 'peru', 'extranjero');
create type public.ascend_kind as enum ('conversacion', 'exploracion', 'evidencia', 'decision', 'pregunta');

-- ── The path (reference data) ─────────────────────────────────────────────────────────
create table public.ascend_steps (
  key text primary key check (key ~ '^[a-z_]{2,32}$'),
  position smallint not null unique check (position between 1 and 99),
  stage public.ascend_stage not null,
  -- The Global Secondary year the step belongs to (1.º–5.º).
  grade smallint not null check (grade between 1 and 5),
  title text not null check (char_length(title) between 1 and 80),
  -- One or two words for the figure's column («Perfil», «Postula»).
  short_label text not null check (char_length(short_label) between 1 and 12),
  description text not null check (char_length(description) between 1 and 260),
  -- What the family does at this step, when the website says so.
  family_line text check (char_length(family_line) between 1 and 160),
  -- Whether a record on this step may name a route (from «Compara» on).
  routes boolean not null default false
);

insert into public.ascend_steps (key, position, stage, grade, title, short_label, description, family_line, routes) values
  ('organiza', 1, 'se_conoce', 1, 'Organiza su estudio', 'Organiza',
   'En Tutoría se adapta a secundaria y organiza su estudio.',
   'Informe de cada bimestre y conversación con el tutor.', false),
  ('se_conoce', 2, 'se_conoce', 2, 'Se conoce', 'Se conoce',
   'En Tutoría aprende a conocerse. Es la base para decidir después.',
   'Informe de cada bimestre y conversación con el tutor.', false),
  ('intereses', 3, 'explora', 3, 'Explora intereses y vocación', 'Intereses',
   'Empieza Ascend: en Tutoría explora sus intereses y su vocación.',
   'Conoce los intereses que está explorando.', false),
  ('profesion', 4, 'explora', 3, 'Investiga una profesión', 'Profesión',
   'En Comunicación investiga una profesión y su campo laboral en el Perú, y escribe un reportaje.',
   null, false),
  ('cv', 5, 'explora', 3, 'Prepara su CV y una entrevista', 'CV',
   'En Business prepara su CV y practica una entrevista.',
   null, false),
  ('perfil', 6, 'compara', 4, 'Define su perfil vocacional', 'Perfil',
   'Cruza lo que le apasiona, sus talentos, las habilidades que ha construido y sus valores. Quedan dos o tres carreras por investigar.',
   null, false),
  ('compara', 7, 'compara', 4, 'Compara carreras, ciudades y costos', 'Compara',
   'Compara universidades de Tacna, del Perú y del extranjero con los mismos criterios: costo total, requisitos de ingreso, idioma y reconocimiento del título. Usa el Global Calculator y las guías de ciudades.',
   null, true),
  ('familia', 8, 'compara', 4, 'Revisa opciones y presupuesto en familia', 'Familia',
   'Una reunión con su familia para revisar opciones y presupuesto.',
   'Reunión para revisar opciones y presupuesto.', true),
  ('ensayo', 9, 'decide', 5, 'Escribe el ensayo de su proyecto de vida', 'Ensayo',
   'En Comunicación escribe el ensayo de su proyecto de vida; en Inglés trabaja textos académicos y presentaciones.',
   null, false),
  ('plan', 10, 'decide', 5, 'Elige un plan principal y alternativas', 'Plan',
   'Un comparativo con un plan principal y alternativas.',
   null, true),
  ('postula', 11, 'decide', 5, 'Postula', 'Postula',
   'Arma su calendario, escribe su ensayo personal, prepara entrevistas y reúne sus documentos. Postula con un plan principal y alternativas.',
   'Recibe el informe final y acompaña la postulación.', true);

alter table public.ascend_steps enable row level security;
alter table public.ascend_steps force row level security;
revoke all on public.ascend_steps from anon, authenticated, public;
grant all on public.ascend_steps to service_role;
grant select on public.ascend_steps to authenticated;
-- The programme's path is no one's personal data: everyone signed in may read it. Nobody
-- signed in writes it; it changes only through a migration.
create policy ascend_steps_select on public.ascend_steps for select to authenticated using (true);

-- Students of the sections the signed-in staff member tutors (tutor only, not assigned
-- teachers). The same rule as app.my_tutored_student_ids (0700), declared here because this
-- file runs before 0700 in name order.
create function app.ascend_tutored_student_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select st.id from public.students st
    join public.sections s on s.id = st.section_id
   where app.is_staff() and s.tutor_staff_id = auth.uid()
$$;

-- ── What was done, per student ────────────────────────────────────────────────────────
create table public.ascend_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  step_key text not null references public.ascend_steps (key),
  kind public.ascend_kind not null,
  -- The route this record is about, when it is about one (never required).
  route public.ascend_route,
  -- What happened, in a short sentence («Visitó la feria de universidades de Tacna»).
  note text not null check (char_length(btrim(note)) between 1 and 200),
  occurred_on date not null,
  -- Who wrote it down: the tutor (staff_id) or the student (by_student).
  staff_id uuid references public.staff (id),
  by_student boolean not null default false,
  created_at timestamptz not null default now(),
  check (by_student = (staff_id is null)),
  -- A decision and an open question are the student's own; the tutor records the rest.
  check (not by_student or kind in ('decision', 'pregunta')),
  check (by_student or kind in ('conversacion', 'exploracion', 'evidencia'))
);
create index ascend_records_student_idx on public.ascend_records (student_id, occurred_on);

-- Only Global Secondary students are on the path, and a route only where the step has them.
-- Security definer: the guard reads the student's section whoever writes.
create function app.ascend_records_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_stage public.stage;
  v_routes boolean;
begin
  select s.stage into v_stage
    from public.students st join public.sections s on s.id = st.section_id
   where st.id = new.student_id;
  if v_stage is distinct from 'global_secondary' then
    raise exception 'ascend_global_secondary_only: Paradise Ascend is part of Global Secondary';
  end if;
  select st.routes into v_routes from public.ascend_steps st where st.key = new.step_key;
  if new.route is not null and not coalesce(v_routes, false) then
    raise exception 'ascend_route_not_on_step: this step does not compare routes';
  end if;
  return new;
end
$$;
create trigger ascend_records_guard before insert on public.ascend_records
  for each row execute function app.ascend_records_guard();
-- A record is history: never rewritten, never deleted.
create trigger ascend_records_append_only before update or delete on public.ascend_records
  for each row execute function app.forbid_mutation();

alter table public.ascend_records enable row level security;
alter table public.ascend_records force row level security;
revoke all on public.ascend_records from anon, authenticated, public;
grant all on public.ascend_records to service_role;
grant select, insert on public.ascend_records to authenticated;
-- The student and their verified guardians see their own; the tutor sees their section.
-- Assigned teachers, psychology, coordination, leadership and the office see no rows.
create policy ascend_records_select on public.ascend_records for select to authenticated using (
  (app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_student_ids())
  or student_id in (select app.ascend_tutored_student_ids())
);
-- The student notes their own decisions and questions; the tutor records the rest, in their
-- own name, for students of the sections they tutor.
create policy ascend_records_insert on public.ascend_records for insert to authenticated with check (
  (app.is_student() and student_id = auth.uid() and by_student and staff_id is null)
  or (app.is_staff() and not by_student and staff_id = auth.uid()
      and student_id in (select app.ascend_tutored_student_ids()))
);

-- ── Counts for coordination and leadership ────────────────────────────────────────────
-- Whole numbers of students, never names, notes or percentages. Coordinators see the
-- stages assigned to them (Global Secondary only matters here), leadership the school
-- (app.insights_stages, 0800: PL/pgSQL resolves it when called, not when this file runs).
--   total            active Global Secondary students
--   paso / <step>    students with at least one record on the step
--   ruta / <route>   students with at least one record about the route
--   decision / <route>  students who noted a decision about the route (plan or alternative)
--   sin_decision     students with no decision about a route yet
create function app.ascend_counts()
returns table (dimension text, key text, students integer)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not app.has_staff_role('coordinator', 'leadership') then
    raise exception 'forbidden: Ascend counts are for coordination and leadership';
  end if;
  return query
  with st as (
    select x.id from public.students x join public.sections s on s.id = x.section_id
     where x.active and s.stage = 'global_secondary'
       and s.stage in (select app.insights_stages())
  ),
  rec as (
    select r.student_id, r.step_key, r.kind, r.route
      from public.ascend_records r where r.student_id in (select st.id from st)
  )
  select 'total'::text, ''::text, (select count(*)::int from st)
  union all
  select 'paso', a.key, (select count(distinct rec.student_id)::int from rec where rec.step_key = a.key)
    from public.ascend_steps a
  union all
  select 'ruta', r.route::text,
         (select count(distinct rec.student_id)::int from rec where rec.route = r.route)
    from unnest(enum_range(null::public.ascend_route)) as r(route)
  union all
  select 'decision', r.route::text,
         (select count(distinct rec.student_id)::int from rec
           where rec.route = r.route and rec.kind = 'decision')
    from unnest(enum_range(null::public.ascend_route)) as r(route)
  union all
  select 'sin_decision', '',
         (select count(*)::int from st
           where not exists (select 1 from rec where rec.student_id = st.id
                               and rec.kind = 'decision' and rec.route is not null));
end
$$;

revoke all on function app.ascend_records_guard() from public;
revoke all on function app.ascend_counts() from public;
revoke all on function app.ascend_tutored_student_ids() from public;
grant execute on function app.ascend_tutored_student_ids() to authenticated, service_role;
grant execute on function app.ascend_counts() to authenticated, service_role;
-- This file sorts before 0100–0800. On a fresh database it runs before them, and the
-- blanket "grant execute on all functions in schema app" at the end of 0100 reaches the
-- guard too; on the hosted demo it runs after them (db:hosted applies what is not recorded
-- yet, in name order) and nothing would. Granted here so both orders end in the same
-- schema. Harmless: a trigger function cannot be called directly, only fired.
grant execute on function app.ascend_records_guard() to authenticated, service_role;
