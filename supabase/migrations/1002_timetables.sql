-- 1002 · Horario (SIEWEB_REGISTER SW-07).
--
-- A timetable is data, not a picture of a spreadsheet: a stage's bell schedule, and for each
-- section dated versions whose blocks name a course, a teacher and a room. One version is
-- edited as a draft and published whole; a published one never changes (a correction is a new
-- version). Default until the owner decides: the stage's coordinator owns it.

create table public.bell_periods (
  id uuid primary key default gen_random_uuid(),
  stage public.stage not null,
  school_year smallint not null check (school_year between 2026 and 2100),
  position smallint not null check (position between 1 and 14),
  kind text not null check (kind in ('clase', 'recreo', 'almuerzo')),
  label text not null check (char_length(label) between 2 and 30),
  starts_at time not null,
  ends_at time not null check (ends_at > starts_at),
  is_example boolean not null default false,
  unique (stage, school_year, position)
);

create table public.timetables (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id),
  -- First day it applies; it stays in force until a later version starts.
  starts_on date not null,
  status text not null default 'borrador' check (status in ('borrador', 'publicado')),
  is_example boolean not null default false,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  published_by uuid references public.staff (id),
  published_at timestamptz,
  check ((status = 'publicado') = (published_at is not null and published_by is not null))
);
create unique index timetables_one_draft_idx on public.timetables (section_id)
  where status = 'borrador';
create index timetables_section_idx on public.timetables (section_id, starts_on desc);

create table public.timetable_blocks (
  timetable_id uuid not null references public.timetables (id),
  weekday smallint not null check (weekday between 1 and 5),
  position smallint not null check (position between 1 and 14),
  -- A course of the curriculum, or an activity with its own name («Tutoría»).
  subject_id text references public.curriculum_subjects (id),
  activity text check (char_length(activity) between 2 and 40),
  teacher_staff_id uuid references public.staff (id),
  -- Null: the section's own classroom.
  room text check (char_length(room) between 2 and 40),
  primary key (timetable_id, weekday, position),
  check ((subject_id is null) <> (activity is null))
);
create index timetable_blocks_teacher_idx on public.timetable_blocks (teacher_staff_id);

-- ── Who edits ─────────────────────────────────────────────────────────────────────────
create function app.my_timetable_section_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select s.id from public.sections s
    join public.coordinator_stages cs on cs.stage = s.stage
   where app.has_staff_role('coordinator') and cs.staff_id = auth.uid() and cs.ended_at is null
$$;

alter table public.bell_periods enable row level security;
alter table public.bell_periods force row level security;
alter table public.timetables enable row level security;
alter table public.timetables force row level security;
alter table public.timetable_blocks enable row level security;
alter table public.timetable_blocks force row level security;
revoke all on public.bell_periods, public.timetables, public.timetable_blocks
  from anon, authenticated, public;
grant all on public.bell_periods, public.timetables, public.timetable_blocks to service_role;
grant select on public.bell_periods to authenticated;
grant select, insert, update on public.timetables, public.timetable_blocks to authenticated;
-- A block of a draft may be cleared (the guard refuses it once published).
grant delete on public.timetable_blocks to authenticated;

create policy bell_periods_select on public.bell_periods for select to authenticated using (true);

create policy timetables_select on public.timetables for select to authenticated using (
  (status = 'publicado'
   and (app.is_staff() or section_id in (select f.section_id from app.my_family_scopes() f)))
  or section_id in (select app.my_timetable_section_ids())
  or app.has_staff_role('leadership')
);
create policy timetables_insert on public.timetables for insert to authenticated
  with check (section_id in (select app.my_timetable_section_ids())
              and created_by = auth.uid() and status = 'borrador' and not is_example);
create policy timetables_update on public.timetables for update to authenticated
  using (section_id in (select app.my_timetable_section_ids()))
  with check (section_id in (select app.my_timetable_section_ids()));

create policy timetable_blocks_select on public.timetable_blocks for select to authenticated
  using (exists (select 1 from public.timetables t where t.id = timetable_id));
create policy timetable_blocks_insert on public.timetable_blocks for insert to authenticated
  with check (exists (select 1 from public.timetables t where t.id = timetable_id
                       and t.section_id in (select app.my_timetable_section_ids())));
create policy timetable_blocks_update on public.timetable_blocks for update to authenticated
  using (exists (select 1 from public.timetables t where t.id = timetable_id
                  and t.section_id in (select app.my_timetable_section_ids())))
  with check (exists (select 1 from public.timetables t where t.id = timetable_id
                       and t.section_id in (select app.my_timetable_section_ids())));
create policy timetable_blocks_delete on public.timetable_blocks for delete to authenticated
  using (exists (select 1 from public.timetables t where t.id = timetable_id
                  and t.section_id in (select app.my_timetable_section_ids())));

