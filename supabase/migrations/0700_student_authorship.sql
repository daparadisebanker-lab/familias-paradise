-- 0700 · The student's voice (E9-01, E9-03, E9-04; decision D-07).
--
-- Global Secondary students write their own window in tutor time on Thursdays. The
-- submission is theirs; the window built from it is the tutor's to complete and approve
-- like any other (approval gate, migration 0004). Nothing here can approve or deliver.
--
-- What a student's send emits (documented in docs/ARCHITECTURE.md §13b):
--   student_submissions.status = 'enviado', share_with_family = true, window_id set, and
--   a window with drafted_by = 'student', stage_variant = 'global_secondary', moment and
--   question copied from the submission, status 'borrador'. When the week's window already
--   exists, it is walked through the state machine to 'borrador' (sin_momento → capturado
--   → transcrito → borrador; marcado/listo/aprobado/programado/fallido → borrador). A hard
--   week (dificil) is never touched: the tutor writes it and the student's text stays with
--   the tutor. A delivered window is never touched.

-- ── student_submissions: decline, chosen day, link to the window ────────────────────────
alter table public.student_submissions
  alter column moment drop not null,
  add column observed_on date,
  add column window_id uuid references public.windows (id),
  -- "Esta semana prefiero no compartir" (spec §13): no window from the student this week.
  add column declined_at timestamptz,
  -- With a decline: the student knows the tutor may send their one line alone.
  add column tutor_may_send_line boolean not null default false,
  add column sent_at timestamptz;

alter table public.student_submissions
  add constraint student_submissions_moment_or_declined
    check (moment is not null or declined_at is not null or status = 'borrador'),
  add constraint student_submissions_declined_not_shared
    check (declined_at is null or (not share_with_family and window_id is null)),
  add constraint student_submissions_line_only_when_declined
    check (not tutor_may_send_line or declined_at is not null),
  add constraint student_submissions_weekday
    check (observed_on is null or extract(isodow from observed_on) between 1 and 5);
create index student_submissions_window_idx on public.student_submissions (window_id);

-- Runs for students only: staff (marking 'usado') and the system (seed) never drive windows
-- from here. Security definer because students cannot write windows themselves.
create function app.student_submissions_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_stage public.stage;
  v_tutor uuid;
  wk public.weeks;
  w public.windows;
