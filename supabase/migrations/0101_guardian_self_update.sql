-- 0101 · Security review fixes for account and admin (0100).
--
-- 1. guardians: the guardians_update policy lets a guardian update their own row, any
--    column. external_ref is the key the roster import matches on, so a guardian who set
--    it to the reference of another family's adult would receive that adult's contacts and
--    child links at the next import (pending office review, but under the attacker's
--    existing session). A guardian may change only how the school addresses them.
-- 2. app.guardian_has_data_consent is system only (0100 revoked it), but the blanket
--    "grant execute on all functions in schema app" at the end of 0100 granted it back to
--    every signed-in role: a yes/no oracle on any guardian–child pair. Revoke it again.

create function app.guardians_self_update_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if app.is_guardian()
     and (new.id, new.full_name, new.external_ref, new.created_at)
         is distinct from (old.id, old.full_name, old.external_ref, old.created_at) then
    raise exception 'permission denied: a guardian may change only the preferred name';
  end if;
  return new;
end
$$;
create trigger guardians_self_update_guard before update on public.guardians
  for each row execute function app.guardians_self_update_guard();
revoke all on function app.guardians_self_update_guard() from public;

revoke all on function app.guardian_has_data_consent(uuid, uuid) from public, anon, authenticated;
grant execute on function app.guardian_has_data_consent(uuid, uuid) to service_role;
