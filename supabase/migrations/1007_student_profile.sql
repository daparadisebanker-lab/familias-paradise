-- 1007 · The student's profile (SIEWEB_REGISTER SW-09, SW-10, SW-12 to SW-15).
--
-- What the school keeps about a child, in four parts: identity, home, whom to call in an
-- emergency, and who pays. Every value is a dated record that says who gave it. The family
-- proposes a correction, the office accepts or returns it, and what stood before stays as
-- history. Each part has its own readers:
--   identidad   the office; the child's verified guardians
--   hogar       the office; the verified guardians of that household (a child may have two
--               homes, and one never learns the other's address)
--   emergencia  as hogar, and the section's tutor, the stage's coordinator and leadership
--   pago        the office; the person who pays
-- A part accepts only its own fields, so nothing the school decided not to keep (health,
-- religion, socioeconomic data) can be stored here.

create function app.profile_phone_ok(p text) returns boolean
language sql immutable set search_path = ''
as $$ select coalesce(p ~ '^\+[1-9][0-9]{7,14}$', false) $$;

create function app.profile_data_ok(p_part text, d jsonb) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  allowed text[];
  p jsonb;
begin
  if jsonb_typeof(d) is distinct from 'object' then
    return false;
  end if;
  allowed := case p_part
    when 'identidad' then array['documentKind', 'documentNumber', 'birthPlace']
    when 'hogar' then array['address', 'reference', 'phone']
    when 'emergencia' then array['people']
    when 'pago' then array['guardianId']
  end;
  if allowed is null or exists (select 1 from jsonb_object_keys(d) k where k <> all (allowed)) then
    return false;
  end if;
  if exists (select 1 from jsonb_each(d) e
              where e.key <> 'people' and jsonb_typeof(e.value) not in ('string', 'null')) then
    return false;
  end if;
  if p_part = 'identidad' then
    return coalesce(case d ->> 'documentKind'
             when 'dni' then d ->> 'documentNumber' ~ '^[0-9]{8}$'
             when 'ce' then d ->> 'documentNumber' ~ '^[A-Z0-9]{8,12}$'
             when 'pasaporte' then d ->> 'documentNumber' ~ '^[A-Z0-9]{6,12}$'
           end, false)
       and coalesce(char_length(d ->> 'birthPlace') between 2 and 80, true);
  elsif p_part = 'hogar' then
    return coalesce(char_length(btrim(d ->> 'address')) between 5 and 160, false)
       and coalesce(char_length(d ->> 'reference') between 3 and 160, true)
       and (d ->> 'phone' is null or app.profile_phone_ok(d ->> 'phone'));
  elsif p_part = 'pago' then
    return coalesce(d ->> 'guardianId'
      ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false);
  end if;
  if jsonb_typeof(d -> 'people') is distinct from 'array'
     or jsonb_array_length(d -> 'people') not between 1 and 4 then
    return false;
  end if;
  for p in select * from jsonb_array_elements(d -> 'people') loop
    if jsonb_typeof(p) <> 'object'
       or exists (select 1 from jsonb_object_keys(p) k
                   where k not in ('name', 'relationship', 'phone'))
       or not coalesce(char_length(btrim(p ->> 'name')) between 3 and 80, false)
       or not coalesce(char_length(btrim(p ->> 'relationship')) between 2 and 40, false)
       or not app.profile_phone_ok(p ->> 'phone') then
      return false;
    end if;
  end loop;
  return true;
end
$$;

create table public.profile_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  part text not null check (part in ('identidad', 'hogar', 'emergencia', 'pago')),
  -- 0: the part belongs to the child. Otherwise the household of guardian_students.
  household smallint not null default 0 check (household between 0 and 9),
  data jsonb not null,
  status text not null
    check (status in ('propuesto', 'vigente', 'reemplazado', 'devuelto', 'retirado')),
  source text not null check (source in ('admision', 'familia', 'oficina')),
  given_by_guardian uuid references public.guardians (id),
  given_by_staff uuid references public.staff (id),
  given_at timestamptz not null default now(),
  decided_by uuid references public.staff (id),
  decided_at timestamptz,
  note text check (char_length(note) between 3 and 300),
  -- One correction for several siblings is decided once.
  batch uuid not null default gen_random_uuid(),
  check ((part in ('hogar', 'emergencia')) = (household > 0)),
  check (app.profile_data_ok(part, data)),
  check ((source = 'familia') = (given_by_guardian is not null)),
  check ((source = 'oficina') = (given_by_staff is not null)),
  check ((decided_by is null) = (decided_at is null)),
  check (status <> 'devuelto' or (note is not null and decided_by is not null))
);
create unique index profile_records_current_idx
  on public.profile_records (student_id, part, household) where status = 'vigente';
