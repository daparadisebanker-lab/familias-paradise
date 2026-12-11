-- 0041 · The two-screen live demo (v2 §6): one shared state for both views and devices.
--
-- `demo_live` holds, in one row, what both views of the live demo must agree on: the student
-- the script is about, the demo clock (an anchor in demo time and the real instant it was
-- set, so the clock runs forward from there on every server instance), and when the script
-- last started (a reset). The app reads and writes it only in demo mode (FAMILIAS_DEMO=1;
-- src/lib/demo). In the database, every writer refuses unless the caller is the system
-- (service_role, no claims) AND the database holds the fictional seed (`public.demo_seed`
-- has its row: production never does). Nothing here is reachable from a family or a staff
-- session except two readers that return a clock and a few booleans about the demo student.
--
--   public.demo_live_clock()          anchor and set_at, or no row (anon and authenticated:
--                                  the clock is read before the session is resolved)
--   app.demo_live_state()          the script's progress (booleans and a status; no content)
--   app.demo_live_set(…)           choose the student and/or move the clock (system only)
--   app.demo_live_reset(…)         return the student and their section to the start of the
--                                  script (system only; audited)

create table public.demo_live (
  id boolean primary key default true check (id),
  student_id uuid references public.students (id),
  -- Demo time at the moment the clock was set, and the real instant it was set.
  clock_anchor timestamptz,
  clock_set_at timestamptz,
  -- Real time of the last reset: the script's steps count changes written after it.
  started_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((clock_anchor is null) = (clock_set_at is null))
);
alter table public.demo_live enable row level security;
alter table public.demo_live force row level security;
revoke all on public.demo_live from public, anon, authenticated;
grant all on public.demo_live to service_role;

-- ── The gate every writer passes ──────────────────────────────────────────────────────
-- current_setting('role') is the role chosen with SET ROLE, unchanged by SECURITY DEFINER
-- (0005, app.audit). asSystem sets it to service_role with empty claims; withActor sets
-- authenticated or anon with claims. Both conditions are needed: 0100's blanket "grant
-- execute on all functions in schema app to authenticated" runs after this file on a fresh
-- database, so the grant alone cannot keep a signed-in role out.
create function app.demo_live_assert_system() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if current_setting('role', true) is distinct from 'service_role'
     or coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ? 'sub' then
    raise exception 'demo_live_system_only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.demo_seed) then
    raise exception 'demo_live_requires_demo_seed';
  end if;
end
$$;

