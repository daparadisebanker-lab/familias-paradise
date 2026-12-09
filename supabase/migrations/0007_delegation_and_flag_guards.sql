-- 0007 · Security review fixes for the foundation policies (0002, 0006).
--
-- 1. approval_delegations: the update policy (granted_by = self) let the granter rewrite
--    any column. A tutor could grant their own section to the coordinator, then point the
--    row at another section and at themselves, and so read (and approve) every window,
--    capture and reply of a section that is not theirs. Now only the revocation (and the
--    re-grant of a revoked row, under the same rules as a new grant) may change.
-- 2. window_flags: the update policy checked the section only on the old row, so a flag
--    could be moved onto a window of another section (blocking its approval). The new row
--    must belong to the caller's sections too.

create function app.approval_delegations_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (new.section_id, new.week_id, new.delegate_staff_id, new.granted_by)
     is distinct from (old.section_id, old.week_id, old.delegate_staff_id, old.granted_by) then
    raise exception 'delegation_immutable: only the revocation may change';
  end if;
  -- Re-granting a revoked delegation is a new grant: same checks as the insert policy.
  if old.revoked_at is not null and new.revoked_at is null
     and current_setting('role', true) is distinct from 'service_role' then
    if not exists (select 1 from public.staff d
                    where d.id = new.delegate_staff_id and d.role = 'coordinator' and d.active) then
      raise exception 'permission denied: approval is delegated only to an active coordinator';
    end if;
    if not (app.has_staff_role('coordinator', 'admin')
            or exists (select 1 from public.sections s
                        where s.id = new.section_id and s.tutor_staff_id = auth.uid())) then
      raise exception 'permission denied: not the tutor of this section';
    end if;
  end if;
  return new;
end
$$;
create trigger approval_delegations_guard before update on public.approval_delegations
  for each row execute function app.approval_delegations_guard();
revoke all on function app.approval_delegations_guard() from public;

alter policy window_flags_update on public.window_flags
  with check (
    window_id in (select w.id from public.windows w
                  where w.student_id in (select app.my_section_student_ids()))
    and (resolved_by is null or resolved_by = auth.uid())
  );
