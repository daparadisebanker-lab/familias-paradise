-- 0100 · Account and admin (E1-03, E1-06…E1-10, E5-07 preferences, E11-09).
--
--   * consent_documents gain a legal status: every text is a versioned placeholder
--     "pendiente de revisión legal" until counsel approves it (L-02).
--   * consent_decisions: append-only history of every answer a guardian gives
--     (granted, declined, withdrawn), per guardian, per child, per text version.
--   * notification_preferences (E5-07): preferred channel and quiet hours, per guardian
--     (the only definition; the delivery job in 0500 reads it).
--   * data_requests: export (self-served, recorded) and deletion requests for the office.
--   * roster_imports (E1-03): dry run, then a transactional apply; payload cleared after.
--   * Link review (E1-06): who revoked a link and why; a rejected link is revoked unverified.
--   * Withdrawal (E1-10): students.withdrawn_at starts the retention clock (D-10).
--   * retention_settings: N days for capture audio, simulation until counsel confirms.
--   * Every admin write to the tables this area owns is audited by trigger.
--   * Media and delivery seams: app.window_media_allowed(), and a delivery needs an active
--     data consent (revocation takes effect immediately).

-- ── Consent texts: legal status ───────────────────────────────────────────────────────
alter table public.consent_documents
  add column legal_status text not null default 'pendiente_revision_legal'
    check (legal_status in ('pendiente_revision_legal', 'aprobado_legal')),
  -- One plain sentence shown above the full text in the consent step.
  add column summary text check (char_length(summary) <= 240),
  add column published_by uuid references public.staff (id);

-- Published texts are never edited: a change is a new version.
create trigger consent_documents_append_only before update or delete on public.consent_documents
  for each row execute function app.forbid_mutation();

-- The version in force for a kind on a given Lima date (the app passes its own clock).
create function app.current_consent_version(p_kind public.consent_kind, p_on date)
returns text
language sql stable security definer set search_path = ''
as $$
  select d.version from public.consent_documents d
   where d.kind = p_kind and d.effective_from is not null and d.effective_from <= p_on
   order by d.effective_from desc, string_to_array(d.version, '.')::int[] desc
   limit 1
$$;

-- ── Consent decisions (history, including declines) ───────────────────────────────────
create table public.consent_decisions (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  kind public.consent_kind not null,
  version text not null,
  decision text not null check (decision in ('otorgado', 'denegado', 'retirado')),
  consent_id uuid references public.consents (id),
  decided_at timestamptz not null default now(),
  foreign key (kind, version) references public.consent_documents (kind, version),
  check ((decision = 'denegado') = (consent_id is null))
);
create index consent_decisions_lookup_idx
  on public.consent_decisions (guardian_id, student_id, kind, decided_at desc);
create trigger consent_decisions_append_only before update or delete on public.consent_decisions
  for each row execute function app.forbid_mutation();

-- Grants and revocations write their own history rows, so the two never drift apart.
create function app.consents_history() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.consent_decisions (guardian_id, student_id, kind, version, decision, consent_id, decided_at)
    values (new.guardian_id, new.student_id, new.kind, new.version, 'otorgado', new.id, new.granted_at);
  elsif old.revoked_at is null and new.revoked_at is not null then
    insert into public.consent_decisions (guardian_id, student_id, kind, version, decision, consent_id, decided_at)
    values (new.guardian_id, new.student_id, new.kind, new.version, 'retirado', new.id, new.revoked_at);
  end if;
  return null;
end
$$;
create trigger consents_history after insert or update on public.consents
  for each row execute function app.consents_history();

-- Backfill the history for consents that existed before this migration.
insert into public.consent_decisions (guardian_id, student_id, kind, version, decision, consent_id, decided_at)
select c.guardian_id, c.student_id, c.kind, c.version, 'otorgado', c.id, c.granted_at from public.consents c;
insert into public.consent_decisions (guardian_id, student_id, kind, version, decision, consent_id, decided_at)
select c.guardian_id, c.student_id, c.kind, c.version, 'retirado', c.id, c.revoked_at
  from public.consents c where c.revoked_at is not null;

-- ── Notification preferences (E5-07) ──────────────────────────────────────────────────
-- The one owner of this table (0500 reads it; it does not create it). Written by the guardian
-- from /cuenta, read by the delivery job under asSystem.
--   preferred_channel: null = WhatsApp when the guardian can be reached there, otherwise e-mail.
--   quiet_start/quiet_end: Lima wall-clock; both null = the default quiet hours (21:00–07:00,
--   DELIVERY_POLICY.quietDefault). A message due inside quiet hours waits until they end.
create table public.notification_preferences (
  guardian_id uuid primary key references public.guardians (id) on delete cascade,
  preferred_channel public.channel,
  quiet_start time,
  quiet_end time,
  updated_at timestamptz not null default now(),
  check ((quiet_start is null) = (quiet_end is null)),
  check (quiet_start is null or quiet_start <> quiet_end)
);
create trigger notification_preferences_touch before update on public.notification_preferences
  for each row execute function app.touch_updated_at();

