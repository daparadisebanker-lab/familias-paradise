-- 0602 · The change feed (0040) for the two tables of the family window area (0600).
--
-- Here and not in 0040 because a migration never depends on a later number (ARCHITECTURE.md
-- §4): conversation_requests and thread_patterns are created by 0600. The kinds, the writer
-- app.changes_on_student_row() and the read rule (app.change_row_visible) are in 0040.
--
--   conversacion   a family asks to talk on a hard week or accepts the proposal; the tutor
--                  acknowledges it (the tutor's inbox, the family's confirmation)
--   hilo           a thread pattern proposed, approved or withdrawn (the family's El hilo)

create trigger conversation_requests_change after insert or update on public.conversation_requests
  for each row execute function app.changes_on_student_row('conversacion');
create trigger thread_patterns_change after insert or update on public.thread_patterns
  for each row execute function app.changes_on_student_row('hilo');

-- ── One schema whichever order the migrations run in (see 0023) ──────────────────────
-- 0041 grants its three writers to service_role only, but it sorts before 0100: on a fresh
-- database 0100's blanket "grant execute on all functions in schema app to authenticated"
-- reaches them, on the hosted demo (0041 applied after 0800) it does not. This file sorts
-- after 0100 in both orders, so the revoke here leaves the same grants either way. The
-- writers keep their own check (app.demo_live_assert_system) as the second wall.
revoke execute on function app.demo_live_assert_system(),
  app.demo_live_set(uuid, timestamptz, timestamptz),
  app.demo_live_reset(uuid, timestamptz, timestamptz) from authenticated;