-- ── Readers ───────────────────────────────────────────────────────────────────────────
-- The one function the anon role may call (it has no usage on schema app): every request
-- reads the demo clock, signed in or not. Demo time only, and only on a database holding
-- the fictional seed; on any other database it returns no row.
create function public.demo_live_clock()
returns table (clock_anchor timestamptz, clock_set_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select d.clock_anchor, d.clock_set_at from public.demo_live d
   where d.clock_anchor is not null and exists (select 1 from public.demo_seed)
$$;

-- The script's progress for the demo student: which steps have happened since the last
-- reset. Booleans, a window status and ids only; null when there is no live demo.
create function app.demo_live_state() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  d public.demo_live;
  v_section uuid;
  v_now timestamptz;
  v_day date;
  v_week uuid;
  v_status text;
begin
  if not exists (select 1 from public.demo_seed) then return null; end if;
  select * into d from public.demo_live;
  if d.student_id is null then return null; end if;
  select st.section_id into v_section from public.students st where st.id = d.student_id;
  v_now := case when d.clock_anchor is null then null
                else d.clock_anchor + (clock_timestamp() - d.clock_set_at) end;
  v_day := (coalesce(v_now, clock_timestamp()) at time zone 'America/Lima')::date;
  select w.id into v_week from public.weeks w
   where v_day between w.starts_on and w.ends_on + 2 order by w.starts_on desc limit 1;
  select w.status::text into v_status from public.windows w
   where w.student_id = d.student_id and w.week_id = v_week;
  return jsonb_build_object(
    'student_id', d.student_id,
    'section_id', v_section,
    'week_id', v_week,
    'started_at', d.started_at,
    'window_status', v_status,
    'asistencia', exists (select 1 from public.changes c where c.kind = 'asistencia'
                           and c.student_id = d.student_id and c.occurred_at >= d.started_at),
    'aprendizaje', exists (select 1 from public.changes c where c.kind in ('evidencia', 'resultado')
                            and c.student_id = d.student_id and c.occurred_at >= d.started_at),
    'evento', exists (select 1 from public.changes c where c.kind = 'evento'
                       and (c.section_id = v_section or c.section_id is null)
                       and c.occurred_at >= d.started_at),
    'respuesta', exists (select 1 from public.changes c where c.kind = 'respuesta'
                          and c.student_id = d.student_id and c.occurred_at >= d.started_at)
  );
end
$$;

-- ── Writers (system only, demo database only) ────────────────────────────────────────
-- Choose the student (null keeps the current one) and/or set the clock (null keeps it).
-- Writes a 'demo' change so every open view refreshes.
create function app.demo_live_set(p_student uuid, p_anchor timestamptz, p_set_at timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_student uuid;
begin
  perform app.demo_live_assert_system();
  if p_anchor is not null and p_set_at is null then
    raise exception 'demo_live_clock_needs_set_at';
  end if;
  insert into public.demo_live (id) values (true) on conflict (id) do nothing;
  update public.demo_live set
    student_id = coalesce(p_student, student_id),
    clock_anchor = coalesce(p_anchor, clock_anchor),
    clock_set_at = case when p_anchor is null then clock_set_at else p_set_at end,
    updated_at = clock_timestamp()
  returning student_id into v_student;
  if v_student is not null then
    insert into public.changes (kind, entity_id, student_id, section_id)
    values ('demo', v_student, v_student,
            (select st.section_id from public.students st where st.id = v_student));
  end if;
end
$$;

-- Return the student and their section to the start of the script, in one transaction:
--   * the student's Momento of the anchor's week back to «sin momento»: its captures,
--     drafts, checks, approvals, deliveries (and the messages, links and fixture outbox
--     rows only they used), review and conversation requests, replies and a Global
--     Secondary submission are removed;
--   * the section's attendance from the anchor's day on, and the section's evidence,
--     bimester II–IV results and notices recorded at or after the anchor (demo time);
--   * the student's replies written since the previous start (any week);
--   * the delivery job's runs since the previous start, so «Adelantar» can run again;
--   * the clock goes back to the anchor; started_at moves to now.
-- Seed rows are recorded before the anchor (the seed leaves "today" open), so they stay.
-- A bimester I result corrected during the demo keeps its new value (documented in
-- docs/RUN_OF_SHOW.md: the script enters evidence).
--
-- The append-only and state-machine triggers are disabled for this transaction only (as
-- the hosted reseed does for TRUNCATE, src/seed/reseed.ts) and enabled again before it
-- ends; a 'demo' change is written so both views refresh. Owner rights are needed for
-- ALTER TABLE, hence SECURITY DEFINER behind app.demo_live_assert_system().
create function app.demo_live_reset(p_student uuid, p_anchor timestamptz, p_set_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_section uuid;
  v_stage public.stage;
  v_day date := (p_anchor at time zone 'America/Lima')::date;
  v_week uuid;
  v_window uuid;
  v_since timestamptz;
  v_messages uuid[];
  v_links uuid[];
  v_keys text[];
  n_attendance int; n_evidence int; n_results int; n_events int; n_replies int;
  t text;
  v_tables text[] := array[
    'windows', 'window_behind', 'approvals', 'deliveries', 'delivery_messages', 'replies',
    'reply_reminders', 'review_requests', 'conversation_requests', 'psychology_referrals',
    'student_submissions', 'attendance', 'learning_evidence', 'learning_results',
    'school_events', 'captures', 'draft_runs', 'window_flags'];
begin
  perform app.demo_live_assert_system();
  select st.section_id, s.stage into v_section, v_stage
    from public.students st join public.sections s on s.id = st.section_id
   where st.id = p_student and st.active;
  if v_section is null then raise exception 'demo_live_unknown_student'; end if;
  select w.id into v_week from public.weeks w
   where v_day between w.starts_on and w.ends_on and not w.is_holiday;
  if v_week is null then raise exception 'demo_live_anchor_not_in_school_week'; end if;
  select coalesce((select started_at from public.demo_live),
                  (select seeded_at from public.demo_seed)) into v_since;

  foreach t in array v_tables loop
    execute format('alter table public.%I disable trigger user', t);
  end loop;

  -- The student's Momento of the week, and everything hanging off it.
  select id into v_window from public.windows where student_id = p_student and week_id = v_week;
  if v_window is not null then
    select array_agg(distinct d.message_id) filter (where d.message_id is not null)
      into v_messages from public.deliveries d where d.window_id = v_window;
    delete from public.deliveries where window_id = v_window;
    -- Messages (and their links and outbox rows) that carried nothing else.
    select array_agg(m.id), array_agg(m.access_link_id) filter (where m.access_link_id is not null),
           array_agg(m.idempotency_key)
      into v_messages, v_links, v_keys
      from public.delivery_messages m
     where m.id = any(coalesce(v_messages, '{}'))
       and not exists (select 1 from public.deliveries d where d.message_id = m.id);
    delete from public.delivery_messages where id = any(coalesce(v_messages, '{}'));
    delete from public.outbox where idempotency_key = any(coalesce(v_keys, '{}'));
    delete from public.reply_reminders r using public.replies p
     where r.reply_id = p.id and p.window_id = v_window;
    delete from public.replies where window_id = v_window;
    delete from public.conversation_requests where window_id = v_window;
    delete from public.psychology_referrals where window_id = v_window;
    delete from public.review_requests where window_id = v_window;
    delete from public.approvals where window_id = v_window;
    delete from public.window_flags where window_id = v_window;
    delete from public.window_behind where window_id = v_window;
    delete from public.draft_runs where window_id = v_window;
    delete from public.access_links where window_id = v_window or id = any(coalesce(v_links, '{}'));
    update public.student_submissions set window_id = null where window_id = v_window;
    update public.windows set
      status = 'sin_momento',
      stage_variant = v_stage::text::public.stage_variant,
      drafted_by = null, capture_id = null, moment = null, context_line = null,
      child_words = null, child_agreed_to_share = false, child_audio_path = null,
      child_audio_seconds = null, photo_path = null, photo_alt = null, drawing_path = null,
      drawing_alt = null, question = null, question_guidance = null, tutor_line = null,
      ruta_practice_id = null, pdp_question = null, author_staff_id = null,
      observed_on = null, scheduled_for = null, delivered_at = null, opened_at = null,
      withdrawn_reason = null, updated_at = clock_timestamp()
     where id = v_window;
  else
    insert into public.windows (student_id, week_id, stage_variant, status)
    values (p_student, v_week, v_stage::text::public.stage_variant, 'sin_momento')
    returning id into v_window;
  end if;
  delete from public.student_submissions where student_id = p_student and week_id = v_week;
  delete from public.captures where student_id = p_student and week_id = v_week;

  -- The section's records written from the anchor on (demo time; the seed's are earlier).
  delete from public.attendance a using public.students st
   where st.id = a.student_id and st.section_id = v_section and a.day >= v_day;
  get diagnostics n_attendance = row_count;
  delete from public.learning_evidence e using public.students st
   where st.id = e.student_id and st.section_id = v_section and e.recorded_at >= p_anchor;
  get diagnostics n_evidence = row_count;
  delete from public.learning_results r using public.students st
   where st.id = r.student_id and st.section_id = v_section and r.recorded_at >= p_anchor
     and r.bimester >= 2;
  get diagnostics n_results = row_count;
  delete from public.school_events
   where audience_section_id = v_section and created_by is not null and created_at >= p_anchor;
  get diagnostics n_events = row_count;

  -- The student's replies since the previous start, on any of their Momentos.
  delete from public.reply_reminders r using public.replies p, public.windows w
   where r.reply_id = p.id and w.id = p.window_id and w.student_id = p_student
     and p.id in (select c.entity_id from public.changes c
                   where c.kind = 'respuesta' and c.student_id = p_student and c.occurred_at >= v_since);
  delete from public.replies p using public.windows w
   where w.id = p.window_id and w.student_id = p_student
     and p.id in (select c.entity_id from public.changes c
                   where c.kind = 'respuesta' and c.student_id = p_student and c.occurred_at >= v_since);
  get diagnostics n_replies = row_count;

  -- The delivery job may run again for the same Friday slot.
  delete from public.job_runs where job = 'entregar-ventanas' and started_at >= v_since;

  foreach t in array v_tables loop
    execute format('alter table public.%I enable trigger user', t);
  end loop;

  insert into public.demo_live (id) values (true) on conflict (id) do nothing;
  update public.demo_live set student_id = p_student, clock_anchor = p_anchor,
         clock_set_at = p_set_at, started_at = clock_timestamp(), updated_at = clock_timestamp();
  insert into public.changes (kind, entity_id, student_id, section_id)
  values ('demo', p_student, p_student, v_section);
  perform app.audit('demo.live.reset', 'students', p_student, jsonb_build_object(
    'attendance', n_attendance, 'evidence', n_evidence, 'results', n_results,
    'events', n_events, 'replies', n_replies));
  return jsonb_build_object('window_id', v_window, 'attendance', n_attendance,
    'evidence', n_evidence, 'results', n_results, 'events', n_events, 'replies', n_replies);
end
$$;

-- Grants, function by function (see 0023 on migration order). The writers also check the
-- caller inside (app.demo_live_assert_system), because 0100 grants every app function to
-- authenticated on a fresh database.
revoke all on function app.demo_live_assert_system() from public;
revoke all on function public.demo_live_clock() from public;
revoke all on function app.demo_live_state() from public;
revoke all on function app.demo_live_set(uuid, timestamptz, timestamptz) from public;
revoke all on function app.demo_live_reset(uuid, timestamptz, timestamptz) from public;
grant execute on function public.demo_live_clock() to anon, authenticated, service_role;
grant execute on function app.demo_live_state() to authenticated, service_role;
grant execute on function app.demo_live_assert_system(),
  app.demo_live_set(uuid, timestamptz, timestamptz),
  app.demo_live_reset(uuid, timestamptz, timestamptz) to service_role;
