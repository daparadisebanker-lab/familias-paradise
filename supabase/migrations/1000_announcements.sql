-- 1000 · Comunicados e invitaciones (SIEWEB_REGISTER SW-03).
--
-- What the school tells every family, a stage or a grade, shown once as a pop-up on Inicio
-- and kept in Comunicación. Owner's decision (24 Dec 2026): nothing school-wide reaches a
-- family without leadership's approval of the exact text. A section's own notice is not an
-- announcement: it stays in school_events (0022), without a pop-up.

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('comunicado', 'invitacion')),
  title text not null check (char_length(title) between 3 and 80),
  body text not null check (char_length(body) between 10 and 600),
  audience text not null check (audience in ('todos', 'etapa', 'grado')),
  audience_stage public.stage,
  audience_grade smallint check (audience_grade between 1 and 6),
  -- First and last Lima day it is shown as a pop-up.
  shows_from date not null,
  shows_until date not null check (shows_until >= shows_from and shows_until <= shows_from + 60),
  -- One optional button: a page of the app or a secure address.
  action_label text check (char_length(action_label) between 2 and 40),
  action_href text check (char_length(action_href) <= 300
                          and action_href ~ '^(/[a-z][a-z0-9/_-]*|https://[^[:space:]]+)$'),
  status text not null default 'borrador'
    check (status in ('borrador', 'por_aprobar', 'aprobado', 'retirado')),
  -- Goes up with every change of content: an approval names the version it approved.
  version integer not null default 1,
  is_example boolean not null default false,
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  -- What leadership asked to change when it sent the text back.
  return_note text check (char_length(return_note) between 3 and 300),
  approved_by uuid references public.staff (id),
  approved_at timestamptz,
  approved_version integer,
  withdrawn_at timestamptz,
  check ((action_label is null) = (action_href is null)),
  check (
    (audience = 'todos' and audience_stage is null and audience_grade is null)
    or (audience = 'etapa' and audience_stage is not null and audience_grade is null)
    or (audience = 'grado' and audience_stage is not null and audience_grade is not null)
  ),
  check (status not in ('aprobado', 'retirado')
         or (approved_by is not null and approved_at is not null
             and approved_version is not null and approved_version = version))
);
create index announcements_status_idx on public.announcements (status, shows_from);

create function app.announcements_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'borrador' or new.version <> 1 or new.submitted_at is not null
       or new.approved_by is not null or new.withdrawn_at is not null
       or new.return_note is not null then
      raise exception 'announcement_starts_as_draft';
    end if;
    return new;
  end if;

  if (new.id, new.created_by, new.created_at, new.is_example)
     is distinct from (old.id, old.created_by, old.created_at, old.is_example) then
    raise exception 'announcement_identity_immutable';
  end if;
  if old.status = 'retirado' then
    raise exception 'announcement_closed: a withdrawn announcement does not change';
  end if;

  if (new.kind, new.title, new.body, new.audience, new.audience_stage, new.audience_grade,
      new.shows_from, new.shows_until, new.action_label, new.action_href)
     is distinct from
     (old.kind, old.title, old.body, old.audience, old.audience_stage, old.audience_grade,
      old.shows_from, old.shows_until, old.action_label, old.action_href) then
    -- Any change of content, even of an approved text, needs approval again.
    new.version := old.version + 1;
    new.status := 'borrador';
    new.submitted_at := null;
    new.approved_by := null;
    new.approved_at := null;
    new.approved_version := null;
    return new;
  end if;

  if new.version <> old.version then
    raise exception 'announcement_identity_immutable';
  end if;
  if new.status = old.status then
    if (new.approved_by, new.approved_at, new.approved_version, new.submitted_at, new.withdrawn_at,
        new.return_note)
       is distinct from
       (old.approved_by, old.approved_at, old.approved_version, old.submitted_at, old.withdrawn_at,
        old.return_note) then
      raise exception 'announcement_identity_immutable';
    end if;
    return new;
  end if;

  if old.status = 'borrador' and new.status = 'por_aprobar' then
    new.submitted_at := coalesce(new.submitted_at, now());
    new.return_note := null;
  elsif old.status = 'por_aprobar' and new.status = 'borrador' then
    new.submitted_at := null;
  elsif old.status = 'por_aprobar' and new.status = 'aprobado' then
    if new.approved_by is null
       or (auth.uid() is not null and new.approved_by <> auth.uid())
       or not exists (select 1 from public.staff s
                       where s.id = new.approved_by and s.active and s.role = 'leadership') then
      raise exception 'announcement_needs_leadership';
    end if;
    new.approved_at := coalesce(new.approved_at, now());
    new.approved_version := new.version;
  elsif old.status = 'aprobado' and new.status = 'retirado' then
    new.withdrawn_at := coalesce(new.withdrawn_at, now());
  else
    raise exception 'announcement_invalid_transition: % to %', old.status, new.status;
  end if;
  return new;