-- ── Clashes ───────────────────────────────────────────────────────────────────────────
-- The same teacher, or the same named room, in two sections at overlapping hours. Compared
-- with every other section's version in force when this one starts, and any that starts later.
create function app.timetable_clashes_of(p_timetable uuid)
returns table (weekday smallint, "position" smallint, kind text, who text, other_section text)
language sql stable security definer set search_path = ''
as $$
  with me as (
    select t.id, t.section_id, t.starts_on, s.stage, s.school_year
      from public.timetables t join public.sections s on s.id = t.section_id
     where t.id = p_timetable
  ),
  others as (
    select o.id, s.name, s.stage, s.school_year
      from me join public.sections s on s.school_year = me.school_year and s.id <> me.section_id
      join public.timetables o on o.section_id = s.id and o.status = 'publicado'
     where o.starts_on > me.starts_on
        or o.id = (select x.id from public.timetables x
                    where x.section_id = s.id and x.status = 'publicado'
                      and x.starts_on <= me.starts_on
                    order by x.starts_on desc, x.published_at desc limit 1)
  )
  select distinct b.weekday, b.position,
         case when b.teacher_staff_id = ob.teacher_staff_id then 'docente' else 'aula' end,
         case when b.teacher_staff_id = ob.teacher_staff_id then t.display_name else b.room end,
         o.name
    from me
    join public.timetable_blocks b on b.timetable_id = me.id
    join public.bell_periods p on p.stage = me.stage and p.school_year = me.school_year
                              and p.position = b.position
    join others o on true
    join public.timetable_blocks ob on ob.timetable_id = o.id and ob.weekday = b.weekday
    join public.bell_periods op on op.stage = o.stage and op.school_year = o.school_year
                               and op.position = ob.position
    left join public.staff t on t.id = b.teacher_staff_id
   where p.starts_at < op.ends_at and op.starts_at < p.ends_at
     and (b.teacher_staff_id = ob.teacher_staff_id or lower(b.room) = lower(ob.room))
$$;

create function app.timetable_clashes(p_timetable uuid)
returns table (weekday smallint, "position" smallint, kind text, who text, other_section text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.has_staff_role('leadership') or exists (
       select 1 from public.timetables t
        where t.id = p_timetable and t.section_id in (select app.my_timetable_section_ids()))) then
    raise exception 'forbidden';
  end if;
  return query select * from app.timetable_clashes_of(p_timetable);
end
$$;

-- ── Invariants ────────────────────────────────────────────────────────────────────────
create function app.timetables_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'borrador' then
      raise exception 'timetable_starts_as_draft';
    end if;
    return new;
  end if;
  if old.status = 'publicado' then
    raise exception 'timetable_published: a published timetable does not change';
  end if;
  if (new.id, new.section_id, new.created_by, new.created_at, new.is_example)
     is distinct from (old.id, old.section_id, old.created_by, old.created_at, old.is_example) then
    raise exception 'timetable_identity_immutable';
  end if;
  if new.status = 'publicado' then
    if auth.uid() is not null and new.published_by is distinct from auth.uid() then
      raise exception 'timetable_publisher_must_be_self';
    end if;
    if new.starts_on <> old.starts_on then
      raise exception 'timetable_identity_immutable';
    end if;
    -- Two coordinators publishing at once must not each miss the other's version.
    perform pg_advisory_xact_lock(hashtext('timetables.publish'));
    if not exists (select 1 from public.timetable_blocks b where b.timetable_id = new.id) then
      raise exception 'timetable_empty';
    end if;
    if exists (select 1 from app.timetable_clashes_of(new.id)) then
      raise exception 'timetable_clash';
    end if;
  end if;
  return new;
end
$$;
create trigger timetables_guard before insert or update on public.timetables
  for each row execute function app.timetables_guard();
create trigger timetables_no_delete before delete on public.timetables
  for each row execute function app.forbid_mutation();

create function app.timetable_blocks_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := case when tg_op = 'DELETE' then old.timetable_id else new.timetable_id end;
  s record;
begin
  select t.status, sec.id, sec.stage, sec.school_year, sec.tutor_staff_id,
         app.section_grade(sec.grade_label) as grade
    into s
    from public.timetables t join public.sections sec on sec.id = t.section_id
   where t.id = v_id for share of t;
  if s.status is distinct from 'borrador' then
    raise exception 'timetable_published: a published timetable does not change';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.timetable_id <> old.timetable_id then
    raise exception 'timetable_identity_immutable';
  end if;
  if not exists (select 1 from public.bell_periods p
                  where p.stage = s.stage and p.school_year = s.school_year
                    and p.position = new.position and p.kind = 'clase') then
    raise exception 'timetable_not_a_class_period';
  end if;
  if new.subject_id is not null and not exists (
       select 1 from public.curriculum_subjects c
        where c.id = new.subject_id and c.stage = s.stage and c.grade = s.grade) then
    raise exception 'timetable_subject_mismatch';
  end if;
  if new.teacher_staff_id is not null and new.teacher_staff_id is distinct from s.tutor_staff_id
     and not exists (select 1 from public.staff_sections ss
                      where ss.section_id = s.id and ss.staff_id = new.teacher_staff_id
                        and ss.ended_at is null) then
    raise exception 'timetable_teacher_not_in_section';
  end if;
  return new;
end
$$;
create trigger timetable_blocks_guard before insert or update or delete on public.timetable_blocks
  for each row execute function app.timetable_blocks_guard();

revoke all on function app.my_timetable_section_ids() from public;
revoke all on function app.timetable_clashes_of(uuid) from public;
revoke all on function app.timetable_clashes(uuid) from public;
revoke all on function app.timetables_guard() from public;
revoke all on function app.timetable_blocks_guard() from public;
grant execute on function app.timetable_clashes_of(uuid) to service_role;
grant execute on function app.my_timetable_section_ids(), app.timetable_clashes(uuid),
  app.timetables_guard(), app.timetable_blocks_guard() to authenticated, service_role;