begin
  if not app.is_student() then
    return new;
  end if;

  -- Columns only the database sets.
  if tg_op = 'INSERT' then
    new.window_id := null;
    new.sent_at := null;
  else
    if new.student_id <> old.student_id or new.week_id <> old.week_id then
      raise exception 'submission_identity_immutable';
    end if;
    new.window_id := old.window_id;
    new.sent_at := old.sent_at;
    if (new.moment, new.question, new.share_with_family, new.status, new.declined_at,
        new.observed_on, new.tutor_may_send_line)
       is not distinct from
       (old.moment, old.question, old.share_with_family, old.status, old.declined_at,
        old.observed_on, old.tutor_may_send_line) then
      return new;
    end if;
  end if;

  select s.stage, s.tutor_staff_id into v_stage, v_tutor
    from public.students st join public.sections s on s.id = st.section_id
   where st.id = new.student_id;
  if v_stage is distinct from 'global_secondary' then
    raise exception 'submission_wrong_stage: only Global Secondary students write their window';
  end if;
  select * into wk from public.weeks where id = new.week_id;
  if wk.is_holiday then
    raise exception 'submission_holiday_week';
  end if;
  if new.observed_on is not null and (new.observed_on < wk.starts_on or new.observed_on > wk.ends_on) then
    raise exception 'submission_day_outside_week';
  end if;

  if new.window_id is not null then
    select * into w from public.windows where id = new.window_id for update;
    if app.status_is_delivered(w.status) then
      raise exception 'submission_locked: the window was already delivered';
    end if;
  end if;

  -- Withdrawn: a student-written window that has not reached the family is discarded.
  if new.status = 'retirado' then
    if w.id is not null and w.drafted_by = 'student' and w.stage_variant <> 'dificil'
       and w.status <> 'descartado' then
      update public.windows set status = 'descartado' where id = w.id;
    end if;
    return new;
  end if;

  -- Declined this week: no window from the student.
  if new.declined_at is not null then
    if new.window_id is not null then
      raise exception 'submission_already_sent: withdraw it instead of declining';
    end if;
    new.share_with_family := false;
    if new.status = 'enviado' then
      new.sent_at := now();
    end if;
    return new;
  end if;

  -- A draft never leaves the student.
  if new.status <> 'enviado' then
    new.tutor_may_send_line := false;
    return new;
  end if;

  -- Sent: sending is sharing with the family, through the tutor.
  new.share_with_family := true;
  new.tutor_may_send_line := false;
  if new.moment is null then
    raise exception 'submission_incomplete: write the moment before sending';
  end if;
  if w.id is null then
    select * into w from public.windows
     where student_id = new.student_id and week_id = new.week_id for update;
  end if;

  if w.id is null then
    insert into public.windows
      (student_id, week_id, stage_variant, status, drafted_by, moment, question, observed_on, author_staff_id)
    values
      (new.student_id, new.week_id, 'global_secondary', 'borrador', 'student', new.moment,
       new.question, new.observed_on, v_tutor)
    returning * into w;
  else
    if w.stage_variant = 'dificil' or w.status = 'dificil' then
      -- Hard week: the tutor writes every word. The submission stays with the tutor only.
      new.sent_at := now();
      return new;
    end if;
    if w.status = 'descartado' then
      raise exception 'submission_window_closed: this week''s window was discarded';
    end if;
    if app.status_is_delivered(w.status) then
      raise exception 'submission_locked: the window was already delivered';
    end if;
    if w.status = 'sin_momento' then
      update public.windows set status = 'capturado' where id = w.id;
    end if;
    if w.status in ('sin_momento', 'capturado') then
      update public.windows set status = 'transcrito' where id = w.id;
    end if;
    update public.windows
       set moment = new.moment,
           question = new.question,
           observed_on = new.observed_on,
           drafted_by = 'student',
           author_staff_id = coalesce(author_staff_id, v_tutor),
           status = 'borrador'
     where id = w.id;
  end if;
  new.window_id := w.id;
  new.sent_at := now();
  return new;
end
$$;
create trigger student_submissions_guard before insert or update on public.student_submissions
  for each row execute function app.student_submissions_guard();

-- Where the student's window is, in words a student reads. Never content, never another
-- student's: the student reads their own submission rows directly.
create function app.student_week_progress()
returns table (submission_id uuid, week_id uuid, progress text)
language sql stable security definer set search_path = ''
as $$
  select sub.id, sub.week_id,
         case
           when sub.status = 'retirado' then 'retirada'
           when sub.declined_at is not null then 'no_compartida'
           when sub.status = 'borrador' then 'borrador'
           when w.id is null then 'con_tutor'
           when w.status in ('entregado', 'abierto', 'respondido') then 'entregada'
           when w.status in ('aprobado', 'programado', 'fallido') then 'aprobada'
           when w.status = 'descartado' then 'no_enviada'
           else 'con_tutor'
         end
    from public.student_submissions sub
    left join public.windows w on w.id = sub.window_id
   where app.is_student() and sub.student_id = auth.uid()
$$;

-- ── Mapa Personal: the student decides what is shared; the tutor assesses progress ─────
create function app.mapa_goals_student_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if app.is_student() then
    if tg_op = 'INSERT' then
      new.progress := 'en_inicio';
    elsif new.progress is distinct from old.progress then
      raise exception 'mapa_progress_staff_only: progress is assessed by the tutor';
    elsif new.student_id is distinct from old.student_id then
      raise exception 'mapa_goal_identity_immutable';
    end if;
  end if;
  return new;
end
$$;
create trigger mapa_goals_student_guard before insert or update on public.mapa_goals
  for each row execute function app.mapa_goals_student_guard();

