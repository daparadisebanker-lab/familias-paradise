-- 0003 · What the drafting pipeline links a moment to: syllabus units, Mapa Personal goals,
-- the month's Ruta de familias practice (spec §5.3, E3-03, E3-04, E3-10).

create table public.syllabus_units (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id) on delete cascade,
  -- Area as families read it: "Ciencia y Tecnología", "Matemática", "Comunicación".
  area text not null check (char_length(area) between 2 and 60),
  bimester smallint not null check (bimester between 1 and 4),
  unit smallint not null check (unit between 1 and 20),
  title text not null check (char_length(title) between 3 and 160),
  -- Learning outcomes as short sentences: [{"code": "CT-4-2", "text": "..."}].
  outcomes jsonb not null default '[]'::jsonb check (jsonb_typeof(outcomes) = 'array'),
  starts_on date,
  ends_on date,
  unique (section_id, area, bimester, unit)
);
create index syllabus_units_section_idx on public.syllabus_units (section_id, bimester);

-- The student's own goals. Families see only what the student chose to share (brief rule 4).
create table public.mapa_goals (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  question public.pdp_question not null,
  text text not null check (char_length(text) between 3 and 160),
  -- "en inicio" | "en desarrollo" | "consolidado"
  progress text not null default 'en_inicio'
    check (progress in ('en_inicio', 'en_desarrollo', 'consolidado')),
  bimester smallint check (bimester between 1 and 4),
  shared_with_family boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mapa_goals_student_idx on public.mapa_goals (student_id);
create trigger mapa_goals_touch before update on public.mapa_goals
  for each row execute function app.touch_updated_at();

-- One home practice per month (Ruta de familias). Linked from the dinner question.
create table public.ruta_practices (
  id uuid primary key default gen_random_uuid(),
  school_year smallint not null check (school_year between 2026 and 2100),
  month smallint not null check (month between 1 and 12),
  title text not null check (char_length(title) between 3 and 80),
  practice text not null check (char_length(practice) between 3 and 240),
  unique (school_year, month)
);
