-- 0600 · The family window, the reply and the year thread (E6, E7-01/02, E8-01/02).
--
--  * How the family is addressed comes from data, never assumed: the child's pronoun
--    ("la escribe él", "ella eligió compartirlo") and the tutor's title ("su tutora",
--    "su maestra"). Both are nullable: with no data the interface uses neutral wording.
--  * conversation_requests: a guardian asks for a conversation with the tutor, or accepts
--    the support the tutor proposed on a hard week (E6-04, E6-10). The tutor reads them.
--  * thread_patterns: "Lo que se repite" (E8-02). Proposed by the system or a tutor;
--    families see a pattern only after the tutor approves it.
--  * Family read helpers that return a state, never content: a withdrawn or not-yet-
--    delivered window of the guardian's own child, and why a week has no window.
--  * Voice replies need the guardian's own voice consent on file (E7-01).

-- ── Addressing ─────────────────────────────────────────────────────────────────────────
alter table public.students
  add column family_pronoun text check (family_pronoun in ('el', 'ella'));
comment on column public.students.family_pronoun is
  'How family-facing copy refers to the child (él / ella). NULL = neutral wording.';

alter table public.sections
  add column tutor_title text check (tutor_title in ('tutora', 'tutor', 'maestra', 'maestro'));
comment on column public.sections.tutor_title is
  'Family-facing title of the section tutor ("su tutora", "su maestra"). NULL = neutral wording.';

-- ── Conversation requests (E6-04, E6-10) ──────────────────────────────────────────────
create table public.conversation_requests (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id),
  -- Set by trigger from the window, never by the caller.
  student_id uuid not null references public.students (id),
  guardian_id uuid not null references public.guardians (id),
  -- conversacion: "Hablar con su tutora esta semana".
  -- acepta_propuesta: the guardian accepts the tutor's proposal on a hard week.
  kind text not null check (kind in ('conversacion', 'acepta_propuesta')),
  created_at timestamptz not null default now(),
  acknowledged_by uuid references public.staff (id),
  acknowledged_at timestamptz,
  unique (window_id, guardian_id, kind),
  check ((acknowledged_by is null) = (acknowledged_at is null))
);
create index conversation_requests_student_idx on public.conversation_requests (student_id, created_at desc);
create index conversation_requests_open_idx on public.conversation_requests (student_id)
  where acknowledged_at is null;

create function app.conversation_requests_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  w public.windows;
begin
  if tg_op = 'UPDATE' then
    if (new.window_id, new.student_id, new.guardian_id, new.kind, new.created_at)
       is distinct from (old.window_id, old.student_id, old.guardian_id, old.kind, old.created_at) then
      raise exception 'conversation_request_immutable: only the acknowledgement may change';
    end if;
    return new;
  end if;
  -- Runs before RLS with definer rights: a caller outside the family learns nothing.
  if current_setting('role', true) is distinct from 'service_role'
     and not (app.is_guardian() and new.guardian_id = auth.uid()
              and exists (select 1 from public.windows w2
                          where w2.id = new.window_id
                            and w2.student_id in (select app.my_student_ids()))) then
    raise exception 'permission denied: not a guardian of this student';
  end if;
  select * into w from public.windows where id = new.window_id;
  if not app.status_is_delivered(w.status) then
    raise exception 'conversation_request_window_not_delivered';
  end if;
  if new.kind = 'acepta_propuesta' and not (
       w.stage_variant = 'dificil'
       and exists (select 1 from public.window_behind b
                   where b.window_id = w.id and b.kind = 'propuesta')) then
    raise exception 'conversation_request_no_proposal';
  end if;
  new.student_id := w.student_id;
  new.acknowledged_by := null;
  new.acknowledged_at := null;
  return new;
end
$$;
create trigger conversation_requests_guard before insert or update on public.conversation_requests
  for each row execute function app.conversation_requests_guard();
create trigger conversation_requests_no_delete before delete on public.conversation_requests
  for each row execute function app.forbid_mutation();

-- ── "Lo que se repite" (E8-02) ────────────────────────────────────────────────────────
create table public.thread_patterns (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  school_year smallint not null check (school_year between 2026 and 2100),
  -- "En cuatro de once ventanas, Valentina le explica algo a alguien."
  statement text not null check (char_length(statement) between 10 and 200),
  -- One line of what it means and what the tutor will do with it.
  detail text check (char_length(detail) <= 240),
  -- The windows the pattern rests on (evidence; every statement shows its source).
  window_ids uuid[] not null default '{}',
  proposed_by text not null default 'system' check (proposed_by in ('system', 'staff')),
  status text not null default 'propuesto' check (status in ('propuesto', 'aprobado', 'descartado')),
  reviewed_by uuid references public.staff (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'propuesto') = (reviewed_by is null)),
  check ((reviewed_by is null) = (reviewed_at is null))
);
create index thread_patterns_student_idx on public.thread_patterns (student_id, school_year);

