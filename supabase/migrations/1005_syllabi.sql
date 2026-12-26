-- 1005 · Syllabi (SIEWEB_REGISTER SW-08).
--
-- One syllabus per course, grade and year, shared by the grade's sections. Each bimester is
-- written, reviewed and published on its own, and a published one never changes: a correction
-- is a new version. The course's teacher writes; the stage's coordinator (leadership where a
-- stage has none) reviews and publishes. Families read only the short version of what is
-- published for their child's courses, through app.family_syllabus().

create table public.syllabi (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null references public.curriculum_subjects (id),
  school_year smallint not null check (school_year between 2020 and 2100),
  -- The course's sentence on its cover, in the teacher's words. Staff only.
  voice text check (char_length(voice) between 3 and 160),
  is_example boolean not null default false,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  unique (subject_id, school_year)
);

-- A bimester's units: [{title, from_week, to_week, can_do[], topics[], assessed[],
-- materials[]}].
-- `p_complete`: enough for someone else to review it.
create function app.syllabus_units_ok(p_units jsonb, p_complete boolean) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  u jsonb;
  k text;
  v jsonb;
begin
  if jsonb_typeof(p_units) is distinct from 'array' or jsonb_array_length(p_units) > 12 then
    return false;
  end if;
  if p_complete and jsonb_array_length(p_units) = 0 then
    return false;
  end if;
  for u in select * from jsonb_array_elements(p_units) loop
    if jsonb_typeof(u) <> 'object'
       or jsonb_typeof(u -> 'title') is distinct from 'string'
       or char_length(u ->> 'title') > 160 then
      return false;
    end if;
    foreach k in array array['from_week', 'to_week'] loop
      v := coalesce(u -> k, 'null'::jsonb);
      if v <> 'null'::jsonb and (jsonb_typeof(v) <> 'number' or v::text !~ '^([1-9]|1[0-2])$') then
        return false;
      end if;
    end loop;
    if (u ->> 'from_week')::int > (u ->> 'to_week')::int then
      return false;
    end if;
    foreach k in array array['can_do', 'topics', 'assessed', 'materials'] loop
      v := u -> k;
      if jsonb_typeof(v) is distinct from 'array' or jsonb_array_length(v) > 20 then
        return false;
      end if;
      if exists (select 1 from jsonb_array_elements(v) e
                  where jsonb_typeof(e) <> 'string'
                     or char_length(btrim(e #>> '{}')) not between 1 and 300) then
        return false;
      end if;
    end loop;
    if p_complete and (char_length(btrim(u ->> 'title')) < 3
       or jsonb_array_length(u -> 'can_do') = 0 or jsonb_array_length(u -> 'assessed') = 0) then
      return false;
    end if;
  end loop;
  return true;
end
$$;

create table public.syllabus_bimesters (
  id uuid primary key default gen_random_uuid(),
  syllabus_id uuid not null references public.syllabi (id),
  bimester smallint not null check (bimester between 1 and 4),
  version smallint not null default 1,
  status text not null default 'borrador' check (status in ('borrador', 'en_revision', 'publicado')),
  units jsonb not null default '[]'::jsonb check (app.syllabus_units_ok(units, false)),
  -- Pasted lines the rules could not place: kept until the teacher places or removes them.
  leftover text not null default '' check (char_length(leftover) <= 8000),
  is_example boolean not null default false,
  written_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_by uuid references public.staff (id),
  submitted_at timestamptz,
  return_note text check (char_length(return_note) between 3 and 600),
  returned_by uuid references public.staff (id),
  published_by uuid references public.staff (id),
  published_at timestamptz,
  unique (syllabus_id, bimester, version),
  check (status = 'borrador' or (submitted_by is not null and submitted_at is not null
         and leftover = '' and app.syllabus_units_ok(units, true))),
  check ((status = 'publicado') = (published_by is not null and published_at is not null))
);
-- One version in the making at a time.
create unique index syllabus_bimesters_open_idx on public.syllabus_bimesters (syllabus_id, bimester)
  where status <> 'publicado';

-- ── Who ───────────────────────────────────────────────────────────────────────────────
-- The courses this person writes: those the timetable in force gives them, and, for a tutor,
-- the section's courses that its timetable gives to nobody else.
create function app.my_syllabus_courses() returns table (subject_id text, school_year smallint)
language sql stable security definer set search_path = ''
as $$
  with latest as (
    select distinct on (t.section_id) t.id, t.section_id
      from public.timetables t where t.status = 'publicado'
     order by t.section_id, t.starts_on desc, t.published_at desc
  ), taught as (
    select l.section_id, b.subject_id, b.teacher_staff_id
      from latest l join public.timetable_blocks b on b.timetable_id = l.id
     where b.subject_id is not null and b.teacher_staff_id is not null
  )
  select t.subject_id, s.school_year
    from taught t join public.sections s on s.id = t.section_id
   where app.is_staff() and t.teacher_staff_id = auth.uid()
  union
  select c.id, s.school_year
    from public.sections s
    join public.curriculum_subjects c
      on c.stage = s.stage and c.grade = app.section_grade(s.grade_label)
   where app.is_staff() and s.tutor_staff_id = auth.uid()
     and not exists (select 1 from taught t
                      where t.section_id = s.id and t.subject_id = c.id
                        and t.teacher_staff_id <> auth.uid())
$$;

-- The stages whose syllabi this person reviews: a coordinator's own; leadership's, those
-- without an active coordinator, so no syllabus waits for nobody.
create function app.my_syllabus_review_stages() returns setof public.stage
language sql stable security definer set search_path = ''
as $$
  select cs.stage from public.coordinator_stages cs
   where app.has_staff_role('coordinator') and cs.staff_id = auth.uid() and cs.ended_at is null
  union
  select s.stage from unnest(enum_range(null::public.stage)) as s (stage)
   where app.has_staff_role('leadership')
     and not exists (select 1 from public.coordinator_stages cs
                       join public.staff sf on sf.id = cs.staff_id and sf.active
                                           and sf.role = 'coordinator'
                      where cs.stage = s.stage and cs.ended_at is null)
$$;

create function app.writes_syllabus(p_syllabus uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.syllabi y
                   join app.my_syllabus_courses() m
                     on m.subject_id = y.subject_id and m.school_year = y.school_year
                  where y.id = p_syllabus)
$$;
create function app.reviews_syllabus(p_syllabus uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.syllabi y
                   join public.curriculum_subjects c on c.id = y.subject_id
                  where y.id = p_syllabus and c.stage in (select app.my_syllabus_review_stages()))
$$;

alter table public.syllabi enable row level security;
alter table public.syllabi force row level security;
alter table public.syllabus_bimesters enable row level security;
alter table public.syllabus_bimesters force row level security;
revoke all on public.syllabi, public.syllabus_bimesters from anon, authenticated, public;
grant all on public.syllabi, public.syllabus_bimesters to service_role;
grant select, insert on public.syllabi, public.syllabus_bimesters to authenticated;
grant update (voice) on public.syllabi to authenticated;
grant update (status, units, leftover, written_by, submitted_by, submitted_at, return_note,
              returned_by, published_by, published_at, updated_at) on public.syllabus_bimesters to authenticated;

create policy syllabi_select on public.syllabi for select to authenticated using (app.is_staff());
create policy syllabi_insert on public.syllabi for insert to authenticated with check (
  created_by = auth.uid() and not is_example
  and exists (select 1 from app.my_syllabus_courses() m
               where m.subject_id = syllabi.subject_id and m.school_year = syllabi.school_year));
create policy syllabi_update on public.syllabi for update to authenticated
  using (app.writes_syllabus(id)) with check (app.writes_syllabus(id));

-- Every colleague reads what is published. The work before that: its writers, its reviewer
-- and leadership.
create policy syllabus_bimesters_select on public.syllabus_bimesters for select to authenticated
  using (app.is_staff() and (status = 'publicado' or app.has_staff_role('leadership')
         or app.writes_syllabus(syllabus_id) or app.reviews_syllabus(syllabus_id)));
create policy syllabus_bimesters_insert on public.syllabus_bimesters for insert to authenticated
  with check (written_by = auth.uid() and status = 'borrador' and not is_example
              and app.writes_syllabus(syllabus_id));
create policy syllabus_bimesters_update on public.syllabus_bimesters for update to authenticated
  using (app.writes_syllabus(syllabus_id) or app.reviews_syllabus(syllabus_id))
  with check (app.writes_syllabus(syllabus_id) or app.reviews_syllabus(syllabus_id));

-- ── Invariants ────────────────────────────────────────────────────────────────────────
create function app.syllabus_bimesters_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_content boolean;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'borrador' then
      raise exception 'syllabus_starts_as_draft';
    end if;
    -- Two people starting the same bimester: one version number each, one open draft.
    perform 1 from public.syllabi y where y.id = new.syllabus_id for update;
    new.version := (select coalesce(max(b.version), 0) + 1 from public.syllabus_bimesters b
                     where b.syllabus_id = new.syllabus_id and b.bimester = new.bimester);
    return new;
  end if;
  if old.status = 'publicado' then
    raise exception 'syllabus_published: a published bimester does not change';
  end if;
  if (new.id, new.syllabus_id, new.bimester, new.version, new.is_example, new.created_at)
     is distinct from
     (old.id, old.syllabus_id, old.bimester, old.version, old.is_example, old.created_at) then
    raise exception 'syllabus_identity_immutable';
  end if;
  v_content := (new.units, new.leftover) is distinct from (old.units, old.leftover);

  if old.status = 'borrador' and new.status in ('borrador', 'en_revision') then
    if v_me is not null and not app.writes_syllabus(new.syllabus_id) then
      raise exception 'syllabus_not_the_writer';
    end if;
    if v_me is not null and v_content and new.written_by is distinct from v_me then
      raise exception 'syllabus_writer_must_be_self';
    end if;
    if new.status = 'en_revision' then
      if v_me is not null and new.submitted_by is distinct from v_me then
        raise exception 'syllabus_writer_must_be_self';
      end if;
      if new.leftover <> '' then
        raise exception 'syllabus_has_leftover';
      end if;
      if not app.syllabus_units_ok(new.units, true) then
        raise exception 'syllabus_incomplete';
      end if;
      new.return_note := null;
      new.returned_by := null;
    elsif (new.return_note, new.returned_by) is distinct from (old.return_note, old.returned_by) then
      raise exception 'syllabus_invalid_transition';
    end if;
  elsif old.status = 'en_revision' and new.status in ('borrador', 'publicado') then
    -- What is reviewed is what was sent: nothing changes on the way out.
    if v_content or (new.written_by, new.submitted_by, new.submitted_at)
       is distinct from (old.written_by, old.submitted_by, old.submitted_at) then
      raise exception 'syllabus_in_review';
    end if;
    if new.status = 'borrador' and new.return_note is null then
      -- The writer takes it back before anyone decides.
      if v_me is not null and not app.writes_syllabus(new.syllabus_id) then
        raise exception 'syllabus_return_needs_note';
      end if;
    else
      if v_me is not null and not app.reviews_syllabus(new.syllabus_id) then
        raise exception 'syllabus_needs_reviewer';
      end if;
      if v_me is not null
         and (case when new.status = 'publicado' then new.published_by else new.returned_by end)
             is distinct from v_me then
        raise exception 'syllabus_needs_reviewer';
      end if;
      if new.status = 'publicado' and new.published_by in (new.submitted_by, new.written_by) then
        raise exception 'syllabus_needs_second_person';
      end if;
    end if;
  else
    raise exception 'syllabus_in_review';
  end if;
  return new;
end
$$;
create trigger syllabus_bimesters_guard before insert or update on public.syllabus_bimesters
  for each row execute function app.syllabus_bimesters_guard();
create trigger syllabus_bimesters_no_delete before delete on public.syllabus_bimesters
  for each row execute function app.forbid_mutation();
create trigger syllabi_no_delete before delete on public.syllabi
  for each row execute function app.forbid_mutation();

-- ── Where a published bimester goes ───────────────────────────────────────────────────
-- 1. The units a Momento's draft may cite, in each section of the grade (0003). Examples stay
--    out. A unit the new version dropped keeps its row, since an old draft may cite it, but
--    has nothing left to cite.
create function app.syllabus_published() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'publicado' and not new.is_example then
    insert into public.syllabus_units (section_id, area, bimester, unit, title, outcomes)
      select s.id, left(c.name, 60), new.bimester, u.n, u.unit ->> 'title',
             (select jsonb_agg(jsonb_build_object(
                       'code', upper(c.area_key) || '-' || new.bimester || '-' || u.n || '-' || o.i,
                       'text', o.t) order by o.i)
                from jsonb_array_elements_text(u.unit -> 'can_do') with ordinality o (t, i))
        from public.syllabi y
        join public.curriculum_subjects c on c.id = y.subject_id
        join public.sections s on s.stage = c.stage and s.school_year = y.school_year
                              and app.section_grade(s.grade_label) = c.grade
        cross join jsonb_array_elements(new.units) with ordinality u (unit, n)
       where y.id = new.syllabus_id
    on conflict (section_id, area, bimester, unit) do update
      set title = excluded.title, outcomes = excluded.outcomes;
    update public.syllabus_units su set outcomes = '[]'::jsonb
      from public.syllabi y
      join public.curriculum_subjects c on c.id = y.subject_id
      join public.sections s on s.stage = c.stage and s.school_year = y.school_year
                            and app.section_grade(s.grade_label) = c.grade
     where y.id = new.syllabus_id and su.section_id = s.id and su.area = left(c.name, 60)
       and su.bimester = new.bimester and su.unit > jsonb_array_length(new.units);
  end if;
  -- 2. The staff's open screens hear of every step. Ids only.
  insert into public.changes (kind, entity_id) values ('silabo', new.id);
  return null;
end
$$;

-- 3. Families: title, weeks and what the student will be able to do, for the courses of
--    their own child's grade. Topics, how it is assessed and the materials stay with the staff.
create function app.family_syllabus(p_student uuid)
returns table (subject_id text, bimester smallint, "position" int, title text,
               from_week int, to_week int, can_do jsonb, published_at timestamptz,
               is_example boolean)
language sql stable security definer set search_path = ''
as $$
  select y.subject_id, b.bimester, u.n::int, u.unit ->> 'title',
         (u.unit ->> 'from_week')::int, (u.unit ->> 'to_week')::int, u.unit -> 'can_do',
         b.published_at, b.is_example
    from public.students st
    join public.sections s on s.id = st.section_id
    join public.curriculum_subjects c on c.stage = s.stage
                                     and c.grade = app.section_grade(s.grade_label)
    join public.syllabi y on y.subject_id = c.id and y.school_year = s.school_year
    join lateral (
      select distinct on (x.bimester) x.* from public.syllabus_bimesters x
       where x.syllabus_id = y.id and x.status = 'publicado'
       order by x.bimester, x.version desc) b on true
    cross join lateral jsonb_array_elements(b.units) with ordinality u (unit, n)
   where st.id = p_student
     and ((app.is_guardian() and st.id in (select app.my_student_ids()))
       or (app.is_student() and st.id = auth.uid())
       or st.id in (select app.my_section_student_ids()))
$$;

alter table public.changes drop constraint changes_kind_check;
alter table public.changes add constraint changes_kind_check check (kind in (
  'asistencia', 'evidencia', 'resultado', 'evento',
  'ventana_estado', 'ventana_aprobada', 'ventana_entregada', 'respuesta',
  'conversacion', 'ventana_retirada', 'ascend', 'hilo', 'demo',
  'comunicado', 'comunicado_interno', 'mensaje', 'caso', 'horario', 'silabo'
));
create trigger syllabus_bimesters_published after update on public.syllabus_bimesters
  for each row when (old.status is distinct from new.status)
  execute function app.syllabus_published();

-- The same policy as 1003, plus `silabo`.
drop policy changes_select on public.changes;
create policy changes_select on public.changes for select to authenticated using (
  case kind
    when 'asistencia' then exists (select 1 from public.attendance x where x.id = entity_id)
    when 'evidencia' then exists (select 1 from public.learning_evidence x where x.id = entity_id)
    when 'resultado' then exists (select 1 from public.learning_results x where x.id = entity_id)
    when 'evento' then exists (select 1 from public.school_events x where x.id = entity_id)
    when 'ventana_estado' then student_id in (select app.my_section_student_ids())
    when 'ventana_aprobada' then exists (select 1 from public.approvals x where x.id = entity_id)
    when 'ventana_entregada' then exists (select 1 from public.windows x where x.id = entity_id)
    when 'respuesta' then exists (select 1 from public.replies x where x.id = entity_id)
    when 'conversacion' then app.change_row_visible('conversation_requests', entity_id)
    when 'ventana_retirada' then student_id in (select app.my_student_ids())
                              or student_id in (select app.my_section_student_ids())
    when 'ascend' then exists (select 1 from public.ascend_records x where x.id = entity_id)
    when 'hilo' then app.change_row_visible('thread_patterns', entity_id)
    when 'comunicado' then app.has_staff_role('coordinator', 'leadership', 'admin')
                        or app.announcement_concerns_me(entity_id)
    when 'comunicado_interno' then app.has_staff_role('coordinator', 'leadership', 'admin')
    when 'mensaje' then exists (select 1 from public.conversation_messages x where x.id = entity_id)
    when 'caso' then exists (select 1 from public.conversations x where x.id = entity_id)
    when 'horario' then exists (select 1 from public.timetables x where x.id = entity_id)
    when 'silabo' then exists (select 1 from public.syllabus_bimesters x where x.id = entity_id)
    when 'demo' then true
    else false
  end
);

revoke all on function app.syllabus_units_ok(jsonb, boolean) from public;
revoke all on function app.my_syllabus_courses() from public;
revoke all on function app.my_syllabus_review_stages() from public;
revoke all on function app.writes_syllabus(uuid) from public;
revoke all on function app.reviews_syllabus(uuid) from public;
revoke all on function app.family_syllabus(uuid) from public;
revoke all on function app.syllabus_bimesters_guard() from public;
revoke all on function app.syllabus_published() from public;
grant execute on function app.syllabus_units_ok(jsonb, boolean), app.my_syllabus_courses(),
  app.my_syllabus_review_stages(), app.writes_syllabus(uuid), app.reviews_syllabus(uuid),
  app.family_syllabus(uuid), app.syllabus_bimesters_guard(), app.syllabus_published()
  to authenticated, service_role;