-- ── Data requests (export recorded, deletion for the office) ──────────────────────────
create table public.data_requests (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians (id),
  kind text not null check (kind in ('exportacion', 'eliminacion')),
  status text not null default 'pendiente'
    check (status in ('pendiente', 'en_proceso', 'atendida', 'rechazada')),
  -- Null: everything about the guardian and their children.
  student_id uuid references public.students (id),
  guardian_note text check (char_length(guardian_note) <= 500),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.staff (id),
  resolution_note text check (char_length(resolution_note) <= 300),
  check ((status in ('atendida', 'rechazada')) = (resolved_at is not null)),
  check (status <> 'rechazada' or (resolved_by is not null and resolution_note is not null))
);
create index data_requests_status_idx on public.data_requests (status, requested_at);
create unique index data_requests_one_open_deletion_idx on public.data_requests (guardian_id)
  where kind = 'eliminacion' and status in ('pendiente', 'en_proceso');

create function app.data_requests_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'append_only: data requests are resolved, never deleted';
  end if;
  if (new.guardian_id, new.kind, new.student_id, new.guardian_note, new.requested_at)
     is distinct from (old.guardian_id, old.kind, old.student_id, old.guardian_note, old.requested_at) then
    raise exception 'data_request_immutable';
  end if;
  if old.status in ('atendida', 'rechazada') then
    raise exception 'data_request_closed';
  end if;
  return new;
end
$$;
create trigger data_requests_guard before update or delete on public.data_requests
  for each row execute function app.data_requests_guard();

-- ── Roster: stable references for idempotent imports; withdrawal; link review ─────────
alter table public.students
  add column external_ref text unique check (external_ref ~ '^[A-Za-z0-9._-]{1,40}$'),
  add column withdrawn_at timestamptz,
  add constraint students_withdrawn_inactive check (withdrawn_at is null or not active);
alter table public.guardians
  add column external_ref text unique check (external_ref ~ '^[A-Za-z0-9._-]{1,40}$');

alter table public.guardian_students
  add column revoked_by uuid references public.staff (id),
  -- Why the office rejected or ended the link (shown to the office only).
  add column decision_note text check (char_length(decision_note) <= 200);

-- The office's review of a link: the verifier is the person signed in; a revoked link
-- only goes back to pending (never straight to verified).
create function app.guardian_students_review_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if app.is_staff() then
    if new.verified_at is not null and old.verified_at is null
       and new.verified_by_staff_id is distinct from auth.uid() then
      raise exception 'link_verifier_must_be_self';
    end if;
    if new.revoked_at is not null and old.revoked_at is null
       and new.revoked_by is distinct from auth.uid() then
      raise exception 'link_revoker_must_be_self';
    end if;
  end if;
  if old.revoked_at is not null and new.revoked_at is null and new.verified_at is not null then
    raise exception 'link_reopen_needs_review';
  end if;
  if (new.guardian_id, new.student_id) is distinct from (old.guardian_id, old.student_id) then
    raise exception 'link_identity_immutable';
  end if;
  return new;
end
$$;
create trigger guardian_students_review_guard before update on public.guardian_students
  for each row execute function app.guardian_students_review_guard();

-- ── Roster imports (E1-03) ────────────────────────────────────────────────────────────
create table public.roster_imports (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  source text not null default 'csv' check (source in ('csv', 'sieweb')),
  status text not null default 'simulado'
    check (status in ('simulado', 'aplicado', 'descartado', 'fallido')),
  school_year smallint not null check (school_year between 2026 and 2100),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  -- Normalised rows, kept only between the dry run and the apply (then cleared).
  payload jsonb,
  -- Counts and issues by file, row and code. No names, phones or e-mails.
  report jsonb not null default '{}'::jsonb,
  applied_at timestamptz,
  check ((status = 'aplicado') = (applied_at is not null)),
  check (status = 'simulado' or payload is null)
);
create index roster_imports_created_idx on public.roster_imports (created_at desc);

-- ── Retention (D-10, L-04): placeholder policy, simulation until counsel confirms ─────
create table public.retention_settings (
  id boolean primary key default true check (id),
  capture_audio_days smallint not null default 90 check (capture_audio_days between 1 and 3650),
  mode text not null default 'simulacion' check (mode in ('simulacion', 'activo')),
  legal_confirmed_at timestamptz,
  legal_confirmed_by uuid references public.staff (id),
  updated_at timestamptz not null default now(),
  check (mode = 'simulacion' or legal_confirmed_at is not null)
);
insert into public.retention_settings default values;
create trigger retention_settings_touch before update on public.retention_settings
  for each row execute function app.touch_updated_at();
