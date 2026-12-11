-- 0021 · Aprendizajes and Bienestar (v2 §5): attendance and learning records.
--
-- attendance         one row per student per school day, recorded by a teacher of the section
-- learning_evidence  what a student did in a subject, on a date, recorded by whom (append-only)
-- learning_results   the result of a bimester in a subject, on the configured scale
--
-- The grading scale is configuration (src/lib/academics/scale.ts). The database stores the
-- scale id with each value so that a later, confirmed scale never re-reads old records.
-- Until the Reglamento Interno arrives the scale is labelled «Escala de ejemplo».
--
-- Who sees what (docs/SECURITY_MODEL.md): the family their verified children's rows, the
-- student their own, the staff of the section their section's. Coordination and leadership
-- get counts only (app.attendance_counts); nobody reads another family's child.

-- ── Attendance ───────────────────────────────────────────────────────────────────────
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  day date not null,
  status text not null
    check (status in ('presente', 'tardanza', 'falta_justificada', 'falta')),
  recorded_by uuid not null references public.staff (id),
  -- When it was recorded, by the app's clock (the demo clock in demo mode).
  recorded_at timestamptz not null default now(),
  unique (student_id, day)
);
create index attendance_day_idx on public.attendance (day);

-- A school day is Monday to Friday inside a school week that is not a holiday week; the
-- student is active; the student and the day never change once recorded.
create function app.attendance_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.student_id, new.day) is distinct from (old.student_id, old.day) then
    raise exception 'attendance_identity_immutable';
  end if;
  if extract(isodow from new.day) > 5 then
    raise exception 'attendance_not_school_day: %', new.day;
  end if;
  if exists (select 1 from public.weeks w
              where new.day between w.starts_on and w.ends_on and w.is_holiday) then
    raise exception 'attendance_holiday_week: %', new.day;
  end if;
  if not exists (select 1 from public.weeks w where new.day between w.starts_on and w.ends_on) then
    raise exception 'attendance_not_school_day: %', new.day;
  end if;
  if tg_op = 'INSERT' and not exists (select 1 from public.students s
                                       where s.id = new.student_id and s.active) then
    raise exception 'attendance_student_inactive';
  end if;
  return new;
end
$$;
create trigger attendance_guard before insert or update on public.attendance
  for each row execute function app.attendance_guard();
create trigger attendance_no_delete before delete on public.attendance
  for each row execute function app.forbid_mutation();

-- ── Learning records ─────────────────────────────────────────────────────────────────
create table public.learning_evidence (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  subject_id text not null references public.curriculum_subjects (id),
  -- The «lo que ya puede hacer» statement this evidences, when the teacher names one.
  statement_id text references public.curriculum_statements (id),
  bimester smallint not null check (bimester between 1 and 4),
  observed_on date not null,
  what text not null check (char_length(what) between 3 and 280),
  -- Optional value on the configured scale; both or neither.
  scale_id text check (scale_id ~ '^[a-z0-9_-]{3,40}$'),
  scale_value text check (scale_value ~ '^[A-Za-z0-9+-]{1,8}$'),
  recorded_by uuid not null references public.staff (id),
  recorded_at timestamptz not null default now(),
  check ((scale_id is null) = (scale_value is null))
);
create index learning_evidence_student_idx on public.learning_evidence (student_id, subject_id, observed_on);

create table public.learning_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  subject_id text not null references public.curriculum_subjects (id),
  bimester smallint not null check (bimester between 1 and 4),
  scale_id text not null check (scale_id ~ '^[a-z0-9_-]{3,40}$'),
  scale_value text not null check (scale_value ~ '^[A-Za-z0-9+-]{1,8}$'),
  -- One plain sentence for the family, optional.
  note text check (char_length(note) <= 280),
  recorded_by uuid not null references public.staff (id),
  recorded_at timestamptz not null default now(),
  unique (student_id, subject_id, bimester)
);

