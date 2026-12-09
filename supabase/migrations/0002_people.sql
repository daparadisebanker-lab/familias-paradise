-- 0002 · People, sections, the school calendar and consent (E1-01).
-- Personal contact data is split from names so that policies can share a name with a
-- tutor without sharing a phone number: staff_private, guardian_contacts, student_accounts.

-- ── Staff ──────────────────────────────────────────────────────────────────────────────
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  -- How families see the name: "Prof. Lucía M." / "Miss Carla V." Never a full surname.
  display_name text not null check (char_length(display_name) between 3 and 40),
  role public.staff_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger staff_touch before update on public.staff
  for each row execute function app.touch_updated_at();

create table public.staff_private (
  staff_id uuid primary key references public.staff (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 3 and 120),
  -- School account e-mail: destination of sign-in codes (staff SSO is an open decision).
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  updated_at timestamptz not null default now()
);
create trigger staff_private_touch before update on public.staff_private
  for each row execute function app.touch_updated_at();

-- ── Sections ───────────────────────────────────────────────────────────────────────────
create table public.sections (
  id uuid primary key default gen_random_uuid(),
  school_year smallint not null check (school_year between 2026 and 2100),
  stage public.stage not null,
  -- Display name exactly as families read it: "4.º B", "3.º A", "Sala de 4 años".
  name text not null check (char_length(name) between 2 and 40),
  -- Grade label for the drafting model: "4.º de primaria", "3.º de secundaria", "4 años".
  grade_label text not null check (char_length(grade_label) between 2 and 40),
  tutor_staff_id uuid references public.staff (id),
  created_at timestamptz not null default now(),
  unique (school_year, name)
);
create index sections_tutor_idx on public.sections (tutor_staff_id);

-- Non-tutor teachers who may capture moments for a section (E2, D-05).
create table public.staff_sections (
  staff_id uuid not null references public.staff (id) on delete cascade,
  section_id uuid not null references public.sections (id) on delete cascade,
  area text check (char_length(area) <= 60),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  primary key (staff_id, section_id)
);
create index staff_sections_section_idx on public.staff_sections (section_id);

-- ── Students ───────────────────────────────────────────────────────────────────────────
create table public.students (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 80),
  birth_date date,
  section_id uuid not null references public.sections (id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index students_section_idx on public.students (section_id);
create trigger students_touch before update on public.students
  for each row execute function app.touch_updated_at();

-- Sign-in identity for Global Secondary students who author their window (E9-01, E9-04).
create table public.student_accounts (
  student_id uuid primary key references public.students (id) on delete cascade,
  email text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  enabled_at timestamptz not null default now(),
  disabled_at timestamptz
);

-- ── Guardians ──────────────────────────────────────────────────────────────────────────
create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 3 and 120),
  -- How the school addresses them in the interface ("Rosa").
  preferred_name text check (char_length(preferred_name) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger guardians_touch before update on public.guardians
  for each row execute function app.touch_updated_at();

create table public.guardian_contacts (
  guardian_id uuid primary key references public.guardians (id) on delete cascade,
  phone_e164 text unique check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  email text unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp_opt_in_at timestamptz,
  updated_at timestamptz not null default now(),
  check (phone_e164 is not null or email is not null),
  check (whatsapp_opt_in_at is null or phone_e164 is not null)
);
create trigger guardian_contacts_touch before update on public.guardian_contacts
  for each row execute function app.touch_updated_at();

create table public.guardian_students (
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  relationship text not null check (char_length(relationship) between 2 and 40),
  -- One household per row; two households of the same child have different values (spec §13).
  household smallint not null default 1 check (household between 1 and 9),
  -- Office verification before first access (E1-06). NULL = not yet verified: no access.
  verified_by_staff_id uuid references public.staff (id),
  verified_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (guardian_id, student_id),
  check ((verified_at is null) = (verified_by_staff_id is null))
);
create index guardian_students_student_idx on public.guardian_students (student_id);

-- ── Consent (E1-07; texts are legal item L-02) ─────────────────────────────────────────
create table public.consent_documents (
  kind public.consent_kind not null,
  version text not null check (version ~ '^[0-9]+\.[0-9]+$'),
  title text not null check (char_length(title) between 3 and 120),
  body text not null,
  -- Draft texts (not yet approved by counsel) have no effective date and cannot be granted.
  effective_from date,
  created_at timestamptz not null default now(),
  primary key (kind, version)
);

-- One row per grant. Revoking sets revoked_at; a new grant is a new row (history is kept).
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  kind public.consent_kind not null,
  version text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (kind, version) references public.consent_documents (kind, version),
  check (revoked_at is null or revoked_at >= granted_at)
);
create index consents_lookup_idx on public.consents (student_id, kind) where revoked_at is null;
-- At most one active grant per guardian, child and kind.
create unique index consents_one_active_idx
  on public.consents (guardian_id, student_id, kind) where revoked_at is null;

