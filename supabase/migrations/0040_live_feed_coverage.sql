-- 0040 · The change feed covers every step of the two-screen demo (v2 §6).
--
-- 0023 records attendance, evidence, results, school dates, a window's state, approval and
-- delivery, and a family's reply. What both screens also need, added here with the same
-- rule (a change is readable exactly when its row is; never content):
--
--   respuesta          also when a tutor acknowledges a reply (the inbox in another window)
--   conversacion       a family asks to talk on a hard week, or accepts the proposal; and
--                      its acknowledgement (conversation_requests.id) — the tutor's inbox
--   ventana_retirada   a delivered Momento is withdrawn (windows.id): the family's copy
--                      disappears. Readable by the families of the child and the section's
--                      staff (the row itself is no longer readable to the family, so the
--                      rule names the child, as 'ventana_estado' does for staff)
--   ascend             a Paradise Ascend record (ascend_records.id)
--   hilo               a thread pattern proposed, approved or withdrawn (thread_patterns.id)
--   demo               the live demo was reset, its clock moved or its student changed
--                      (0041). Written only by the demo functions, which refuse to run on a
--                      database without the fictional seed; carries no content (the
--                      student's id), and is readable by anyone signed in so that both views
--                      refresh.

alter table public.changes drop constraint changes_kind_check;
alter table public.changes add constraint changes_kind_check check (kind in (
  'asistencia', 'evidencia', 'resultado', 'evento',
  'ventana_estado', 'ventana_aprobada', 'ventana_entregada', 'respuesta',
  'conversacion', 'ventana_retirada', 'ascend', 'hilo', 'demo'
));

-- ── Writers (trigger functions only, as in 0023) ──────────────────────────────────────
-- A reply's acknowledgement (only acknowledged_* may change: replies_guard).
create trigger replies_ack_change after update on public.replies
  for each row when (old.acknowledged_at is distinct from new.acknowledged_at)
  execute function app.changes_on_window_child('respuesta');

create function app.changes_on_student_row() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.changes (kind, entity_id, student_id, section_id)
    values (tg_argv[0], new.id, new.student_id,
            (select st.section_id from public.students st where st.id = new.student_id));
  return null;
end
$$;
create trigger ascend_records_change after insert on public.ascend_records
  for each row execute function app.changes_on_student_row('ascend');
-- conversation_requests and thread_patterns are created by 0600, which sorts after this
-- file: their triggers are in 0602_live_feed_family.sql (ARCHITECTURE.md §4, ordering).

-- Whether the caller may read a row of a table created by a later migration (0600). A
-- policy's SQL is resolved when it is created; this body is resolved when it runs.
-- Security invoker: the table's own RLS decides, exactly as `exists (…)` would.
create function app.change_row_visible(p_table text, p_id uuid) returns boolean
language plpgsql stable set search_path = ''
as $$
declare
  v boolean;
begin
  if p_table not in ('conversation_requests', 'thread_patterns')
     or to_regclass('public.' || p_table) is null then
    return false;
  end if;
  execute format('select exists (select 1 from public.%I x where x.id = $1)', p_table)
    into v using p_id;
  return v;
end
$$;

-- A delivered window leaves the family's hands (withdrawn, discarded after delivery).
create function app.changes_on_window_withdrawn() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status in ('entregado', 'abierto', 'respondido')
     and (new.status not in ('entregado', 'abierto', 'respondido')
          or new.withdrawn_reason is distinct from old.withdrawn_reason) then
    insert into public.changes (kind, entity_id, student_id, section_id)
      values ('ventana_retirada', new.id, new.student_id,
              (select st.section_id from public.students st where st.id = new.student_id));
  end if;
  return null;
end
$$;
create trigger windows_withdrawn_change after update on public.windows
  for each row execute function app.changes_on_window_withdrawn();

-- ── RLS: the same rule, extended ──────────────────────────────────────────────────────
drop policy changes_select on public.changes;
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
    when 'conversacion' then app.change_row_visible('conversation_requests', entity_id)
    when 'ventana_retirada' then student_id in (select app.my_student_ids())
                              or student_id in (select app.my_section_student_ids())
    when 'ascend' then exists (select 1 from public.ascend_records x where x.id = entity_id)
    when 'hilo' then app.change_row_visible('thread_patterns', entity_id)
    when 'demo' then true
    else false
  end
);

-- Same treatment as 0023: these sort before 0100's blanket revoke/grant on a fresh
-- database and after it on the hosted demo; grant function by function so both orders end
-- in the same schema. Trigger functions cannot be called directly, only fired.
revoke all on function app.changes_on_student_row() from public;
revoke all on function app.changes_on_window_withdrawn() from public;
revoke all on function app.change_row_visible(text, uuid) from public;
grant execute on function app.changes_on_student_row(), app.changes_on_window_withdrawn(),
  app.change_row_visible(text, uuid) to authenticated, service_role;