create unique index profile_records_proposed_idx
  on public.profile_records (student_id, part, household) where status = 'propuesto';
create index profile_records_student_idx on public.profile_records (student_id, part, given_at);

-- «Sigue igual»: each year, the family says that a value still holds.
create table public.profile_confirmations (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.profile_records (id),
  school_year smallint not null check (school_year between 2026 and 2100),
  guardian_id uuid not null references public.guardians (id),
  confirmed_at timestamptz not null default now()
);
create index profile_confirmations_record_idx
  on public.profile_confirmations (record_id, school_year);

-- ── Who ───────────────────────────────────────────────────────────────────────────────
-- The signed-in guardian's household for one child; null when the link is not verified.
create function app.my_household_of(p_student uuid) returns smallint
language sql stable security definer set search_path = ''
as $$
  select gs.household from public.guardian_students gs
   where app.is_guardian() and gs.guardian_id = auth.uid() and gs.student_id = p_student
     and gs.verified_at is not null and gs.revoked_at is null
$$;

-- Staff who may need to call the family now: the tutor, the stage's coordinator, leadership.
create function app.may_call_family(p_student uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.is_staff() and exists (
    select 1 from public.students st join public.sections s on s.id = st.section_id
     where st.id = p_student and st.active
       and (s.tutor_staff_id = auth.uid()
            or app.has_staff_role('leadership')
            or (app.has_staff_role('coordinator') and exists (
                  select 1 from public.coordinator_stages cs
                   where cs.staff_id = auth.uid() and cs.stage = s.stage and cs.ended_at is null))))
$$;

alter table public.profile_records enable row level security;
alter table public.profile_records force row level security;
alter table public.profile_confirmations enable row level security;
alter table public.profile_confirmations force row level security;
revoke all on public.profile_records, public.profile_confirmations from anon, authenticated, public;
grant all on public.profile_records, public.profile_confirmations to service_role;
grant select, insert on public.profile_records, public.profile_confirmations to authenticated;
grant update (status, decided_by, decided_at, note) on public.profile_records to authenticated;

create policy profile_records_select on public.profile_records for select to authenticated using (
  app.has_staff_role('admin')
  or (part = 'identidad' and app.my_household_of(student_id) is not null)
  or (part in ('hogar', 'emergencia') and household = app.my_household_of(student_id))
  or (part = 'pago' and data ->> 'guardianId' = auth.uid()::text
      and app.my_household_of(student_id) is not null)
  or (part = 'emergencia' and status in ('vigente', 'propuesto') and app.may_call_family(student_id))
);
create policy profile_records_insert on public.profile_records for insert to authenticated
  with check (
    (app.has_staff_role('admin') and source = 'oficina' and given_by_staff = auth.uid()
     and status = 'vigente' and decided_by is null)
    or (source = 'familia' and given_by_guardian = auth.uid() and status = 'propuesto'
        and decided_by is null and note is null
        and case when part = 'identidad' then app.my_household_of(student_id) is not null
                 when part in ('hogar', 'emergencia') then household = app.my_household_of(student_id)
                 else false end)
  );
create policy profile_records_decide on public.profile_records for update to authenticated
  using (app.has_staff_role('admin'))
  with check (app.has_staff_role('admin') and decided_by = auth.uid());
create policy profile_records_withdraw on public.profile_records for update to authenticated
  using (app.is_guardian() and given_by_guardian = auth.uid() and status = 'propuesto'
         and app.my_household_of(student_id) is not null)
  with check (given_by_guardian = auth.uid() and status = 'retirado' and decided_by is null);

-- The subquery runs under profile_records' own policies: a confirmation is as private as
-- the value it confirms.
create policy profile_confirmations_select on public.profile_confirmations for select
  to authenticated using (
    exists (select 1 from public.profile_records r where r.id = record_id)
  );
create policy profile_confirmations_insert on public.profile_confirmations for insert
  to authenticated with check (
    app.is_guardian() and guardian_id = auth.uid()
    and exists (select 1 from public.profile_records r
                 where r.id = record_id and r.status = 'vigente' and r.part <> 'pago')
  );

-- ── Invariants ────────────────────────────────────────────────────────────────────────
create function app.profile_records_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.household > 0 and not exists (
         select 1 from public.guardian_students gs
          where gs.student_id = new.student_id and gs.household = new.household
            and gs.revoked_at is null) then
      raise exception 'profile_household_unknown';
    end if;
    if new.part = 'pago' and not exists (
         select 1 from public.guardian_students gs
          where gs.student_id = new.student_id and gs.guardian_id::text = new.data ->> 'guardianId'
            and gs.verified_at is not null and gs.revoked_at is null) then
      raise exception 'profile_payer_unknown';
    end if;
    -- A newer correction of the same part takes the place of the one still waiting.
    if new.status = 'propuesto' then
      update public.profile_records r set status = 'reemplazado'
       where r.student_id = new.student_id and r.part = new.part
         and r.household = new.household and r.status = 'propuesto';
    end if;
  else
    if (new.id, new.student_id, new.part, new.household, new.data, new.source,
        new.given_by_guardian, new.given_by_staff, new.given_at, new.batch)
       is distinct from
       (old.id, old.student_id, old.part, old.household, old.data, old.source,
        old.given_by_guardian, old.given_by_staff, old.given_at, old.batch) then
      raise exception 'profile_record_immutable';
    end if;
    if not (
      (old.status = 'propuesto' and new.status in ('vigente', 'devuelto', 'retirado', 'reemplazado'))
      -- Only a newer value replaces one in force, never a person.
      or (old.status = 'vigente' and new.status = 'reemplazado')
    ) or (new.status = 'reemplazado' and pg_trigger_depth() < 2) then
      raise exception 'profile_invalid_transition';
    end if;
  end if;
  if new.status = 'vigente' then
    update public.profile_records r set status = 'reemplazado'
     where r.student_id = new.student_id and r.part = new.part and r.household = new.household
       and r.status = 'vigente' and r.id <> new.id;
  end if;
  return new;
end
$$;
create trigger profile_records_guard before insert or update on public.profile_records
  for each row execute function app.profile_records_guard();
create trigger profile_records_no_delete before delete on public.profile_records
  for each row execute function app.forbid_mutation();
create trigger profile_confirmations_no_change before update or delete on public.profile_confirmations
  for each row execute function app.forbid_mutation();

-- Every step is audited: ids and the part's name, never a value.
create function app.profile_records_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'reemplazado' then
    perform app.audit('profile.' || new.status, 'profile_records', new.id,
      jsonb_build_object('student_id', new.student_id, 'part', new.part, 'source', new.source));
  end if;
  return null;
end
$$;
create trigger profile_records_audit after insert or update on public.profile_records
  for each row execute function app.profile_records_audit();

revoke all on function app.profile_phone_ok(text), app.profile_data_ok(text, jsonb),
  app.my_household_of(uuid), app.may_call_family(uuid), app.profile_records_guard(),
  app.profile_records_audit() from public;
grant execute on function app.profile_phone_ok(text), app.profile_data_ok(text, jsonb),
  app.my_household_of(uuid), app.may_call_family(uuid) to authenticated, service_role;