-- A consent row can only ever be revoked; nothing else changes.
create function app.consents_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'append_only: consents are revoked, never deleted';
  end if;
  if (new.guardian_id, new.student_id, new.kind, new.version, new.granted_at, new.created_at)
     is distinct from
     (old.guardian_id, old.student_id, old.kind, old.version, old.granted_at, old.created_at)
     or old.revoked_at is not null then
    raise exception 'consent_immutable: only revoked_at may be set, once';
  end if;
  return new;
end
$$;
create trigger consents_guard before update or delete on public.consents
  for each row execute function app.consents_guard();

create function app.consents_check_document() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.consent_documents d
    where d.kind = new.kind and d.version = new.version and d.effective_from is not null
  ) then
    raise exception 'consent_document_not_effective: % v%', new.kind, new.version;
  end if;
  return new;
end
$$;
create trigger consents_check_document before insert on public.consents
  for each row execute function app.consents_check_document();

-- True when every verified guardian of the student holds an active consent of that kind
-- (and there is at least one). Used by the photo / voice invariants on windows and captures.
create function app.student_has_consent(p_student uuid, p_kind public.consent_kind)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
           select 1 from public.guardian_students gs
           where gs.student_id = p_student and gs.verified_at is not null and gs.revoked_at is null
         )
     and not exists (
           select 1 from public.guardian_students gs
           where gs.student_id = p_student and gs.verified_at is not null and gs.revoked_at is null
             and not exists (
               select 1 from public.consents c
               where c.guardian_id = gs.guardian_id and c.student_id = p_student
                 and c.kind = p_kind and c.revoked_at is null
             )
         )
$$;

-- ── School calendar ────────────────────────────────────────────────────────────────────
create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  school_year smallint not null check (school_year between 2026 and 2100),
  number smallint not null check (number between 1 and 53),
  starts_on date not null,
  ends_on date not null,
  capture_closes_at timestamptz not null,
  send_at timestamptz not null,
  -- Holiday week: no cycle; the previous window's footer names the next date (spec §13).
  is_holiday boolean not null default false,
  holiday_label text check (char_length(holiday_label) <= 60),
  unique (school_year, number),
  check (ends_on >= starts_on),
  check (send_at > capture_closes_at),
  check (is_holiday or holiday_label is null)
);
create index weeks_dates_idx on public.weeks (starts_on, ends_on);

-- Per-student or per-section markers that explain a missing window (spec §13).
create table public.week_markers (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  kind public.week_marker_kind not null,
  student_id uuid references public.students (id) on delete cascade,
  section_id uuid references public.sections (id) on delete cascade,
  note text check (char_length(note) <= 160),
  created_by uuid references public.staff (id),
  created_at timestamptz not null default now(),
  check ((kind = 'ausente') = (student_id is not null and section_id is null)),
  check ((kind = 'sin_clases_seccion') = (section_id is not null and student_id is null))
);
create unique index week_markers_student_idx on public.week_markers (week_id, student_id) where student_id is not null;

-- Delegation of approval when the tutor is absent (spec §6, E4-07).
create table public.approval_delegations (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  delegate_staff_id uuid not null references public.staff (id),
  granted_by uuid not null references public.staff (id),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (section_id, week_id, delegate_staff_id)
);
