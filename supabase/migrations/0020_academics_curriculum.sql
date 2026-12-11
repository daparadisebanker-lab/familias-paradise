-- 0020 · Aprendizajes (v2 §5): the curriculum reference.
--
-- What each grade studies, per subject, as the school publishes it. Loaded from the typed
-- data files in content/curriculum/*.json (src/lib/academics/curriculum.ts), never typed by
-- hand into the database. Every row carries `source` (file and key it came from). Units per
-- bimester stay empty until the syllabi arrive (docs/PENDING_SOURCES.md): nothing invented.
--
-- Grade is the number families read: 1–6 in Global Primary, 1–5 in Global Secondary and the
-- age (3, 4, 5) in Early Years, the same number that opens sections.grade_label.
--
-- This is the school's public curriculum: everyone signed in reads it; only the system
-- (the loader, under asSystem) writes it.

create table public.curriculum_subjects (
  -- "<stage>:<grade>:<area key>", e.g. global_primary:4:mat. The area key is the website's
  -- (glo stays glo in every stage: Perspectivas globales, GP - Social Sciences, Business).
  id text primary key
    check (id ~ '^(early_years|global_primary|global_secondary):[1-6]:[a-z]{3}$'),
  stage public.stage not null,
  grade smallint not null check (grade between 1 and 6),
  area_key text not null check (area_key ~ '^[a-z]{3}$'),
  name text not null check (char_length(name) between 2 and 80),
  position smallint not null check (position between 1 and 30),
  hours_per_week smallint check (hours_per_week between 1 and 40),
  english_target text check (char_length(english_target) <= 120),
  summary text not null check (char_length(summary) between 3 and 800),
  -- true: taken from the 2026 syllabi; false: completed by the website (v=false there).
  from_syllabus_2026 boolean not null,
  source text not null check (char_length(source) between 3 and 240),
  unique (stage, grade, area_key),
  check (id = stage::text || ':' || grade || ':' || area_key)
);
create index curriculum_subjects_grade_idx on public.curriculum_subjects (stage, grade, position);

-- Units per bimester. Empty until the 2027 syllabi drop in as data.
create table public.curriculum_units (
  id text primary key check (char_length(id) between 3 and 120),
  subject_id text not null references public.curriculum_subjects (id) on delete cascade,
  bimester smallint not null check (bimester between 1 and 4),
  position smallint not null check (position between 1 and 30),
  title text not null check (char_length(title) between 3 and 200),
  source text not null check (char_length(source) between 3 and 240),
  unique (subject_id, bimester, position)
);

-- «Lo que ya puede hacer» (kind puede_hacer) and the «Trabajado en 2026» examples (kind
-- trabajado_2026, with the bimesters the website places them in, possibly none).
create table public.curriculum_statements (
  id text primary key check (char_length(id) between 3 and 120),
  subject_id text not null references public.curriculum_subjects (id) on delete cascade,
  kind text not null check (kind in ('puede_hacer', 'trabajado_2026')),
  position smallint not null check (position between 1 and 60),
  text text not null check (char_length(text) between 3 and 400),
  -- Early Years: where in the year the website places it (inicia, practica, consolida,
  -- al_cerrar). Null elsewhere.
  phase text check (phase in ('inicia', 'practica', 'consolida', 'al_cerrar')),
  -- trabajado_2026: why it matters and when, as the website writes it.
  detail text check (char_length(detail) <= 300),
  when_label text check (char_length(when_label) <= 80),
  bimesters smallint[] not null default '{}'
    check (bimesters <@ array[1, 2, 3, 4]::smallint[]),
  source text not null check (char_length(source) between 3 and 240),
  unique (subject_id, kind, position)
);
create index curriculum_statements_subject_idx on public.curriculum_statements (subject_id, kind, position);

-- The grade number of a section: the integer that opens its grade_label ("4.º de primaria",
-- "4 años"). Null when the label has none.
create function app.section_grade(p_label text) returns smallint
language sql immutable set search_path = ''
as $$ select nullif(substring(p_label from '^\s*([0-9]+)'), '')::smallint $$;

-- ── RLS: everyone signed in reads; only the system writes ─────────────────────────────
alter table public.curriculum_subjects enable row level security;
alter table public.curriculum_subjects force row level security;
alter table public.curriculum_units enable row level security;
alter table public.curriculum_units force row level security;
alter table public.curriculum_statements enable row level security;
alter table public.curriculum_statements force row level security;

revoke all on public.curriculum_subjects, public.curriculum_units, public.curriculum_statements
  from anon, authenticated, public;
grant all on public.curriculum_subjects, public.curriculum_units, public.curriculum_statements
  to service_role;
grant select on public.curriculum_subjects, public.curriculum_units, public.curriculum_statements
  to authenticated;

create policy curriculum_subjects_select on public.curriculum_subjects
  for select to authenticated using (true);
create policy curriculum_units_select on public.curriculum_units
  for select to authenticated using (true);
create policy curriculum_statements_select on public.curriculum_statements
  for select to authenticated using (true);
