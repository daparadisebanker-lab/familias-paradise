-- 1003 · The change feed hears of announcements, conversations and timetables.
-- Same rule as 0023: a change is readable only by whoever may read the row behind it, and
-- carries ids and a time, never content.

alter table public.changes drop constraint changes_kind_check;
alter table public.changes add constraint changes_kind_check check (kind in (
  'asistencia', 'evidencia', 'resultado', 'evento',
  'ventana_estado', 'ventana_aprobada', 'ventana_entregada', 'respuesta',
  'conversacion', 'ventana_retirada', 'ascend', 'hilo', 'demo',
  'comunicado', 'comunicado_interno', 'mensaje', 'caso', 'horario'
));

-- `comunicado`: families' pages change (approved, or no longer approved).
-- `comunicado_interno`: the work before that (sent for approval, sent back).
create function app.changes_on_announcement() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    insert into public.changes (kind, entity_id)
      values (case when 'aprobado' in (new.status, old.status) then 'comunicado'
                   else 'comunicado_interno' end, new.id);
  end if;
  return null;
end
$$;
create trigger announcements_change after update on public.announcements
  for each row execute function app.changes_on_announcement();

create function app.changes_on_conversation() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_conversation uuid;
  v_student uuid;
begin
  v_conversation := case when tg_table_name = 'conversations' then new.id
                         else (to_jsonb(new) ->> 'conversation_id')::uuid end;
  select c.student_id into v_student from public.conversations c where c.id = v_conversation;
  insert into public.changes (kind, entity_id, student_id, section_id)
    values (tg_argv[0], new.id, v_student,
            (select st.section_id from public.students st where st.id = v_student));
  return null;
end
$$;
create trigger conversation_messages_change after insert on public.conversation_messages
  for each row execute function app.changes_on_conversation('mensaje');
create trigger conversations_closed_change after update on public.conversations
  for each row when (old.status is distinct from new.status)
  execute function app.changes_on_conversation('caso');

create function app.changes_on_conversation_member() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.changes (kind, entity_id, student_id, section_id)
    select 'caso', c.id, c.student_id, st.section_id
      from public.conversations c join public.students st on st.id = c.student_id
     where c.id = new.conversation_id;
  return null;
end
$$;
create trigger conversation_members_change after insert or update on public.conversation_members
  for each row execute function app.changes_on_conversation_member();

create function app.changes_on_timetable() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.changes (kind, entity_id, section_id) values ('horario', new.id, new.section_id);
  return null;
end
$$;
create trigger timetables_change after update on public.timetables
  for each row when (old.status is distinct from new.status)
  execute function app.changes_on_timetable();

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
    when 'comunicado' then app.has_staff_role('coordinator', 'leadership', 'admin')
                        or app.announcement_concerns_me(entity_id)
    when 'comunicado_interno' then app.has_staff_role('coordinator', 'leadership', 'admin')
    -- An internal note's row is invisible to the family, so its change is too.
    when 'mensaje' then exists (select 1 from public.conversation_messages x where x.id = entity_id)
    when 'caso' then exists (select 1 from public.conversations x where x.id = entity_id)
    when 'horario' then exists (select 1 from public.timetables x where x.id = entity_id)
    when 'demo' then true
    else false
  end
);

revoke all on function app.changes_on_announcement() from public;
revoke all on function app.changes_on_conversation() from public;
revoke all on function app.changes_on_conversation_member() from public;
revoke all on function app.changes_on_timetable() from public;
grant execute on function app.changes_on_announcement(), app.changes_on_conversation(),
  app.changes_on_conversation_member(), app.changes_on_timetable() to authenticated, service_role;