-- ── Tutor-issued session codes (E9-04) ────────────────────────────────────────────────
-- In tutor time the tutor issues each student a one-time code shown on the tutor's own
-- screen. No password, no personal e-mail. Only the HMAC digest is stored; the code lives
-- 20 minutes (30 at most) and is spent once. Redemption runs as the system (sign-in).
create table public.student_class_codes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  issued_by uuid not null references public.staff (id),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  revoked_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '30 minutes')
);
create index student_class_codes_student_idx on public.student_class_codes (student_id, created_at desc);

-- Global Secondary students with an enabled account in sections the actor tutors.
create function app.my_tutored_author_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select st.id from public.students st
    join public.sections s on s.id = st.section_id
    join public.student_accounts sa on sa.student_id = st.id and sa.disabled_at is null
   where app.is_staff() and s.tutor_staff_id = auth.uid()
     and s.stage = 'global_secondary' and st.active
$$;

-- Students of sections the actor tutors (tutor only, not assigned teachers).
create function app.my_tutored_student_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select st.id from public.students st
    join public.sections s on s.id = st.section_id
   where app.is_staff() and s.tutor_staff_id = auth.uid()
$$;

alter table public.student_class_codes enable row level security;
alter table public.student_class_codes force row level security;
revoke all on public.student_class_codes from anon, authenticated, public;
grant all on public.student_class_codes to service_role;
-- The digest is never readable by a signed-in person.
grant select (id, student_id, issued_by, created_at, expires_at, consumed_at, revoked_at)
  on public.student_class_codes to authenticated;
grant insert on public.student_class_codes to authenticated;
grant update (revoked_at) on public.student_class_codes to authenticated;
create policy student_class_codes_select on public.student_class_codes for select to authenticated
  using (student_id in (select app.my_tutored_author_ids()));
create policy student_class_codes_insert on public.student_class_codes for insert to authenticated
  with check (issued_by = auth.uid() and student_id in (select app.my_tutored_author_ids())
              and consumed_at is null and revoked_at is null);
create policy student_class_codes_revoke on public.student_class_codes for update to authenticated
  using (student_id in (select app.my_tutored_author_ids()))
  with check (student_id in (select app.my_tutored_author_ids()));

-- ── "Hablar con mi tutor" (E9 safeguarding) ───────────────────────────────────────────
-- A request to talk, nothing else: no text, no reason. The tutor sees it and answers in
-- person. One open request per student.
create table public.student_talk_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  seen_by uuid references public.staff (id),
  check ((seen_at is null) = (seen_by is null))
);
create unique index student_talk_requests_open_idx
  on public.student_talk_requests (student_id) where seen_at is null;

alter table public.student_talk_requests enable row level security;
alter table public.student_talk_requests force row level security;
revoke all on public.student_talk_requests from anon, authenticated, public;
grant all on public.student_talk_requests to service_role;
grant select, insert on public.student_talk_requests to authenticated;
grant update (seen_at, seen_by) on public.student_talk_requests to authenticated;
create policy student_talk_requests_select on public.student_talk_requests for select to authenticated
  using ((app.is_student() and student_id = auth.uid())
         or student_id in (select app.my_tutored_student_ids()));
create policy student_talk_requests_insert on public.student_talk_requests for insert to authenticated
  with check (app.is_student() and student_id = auth.uid() and seen_at is null and seen_by is null);
create policy student_talk_requests_seen on public.student_talk_requests for update to authenticated
  using (student_id in (select app.my_tutored_student_ids()))
  with check (seen_by = auth.uid());

revoke all on function app.student_submissions_guard() from public;
revoke all on function app.student_week_progress() from public;
revoke all on function app.mapa_goals_student_guard() from public;
revoke all on function app.my_tutored_author_ids() from public;
revoke all on function app.my_tutored_student_ids() from public;
grant execute on function app.student_week_progress() to authenticated, service_role;
grant execute on function app.my_tutored_author_ids() to authenticated, service_role;
grant execute on function app.my_tutored_student_ids() to authenticated, service_role;
