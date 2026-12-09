-- 0601 · Security review fix for the family thread (0600).
--
-- A thread pattern is free text a family reads. 0600 let any staff member of the section
-- (a specialist teacher, a delegate) approve it, or insert it already approved, in their
-- own name: one person could publish to a family without the tutor. Like a window, it
-- now reaches the family only with the approval of the section's tutor or of the
-- coordinator holding an active delegation for that section.

create function app.thread_patterns_approver_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'aprobado'
     and (tg_op = 'INSERT' or old.status is distinct from 'aprobado')
     and current_setting('role', true) is distinct from 'service_role'
     and not exists (
       select 1 from public.students st
         join public.sections s on s.id = st.section_id
        where st.id = new.student_id
          and (s.tutor_staff_id = auth.uid()
               or exists (select 1 from public.approval_delegations d
                           where d.section_id = s.id and d.delegate_staff_id = auth.uid()
                             and d.revoked_at is null))) then
    raise exception 'permission denied: only the tutor (or delegate) approves a pattern';
  end if;
  return new;
end
$$;
create trigger thread_patterns_approver_guard before insert or update on public.thread_patterns
  for each row execute function app.thread_patterns_approver_guard();
revoke all on function app.thread_patterns_approver_guard() from public;