-- The subject belongs to the student's stage and grade; a statement belongs to the
-- subject; the student and the subject (and, for results, the bimester) never change.
create function app.learning_record_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ok boolean;
begin
  if tg_op = 'UPDATE' and (
       (new.student_id, new.subject_id) is distinct from (old.student_id, old.subject_id)
       or (tg_table_name = 'learning_results' and new.bimester is distinct from old.bimester)) then
    raise exception 'learning_record_identity_immutable';
  end if;
  select exists (
    select 1 from public.students st
      join public.sections s on s.id = st.section_id
      join public.curriculum_subjects c on c.id = new.subject_id
     where st.id = new.student_id and c.stage = s.stage
       and c.grade = app.section_grade(s.grade_label)
  ) into ok;
  if not ok then
    raise exception 'learning_subject_mismatch: % is not a subject of this student''s grade', new.subject_id;
  end if;
  return new;
end
$$;

create function app.learning_evidence_statement_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.statement_id is not null and not exists (
       select 1 from public.curriculum_statements cs
        where cs.id = new.statement_id and cs.subject_id = new.subject_id
          and cs.kind = 'puede_hacer') then
    raise exception 'learning_statement_mismatch';
  end if;
  return new;
end
$$;

create trigger learning_evidence_guard before insert on public.learning_evidence
  for each row execute function app.learning_record_guard();
create trigger learning_evidence_statement before insert on public.learning_evidence
  for each row execute function app.learning_evidence_statement_guard();
-- Evidence is a record of something seen: corrected by a new entry, never rewritten.
create trigger learning_evidence_append_only before update or delete on public.learning_evidence
  for each row execute function app.forbid_mutation();

create trigger learning_results_guard before insert or update on public.learning_results
  for each row execute function app.learning_record_guard();
create trigger learning_results_no_delete before delete on public.learning_results
  for each row execute function app.forbid_mutation();

-- ── RLS ──────────────────────────────────────────────────────────────────────────────
alter table public.attendance enable row level security;
alter table public.attendance force row level security;
alter table public.learning_evidence enable row level security;
alter table public.learning_evidence force row level security;
alter table public.learning_results enable row level security;
alter table public.learning_results force row level security;

revoke all on public.attendance, public.learning_evidence, public.learning_results
  from anon, authenticated, public;
grant all on public.attendance, public.learning_evidence, public.learning_results to service_role;

grant select, insert, update on public.attendance to authenticated;
create policy attendance_select on public.attendance for select to authenticated using (
  student_id in (select app.my_student_ids())
  or (app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy attendance_insert on public.attendance for insert to authenticated with check (
  app.is_staff() and recorded_by = auth.uid()
  and student_id in (select app.my_section_student_ids())
);
create policy attendance_update on public.attendance for update to authenticated
  using (student_id in (select app.my_section_student_ids()))
  with check (app.is_staff() and recorded_by = auth.uid()
              and student_id in (select app.my_section_student_ids()));

grant select, insert on public.learning_evidence to authenticated;
create policy learning_evidence_select on public.learning_evidence for select to authenticated using (
  student_id in (select app.my_student_ids())
  or (app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy learning_evidence_insert on public.learning_evidence for insert to authenticated with check (
  app.is_staff() and recorded_by = auth.uid()
  and student_id in (select app.my_section_student_ids())
);

grant select, insert, update on public.learning_results to authenticated;
create policy learning_results_select on public.learning_results for select to authenticated using (
  student_id in (select app.my_student_ids())
  or (app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy learning_results_insert on public.learning_results for insert to authenticated with check (
  app.is_staff() and recorded_by = auth.uid()
  and student_id in (select app.my_section_student_ids())
);
create policy learning_results_update on public.learning_results for update to authenticated
  using (student_id in (select app.my_section_student_ids()))
  with check (app.is_staff() and recorded_by = auth.uid()
              and student_id in (select app.my_section_student_ids()));

-- ── Counts for coordination and leadership (no names, no rows) ────────────────────────
-- Per section and status, the number of student-days recorded between two dates.
create function app.attendance_counts(p_from date, p_to date)
returns table (section_id uuid, section_name text, stage public.stage, status text, n integer)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not app.has_staff_role('coordinator', 'leadership') then
    raise exception 'forbidden: attendance counts are for coordination and leadership';
  end if;
  return query
  select s.id, s.name, s.stage, a.status, count(*)::integer
    from public.attendance a
    join public.students st on st.id = a.student_id
    join public.sections s on s.id = st.section_id
   where a.day between p_from and p_to
   group by s.id, s.name, s.stage, a.status
   order by s.name, a.status;
end
$$;
revoke all on function app.attendance_counts(date, date) from public;
grant execute on function app.attendance_counts(date, date) to authenticated, service_role;