create function app.thread_patterns_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (new.student_id, new.school_year, new.proposed_by, new.created_at)
       is distinct from (old.student_id, old.school_year, old.proposed_by, old.created_at) then
      raise exception 'thread_pattern_identity_immutable';
    end if;
    -- What families read is never rewritten after review: an approved pattern can only be
    -- discarded; a discarded one never changes. Propose a new one instead.
    if old.status <> 'propuesto' and (
         (new.statement, new.detail, new.window_ids)
           is distinct from (old.statement, old.detail, old.window_ids)
         or (old.status = 'descartado' and new.status <> 'descartado')
         or (old.status = 'aprobado' and new.status = 'propuesto')) then
      raise exception 'thread_pattern_locked: a reviewed pattern can only be discarded';
    end if;
  end if;
  if new.status <> 'propuesto' and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    -- A person reviews in their own name (the system may record a review it was given).
    if current_setting('role', true) is distinct from 'service_role' then
      if new.reviewed_by is distinct from auth.uid() then
        raise exception 'permission denied: review in your own name';
      end if;
      new.reviewed_at := now();
    else
      new.reviewed_at := coalesce(new.reviewed_at, now());
    end if;
  end if;
  return new;
end
$$;
create trigger thread_patterns_guard before insert or update on public.thread_patterns
  for each row execute function app.thread_patterns_guard();
create trigger thread_patterns_no_delete before delete on public.thread_patterns
  for each row execute function app.forbid_mutation();

-- ── Voice replies need the guardian's voice consent (E7-01) ──────────────────────────
create function app.replies_voice_consent() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.audio_path is not null and not exists (
       select 1 from public.windows w
       join public.consents c on c.student_id = w.student_id
       where w.id = new.window_id and c.guardian_id = new.guardian_id
         and c.kind = 'voz' and c.revoked_at is null) then
    raise exception 'consent_required: voz';
  end if;
  return new;
end
$$;
-- Named after replies_guard so it runs second: the guard refuses outsiders first.
create trigger replies_voice_consent before insert on public.replies
  for each row execute function app.replies_voice_consent();

-- ── Family read helpers: a state, never content ──────────────────────────────────────

-- A window of the guardian's own child that is not (or no longer) delivered: 'retirada'
-- (delivered, then withdrawn) or 'pendiente' (not delivered yet). No row for anything
-- else, including every window of another family, so an id reveals nothing.
create function app.family_window_note(p_window uuid)
returns table (state text, student_id uuid, week_id uuid)
language sql stable security definer set search_path = ''
as $$
  select case when w.status = 'descartado' then 'retirada' else 'pendiente' end,
         w.student_id, w.week_id
    from public.windows w
   where w.id = p_window
     and app.is_guardian()
     and w.student_id in (select app.my_student_ids())
     and not app.status_is_delivered(w.status)
     and (w.status <> 'descartado' or w.delivered_at is not null)
$$;

-- Why the guardian's own child has no delivered window in a week: 'retirada', 'ausente',
-- 'sin_clases' or 'ninguna'. NULL when the student is not the guardian's verified child.
create function app.family_week_note(p_student uuid, p_week uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when not (app.is_guardian() and p_student in (select app.my_student_ids())) then null
    when exists (select 1 from public.windows w
                  where w.student_id = p_student and w.week_id = p_week
                    and w.status = 'descartado' and w.delivered_at is not null) then 'retirada'
    when exists (select 1 from public.week_markers m
                  where m.week_id = p_week and m.kind = 'ausente' and m.student_id = p_student)
      then 'ausente'
    when exists (select 1 from public.week_markers m
                   join public.students st on st.section_id = m.section_id
                  where m.week_id = p_week and m.kind = 'sin_clases_seccion' and st.id = p_student)
      then 'sin_clases'
    else 'ninguna'
  end
$$;

revoke all on function app.family_window_note(uuid) from public;
revoke all on function app.family_week_note(uuid, uuid) from public;
revoke all on function app.conversation_requests_guard() from public;
revoke all on function app.thread_patterns_guard() from public;
revoke all on function app.replies_voice_consent() from public;
grant execute on function app.family_window_note(uuid) to authenticated, service_role;
grant execute on function app.family_week_note(uuid, uuid) to authenticated, service_role;

-- ── Row-level security ────────────────────────────────────────────────────────────────
alter table public.conversation_requests enable row level security;
alter table public.conversation_requests force row level security;
revoke all on public.conversation_requests from anon, authenticated, public;
grant all on public.conversation_requests to service_role;
grant select, insert, update on public.conversation_requests to authenticated;

create policy conversation_requests_select on public.conversation_requests for select
  to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy conversation_requests_insert on public.conversation_requests for insert
  to authenticated with check (
  app.is_guardian() and guardian_id = auth.uid()
  and student_id in (select app.my_student_ids())
  and acknowledged_by is null
);
create policy conversation_requests_acknowledge on public.conversation_requests for update
  to authenticated
  using (student_id in (select app.my_section_student_ids()))
  with check (acknowledged_by is null or acknowledged_by = auth.uid());

alter table public.thread_patterns enable row level security;
alter table public.thread_patterns force row level security;
revoke all on public.thread_patterns from anon, authenticated, public;
grant all on public.thread_patterns to service_role;
grant select, insert, update on public.thread_patterns to authenticated;

create policy thread_patterns_select on public.thread_patterns for select to authenticated using (
  (status = 'aprobado' and student_id in (select app.my_student_ids()))
  or (status = 'aprobado' and app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy thread_patterns_insert on public.thread_patterns for insert to authenticated
  with check (app.is_staff() and student_id in (select app.my_section_student_ids()));
create policy thread_patterns_review on public.thread_patterns for update to authenticated
  using (app.is_staff() and student_id in (select app.my_section_student_ids()))
  with check (app.is_staff() and student_id in (select app.my_section_student_ids()));
