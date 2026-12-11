-- 0022 · School dates and notices (v2 §4–§6).
--
-- One table for everything with a date that a family may see: the Momento, bimester
-- reviews, reports, conferences, assessments, holidays, activities and notices. Shaped for
-- the calendar's CalendarEvent ({ id, date | range, kind, title, audience, source }); the
-- mapping is src/lib/academics/events.ts (toCalendarEvent).
--
-- Every row names its source: the document and page it was taken from, or the person who
-- added it. Demo entries carry is_example and are shown as «Fecha de ejemplo». School dates
-- from the annual plan are not loaded here until the document arrives
-- (docs/PENDING_SOURCES.md): nothing invented.

create table public.school_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'momento', 'revision_bimestre', 'informe', 'conferencia',
    'evaluacion', 'feriado', 'actividad', 'aviso'
  )),
  title text not null check (char_length(title) between 3 and 120),
  -- A notice's text, optional for a date.
  body text check (char_length(body) <= 600),
  starts_on date not null,
  -- A range ends on this day; null for a single day.
  ends_on date check (ends_on is null or ends_on > starts_on),
  -- Optional Lima wall-clock time ("6:00 p. m." for a meeting).
  at_time time,
  audience text not null check (audience in ('todos', 'etapa', 'grado', 'seccion')),
  audience_stage public.stage,
  audience_grade smallint check (audience_grade between 1 and 6),
  audience_section_id uuid references public.sections (id),
  -- The staff member who added it; null when loaded from a document by the system.
  created_by uuid references public.staff (id),
  -- Where it comes from: a document ("PLAN_ANUAL_DE_TRABAJO_2027.pdf") or the person.
  source text not null check (char_length(source) between 3 and 200),
  source_page text check (char_length(source_page) <= 40),
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  check (
    (audience = 'todos' and audience_stage is null and audience_grade is null and audience_section_id is null)
    or (audience = 'etapa' and audience_stage is not null and audience_grade is null and audience_section_id is null)
    or (audience = 'grado' and audience_stage is not null and audience_grade is not null and audience_section_id is null)
    or (audience = 'seccion' and audience_section_id is not null and audience_stage is null and audience_grade is null)
  )
);
create index school_events_dates_idx on public.school_events (starts_on);
create index school_events_section_idx on public.school_events (audience_section_id) where audience_section_id is not null;

-- Only the withdrawal changes, once; the record is never deleted.
create function app.school_events_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.withdrawn_at is not null
     or (new.kind, new.title, new.body, new.starts_on, new.ends_on, new.at_time, new.audience,
         new.audience_stage, new.audience_grade, new.audience_section_id, new.created_by,
         new.source, new.source_page, new.is_example, new.created_at)
        is distinct from
        (old.kind, old.title, old.body, old.starts_on, old.ends_on, old.at_time, old.audience,
         old.audience_stage, old.audience_grade, old.audience_section_id, old.created_by,
         old.source, old.source_page, old.is_example, old.created_at) then
    raise exception 'event_immutable: only withdrawn_at may be set, once';
  end if;
  return new;
end
$$;
create trigger school_events_guard before update on public.school_events
  for each row execute function app.school_events_guard();
create trigger school_events_no_delete before delete on public.school_events
  for each row execute function app.forbid_mutation();

-- The sections (with stage and grade) of the signed-in guardian's verified children, or of
-- the signed-in student. Used to decide which school dates reach them.
create function app.my_family_scopes()
returns table (section_id uuid, stage public.stage, grade smallint)
language sql stable security definer set search_path = ''
as $$
  select distinct s.id, s.stage, app.section_grade(s.grade_label)
    from public.students st join public.sections s on s.id = st.section_id
   where (app.is_guardian() and st.id in (select app.my_student_ids()))
      or (app.is_student() and st.id = auth.uid())
$$;

-- ── RLS ──────────────────────────────────────────────────────────────────────────────
alter table public.school_events enable row level security;
alter table public.school_events force row level security;
revoke all on public.school_events from anon, authenticated, public;
grant all on public.school_events to service_role;
grant select, insert, update on public.school_events to authenticated;

create policy school_events_select on public.school_events for select to authenticated using (
  -- Staff read the school's calendar.
  app.is_staff()
  -- Families and students: what is addressed to one of their sections, not withdrawn.
  or (withdrawn_at is null and exists (
        select 1 from app.my_family_scopes() f
         where audience = 'todos'
            or (audience = 'etapa' and audience_stage = f.stage)
            or (audience = 'grado' and audience_stage = f.stage and audience_grade = f.grade)
            or (audience = 'seccion' and audience_section_id = f.section_id)))
);
-- A teacher of the section adds a notice, an activity, an assessment or a conference for
-- that section, in their own name. Coordination, leadership and the office add any kind
-- for any audience, in their own name.
create policy school_events_insert on public.school_events for insert to authenticated with check (
  app.is_staff() and created_by = auth.uid() and withdrawn_at is null and (
    app.has_staff_role('coordinator', 'leadership', 'admin')
    or (audience = 'seccion'
        and audience_section_id in (select app.my_section_ids())
        and kind in ('aviso', 'actividad', 'evaluacion', 'conferencia')
        and not is_example)
  )
);
create policy school_events_withdraw on public.school_events for update to authenticated
  using (created_by = auth.uid() or app.has_staff_role('coordinator', 'leadership', 'admin'))
  with check (created_by = auth.uid() or app.has_staff_role('coordinator', 'leadership', 'admin'));
