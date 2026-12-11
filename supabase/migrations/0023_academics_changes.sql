-- 0023 · The change feed (v2 §6 reads it): what changed, never what it says.
--
-- One row per write that a screen may want to show at once: attendance, evidence, bimester
-- results, school dates and notices, a window's state (approval, delivery) and a family's
-- reply. Rows hold only a kind, the id of the changed record, the student and section it
-- concerns and a time: never content. Triggers write them, inside the writing transaction,
-- so a write and its change commit together.
--
-- A client polls `changesSince(cursor)` (src/lib/live/changes.ts, GET /api/cambios) twice a
-- second and refetches through the normal loaders. No LISTEN/NOTIFY and no held
-- connection: it works on Vercel functions over a transaction-mode pooler and on PGlite.
--
-- Who reads a change: exactly who may read the changed row. The policy asks the changed
-- record's own table (whose RLS applies), so a family sees its child's changes, a tutor
-- their section's, and nobody else's. Leadership reads none (counts only, elsewhere).

create table public.changes (
  id bigint generated always as identity primary key,
  -- clock_timestamp(): the moment of the write itself, not the start of its transaction.
  occurred_at timestamptz not null default clock_timestamp(),
  kind text not null check (kind in (
    'asistencia',         -- attendance (entity: attendance.id)
    'evidencia',          -- learning_evidence.id
    'resultado',          -- learning_results.id
    'evento',             -- school_events.id (added or withdrawn)
    'ventana_estado',     -- windows.id, any change of state (staff of the section only)
    'ventana_aprobada',   -- approvals.id
    'ventana_entregada',  -- windows.id, delivered to the family
    'respuesta'           -- replies.id
  )),
  entity_id uuid not null,
  student_id uuid,
  section_id uuid
);
create index changes_occurred_idx on public.changes (occurred_at);
create trigger changes_append_only before update or delete on public.changes
  for each row execute function app.forbid_mutation();

-- The writers below are trigger functions only: Postgres refuses to call a trigger function
-- directly, so no signed-in role can write a change of its own, even after the blanket
-- "grant execute on all functions in schema app" of later migrations (0100). There is no
-- callable writer on purpose.

-- The highest id written so far. A poller's cursor moves to it, so rows the caller may not
-- read are scanned once, not on every poll. It reveals a count, never a row.
create function app.changes_high_water() returns bigint
language sql stable security definer set search_path = ''
as $$ select coalesce(max(id), 0) from public.changes $$;
revoke all on function app.changes_high_water() from public;
grant execute on function app.changes_high_water() to authenticated, service_role;

-- ── Writers ──────────────────────────────────────────────────────────────────────────
create function app.changes_on_record() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.changes (kind, entity_id, student_id, section_id)
    values (tg_argv[0], new.id, new.student_id, (select st.section_id from public.students st where st.id = new.student_id));
  return null;
end
$$;

create trigger attendance_change after insert or update on public.attendance
  for each row execute function app.changes_on_record('asistencia');
create trigger learning_evidence_change after insert on public.learning_evidence
  for each row execute function app.changes_on_record('evidencia');
create trigger learning_results_change after insert or update on public.learning_results
  for each row execute function app.changes_on_record('resultado');

create function app.changes_on_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.changes (kind, entity_id, student_id, section_id)
  values ('evento', new.id, null, new.audience_section_id);
  return null;
end
$$;
create trigger school_events_change after insert or update on public.school_events
  for each row execute function app.changes_on_event();

create function app.changes_on_window() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.changes (kind, entity_id, student_id, section_id)
      values ('ventana_estado', new.id, new.student_id, (select st.section_id from public.students st where st.id = new.student_id));
  end if;
  if new.status = 'entregado' and (tg_op = 'INSERT' or old.status is distinct from 'entregado') then
    insert into public.changes (kind, entity_id, student_id, section_id)
      values ('ventana_entregada', new.id, new.student_id, (select st.section_id from public.students st where st.id = new.student_id));
  end if;
  return null;
end
$$;
create trigger windows_change after insert or update on public.windows
  for each row execute function app.changes_on_window();

create function app.changes_on_window_child() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_student uuid := (select w.student_id from public.windows w where w.id = new.window_id);
begin
  insert into public.changes (kind, entity_id, student_id, section_id)
  values (tg_argv[0], new.id, v_student,
          (select st.section_id from public.students st where st.id = v_student));
  return null;
end
$$;
create trigger approvals_change after insert on public.approvals
  for each row execute function app.changes_on_window_child('ventana_aprobada');
create trigger replies_change after insert on public.replies
  for each row execute function app.changes_on_window_child('respuesta');

-- ── RLS: a change is visible to whoever may read the changed row ──────────────────────
alter table public.changes enable row level security;
alter table public.changes force row level security;
revoke all on public.changes from anon, authenticated, public;
grant all on public.changes to service_role;
grant select on public.changes to authenticated;

create policy changes_select on public.changes for select to authenticated using (
  case kind
    when 'asistencia' then exists (select 1 from public.attendance x where x.id = entity_id)
    when 'evidencia' then exists (select 1 from public.learning_evidence x where x.id = entity_id)
    when 'resultado' then exists (select 1 from public.learning_results x where x.id = entity_id)
    when 'evento' then exists (select 1 from public.school_events x where x.id = entity_id)
    -- Drafts and approvals are the section's work: never the family's.
    when 'ventana_estado' then student_id in (select app.my_section_student_ids())
    when 'ventana_aprobada' then exists (select 1 from public.approvals x where x.id = entity_id)
    when 'ventana_entregada' then exists (select 1 from public.windows x where x.id = entity_id)
    when 'respuesta' then exists (select 1 from public.replies x where x.id = entity_id)
    else false
  end
);

-- ── One schema whichever order the migrations run in ─────────────────────────────────
-- 0020–0023 sort before 0100–0800. On a fresh database they run first, and the blanket
-- "revoke all on all functions in schema app from public; grant execute … to
-- authenticated, service_role" at the end of 0100 reaches their functions; on the hosted
-- demo they run after 0800 (db:hosted applies what is not recorded yet, in name order) and
-- nothing would. Revoked and granted here, function by function (a blanket grant here would
-- undo 0101's revoke in that order), so both orders end in the same schema. The trigger
-- functions cannot be called directly, only fired; the two read functions are RLS-safe.
revoke all on function app.section_grade(text) from public;
revoke all on function app.attendance_guard() from public;
revoke all on function app.learning_record_guard() from public;
revoke all on function app.learning_evidence_statement_guard() from public;
revoke all on function app.school_events_guard() from public;
revoke all on function app.my_family_scopes() from public;
revoke all on function app.changes_on_record() from public;
revoke all on function app.changes_on_event() from public;
revoke all on function app.changes_on_window() from public;
revoke all on function app.changes_on_window_child() from public;
grant execute on function
  app.section_grade(text),
  app.attendance_guard(),
  app.learning_record_guard(),
  app.learning_evidence_statement_guard(),
  app.school_events_guard(),
  app.my_family_scopes(),
  app.changes_on_record(),
  app.changes_on_event(),
  app.changes_on_window(),
  app.changes_on_window_child()
  to authenticated, service_role;