create trigger retention_settings_no_delete before delete on public.retention_settings
  for each row execute function app.forbid_mutation();

-- How many capture audios are older than the cut-off (counts only; admin or system).
create function app.retention_capture_audio_due(p_before timestamptz)
returns integer
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.has_staff_role('admin') or current_setting('role', true) = 'service_role') then
    raise exception 'forbidden';
  end if;
  return (select count(*)::int from public.captures c
           where c.audio_path is not null and c.created_at < p_before);
end
$$;

-- ── The guardian's view of who else has access to their children ──────────────────────
-- Same household: name and relationship. Another household: only that a verified person
-- exists (separated families do not learn each other's details from this screen).
create function app.my_family_access()
returns table (student_id uuid, guardian_id uuid, full_name text, relationship text,
               same_household boolean, verified boolean, is_self boolean)
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select gs.student_id, gs.household from public.guardian_students gs
     where app.is_guardian() and gs.guardian_id = auth.uid()
       and gs.verified_at is not null and gs.revoked_at is null
  )
  select gs.student_id,
         case when gs.household = m.household then g.id end,
         case when gs.household = m.household then g.full_name end,
         case when gs.household = m.household then gs.relationship end,
         gs.household = m.household,
         gs.verified_at is not null,
         gs.guardian_id = auth.uid()
    from mine m
    join public.guardian_students gs on gs.student_id = m.student_id and gs.revoked_at is null
    join public.guardians g on g.id = gs.guardian_id
$$;

-- Teachers of the guardian's verified children (or of the signed-in student): display
-- name and area only, for "who sees what" in /cuenta.
create function app.my_children_teachers()
returns table (student_id uuid, staff_id uuid, display_name text, area text, is_tutor boolean)
language sql stable security definer set search_path = ''
as $$
  with kids as (
    select st.id, st.section_id from public.students st
     where (app.is_guardian() and st.id in (select app.my_student_ids()))
        or (app.is_student() and st.id = auth.uid())
  )
  select k.id, t.id, t.display_name, null::text, true
    from kids k join public.sections s on s.id = k.section_id
    join public.staff t on t.id = s.tutor_staff_id and t.active
  union all
  select k.id, t.id, t.display_name, ss.area, false
    from kids k join public.staff_sections ss on ss.section_id = k.section_id and ss.ended_at is null
    join public.staff t on t.id = ss.staff_id and t.active
$$;

-- ── Media seam: may this person be shown this window's photo, drawing or audio? ──────
-- Staff of the section always (they need it to review). Families and the student only on
-- delivered windows, and only while every verified guardian holds the consent (D-04):
-- a revocation hides existing media at once, without rewriting delivered content.
create function app.window_media_allowed(p_window uuid, p_media text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.windows w
     where w.id = p_window
       and p_media in ('foto', 'dibujo', 'audio')
       and (
         w.student_id in (select app.my_section_student_ids())
         or (
           w.status in ('entregado', 'abierto', 'respondido')
           and (w.student_id in (select app.my_student_ids())
                or (app.is_student() and w.student_id = auth.uid()))
           and app.student_has_consent(
                 w.student_id,
                 case when p_media = 'audio' then 'voz' else 'imagen' end::public.consent_kind)
         )
       )
  )
$$;

-- A delivery needs the guardian's active data consent for the child (revocation is
-- immediate). Added alongside, not inside, the delivery guard.
-- Whether a guardian's `datos` consent for a child is in force. The trigger below and the
-- delivery job (0500: planning skips the pair, app.delivery_issues shows 'sin_autorizacion')
-- share this one rule, so the job never trips the trigger mid-plan.
create function app.guardian_has_data_consent(p_guardian uuid, p_student uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.consents c
                  where c.guardian_id = p_guardian and c.student_id = p_student
                    and c.kind = 'datos' and c.revoked_at is null)
$$;
revoke all on function app.guardian_has_data_consent(uuid, uuid) from public, anon, authenticated;
grant execute on function app.guardian_has_data_consent(uuid, uuid) to service_role;

create function app.deliveries_require_data_consent() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.guardian_has_data_consent(
    new.guardian_id, (select w.student_id from public.windows w where w.id = new.window_id)
  ) then
    raise exception 'consent_required: datos';
  end if;
  return new;
end
$$;
create trigger deliveries_require_data_consent before insert on public.deliveries
  for each row execute function app.deliveries_require_data_consent();