end
$$;
create trigger announcements_guard before insert or update on public.announcements
  for each row execute function app.announcements_guard();
create trigger announcements_no_delete before delete on public.announcements
  for each row execute function app.forbid_mutation();

alter table public.announcements enable row level security;
alter table public.announcements force row level security;
revoke all on public.announcements from anon, authenticated, public;
grant all on public.announcements to service_role;
grant select, insert, update on public.announcements to authenticated;

-- Those who prepare announcements read them all; the rest of the staff, what families were
-- told; a guardian, only what is approved and addressed to one of their children.
create policy announcements_select on public.announcements for select to authenticated using (
  app.has_staff_role('coordinator', 'leadership', 'admin')
  or (status = 'aprobado' and (
        app.is_staff()
        or (app.is_guardian() and exists (
              select 1 from app.my_family_scopes() f
               where audience = 'todos'
                  or (audience = 'etapa' and audience_stage = f.stage)
                  or (audience = 'grado' and audience_stage = f.stage and audience_grade = f.grade)))))
);
create policy announcements_insert on public.announcements for insert to authenticated
  with check (app.has_staff_role('coordinator', 'leadership', 'admin')
              and created_by = auth.uid() and not is_example);
create policy announcements_update on public.announcements for update to authenticated
  using (app.has_staff_role('coordinator', 'leadership', 'admin'))
  with check (app.has_staff_role('coordinator', 'leadership', 'admin'));

-- ── Who has already closed the pop-up: once per guardian ─────────────────────────────
create table public.announcement_views (
  announcement_id uuid not null references public.announcements (id),
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (announcement_id, guardian_id)
);
alter table public.announcement_views enable row level security;
alter table public.announcement_views force row level security;
revoke all on public.announcement_views from anon, authenticated, public;
grant all on public.announcement_views to service_role;
grant select, insert on public.announcement_views to authenticated;
create policy announcement_views_select on public.announcement_views for select to authenticated
  using (app.is_guardian() and guardian_id = auth.uid());
create policy announcement_views_insert on public.announcement_views for insert to authenticated
  with check (app.is_guardian() and guardian_id = auth.uid()
              and exists (select 1 from public.announcements a where a.id = announcement_id));

-- How many guardians have closed each announcement: a count, never who.
create function app.announcement_seen_counts()
returns table (announcement_id uuid, seen integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app.has_staff_role('coordinator', 'leadership', 'admin') then
    raise exception 'forbidden';
  end if;
  return query
    select v.announcement_id, count(*)::integer from public.announcement_views v
     group by v.announcement_id;
end
$$;

-- Whether an announcement that was approved concerns the signed-in guardian, even after it
-- was withdrawn or sent back: the change feed's rule, so an open page drops it. No content.
create function app.announcement_concerns_me(p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.is_guardian() and exists (
    select 1 from public.announcements a, app.my_family_scopes() f
     where a.id = p_id
       and (a.audience = 'todos'
            or (a.audience = 'etapa' and a.audience_stage = f.stage)
            or (a.audience = 'grado' and a.audience_stage = f.stage and a.audience_grade = f.grade)))
$$;

-- ── A school-wide «aviso» no longer goes around the approval ──────────────────────────
drop policy school_events_insert on public.school_events;
create policy school_events_insert on public.school_events for insert to authenticated with check (
  app.is_staff() and created_by = auth.uid() and withdrawn_at is null and (
    (app.has_staff_role('coordinator', 'leadership', 'admin')
     and (audience = 'seccion' or kind <> 'aviso'))
    or (audience = 'seccion'
        and audience_section_id in (select app.my_section_ids())
        and kind in ('aviso', 'actividad', 'evaluacion', 'conferencia')
        and not is_example)
  )
);

revoke all on function app.announcements_guard() from public;
revoke all on function app.announcement_seen_counts() from public;
revoke all on function app.announcement_concerns_me(uuid) from public;
grant execute on function app.announcements_guard(), app.announcement_seen_counts(),
  app.announcement_concerns_me(uuid) to authenticated, service_role;