-- ── Every admin write is audited (ids and changed column names, never values) ─────────
create function app.audit_admin_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  row_new jsonb := to_jsonb(new);
  row_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  changed text[];
  eid uuid;
begin
  if not app.has_staff_role('admin') then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into changed
      from jsonb_each(row_new) n
     where n.key not in ('updated_at') and n.value is distinct from (row_old -> n.key);
  end if;
  begin
    eid := coalesce(row_new ->> 'id', row_new ->> 'guardian_id', row_new ->> 'staff_id',
                    row_new ->> 'student_id')::uuid;
  exception when others then
    eid := null;
  end;
  perform app.audit(
    tg_table_name || '.' || lower(tg_op), tg_table_name, eid,
    jsonb_strip_nulls(jsonb_build_object(
      'fields', to_jsonb(changed),
      'student_id', row_new ->> 'student_id',
      'section_id', row_new ->> 'section_id',
      'guardian_id', row_new ->> 'guardian_id',
      'staff_id', row_new ->> 'staff_id')));
  return null;
end
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'staff', 'staff_private', 'sections', 'staff_sections', 'students', 'student_accounts',
    'guardians', 'guardian_contacts', 'guardian_students', 'consent_documents', 'weeks',
    'week_markers', 'approval_delegations', 'data_requests', 'roster_imports',
    'retention_settings', 'notification_preferences'
  ] loop
    execute format(
      'create trigger %I after insert or update on public.%I for each row execute function app.audit_admin_write()',
      t || '_audit_admin', t);
  end loop;
end
$$;

-- ── Row-level security for the new tables ─────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'consent_decisions', 'notification_preferences', 'data_requests', 'roster_imports',
    'retention_settings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end
$$;

grant select, insert on public.consent_decisions to authenticated;
create policy consent_decisions_select on public.consent_decisions for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid()) or app.has_staff_role('admin')
);
-- Guardians write declines directly; grants and withdrawals arrive through the consents trigger.
create policy consent_decisions_guardian_decline on public.consent_decisions for insert to authenticated
  with check (
    app.is_guardian() and guardian_id = auth.uid() and decision = 'denegado'
    and student_id in (select app.my_student_ids())
  );

grant select, insert, update on public.notification_preferences to authenticated;
create policy notification_preferences_select on public.notification_preferences for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid()) or app.has_staff_role('admin')
);
create policy notification_preferences_insert on public.notification_preferences for insert to authenticated
  with check (app.is_guardian() and guardian_id = auth.uid());
create policy notification_preferences_update on public.notification_preferences for update to authenticated
  using (app.is_guardian() and guardian_id = auth.uid())
  with check (app.is_guardian() and guardian_id = auth.uid());

grant select, insert, update on public.data_requests to authenticated;
create policy data_requests_select on public.data_requests for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid()) or app.has_staff_role('admin')
);
create policy data_requests_guardian_insert on public.data_requests for insert to authenticated
  with check (
    app.is_guardian() and guardian_id = auth.uid()
    and (student_id is null or student_id in (select app.my_student_ids()))
    and resolved_by is null and resolution_note is null
    and (
      (kind = 'eliminacion' and status = 'pendiente')
      -- A self-served download is recorded as already attended.
      or (kind = 'exportacion' and status = 'atendida' and guardian_note is null)
    )
  );
create policy data_requests_admin_update on public.data_requests for update to authenticated
  using (app.has_staff_role('admin'))
  with check (app.has_staff_role('admin') and (resolved_by is null or resolved_by = auth.uid()));

grant select, insert, update on public.roster_imports to authenticated;
create policy roster_imports_admin_select on public.roster_imports for select to authenticated
  using (app.has_staff_role('admin'));
create policy roster_imports_admin_insert on public.roster_imports for insert to authenticated
  with check (app.has_staff_role('admin') and created_by = auth.uid());
create policy roster_imports_admin_update on public.roster_imports for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

grant select, update on public.retention_settings to authenticated;
create policy retention_settings_admin_select on public.retention_settings for select to authenticated
  using (app.has_staff_role('admin'));
create policy retention_settings_admin_update on public.retention_settings for update to authenticated
  using (app.has_staff_role('admin'))
  with check (app.has_staff_role('admin')
              and (legal_confirmed_by is null or legal_confirmed_at is not null));

-- A guardian may record their own WhatsApp opt-in (choosing WhatsApp in /cuenta).
-- Only the timestamp, only for themselves, only when a phone is on file.
create function app.set_my_whatsapp_opt_in(p_on boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not app.is_guardian() then
    raise exception 'forbidden';
  end if;
  update public.guardian_contacts
     set whatsapp_opt_in_at = case when p_on then coalesce(whatsapp_opt_in_at, now()) else null end
   where guardian_id = auth.uid() and phone_e164 is not null;
end
$$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;
