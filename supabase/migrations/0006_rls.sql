-- 0006 · Row-level security (E1-02). Deny by default; every table ENABLE + FORCE RLS.
-- The full matrix (table × role × what is allowed) is in docs/SECURITY_MODEL.md and is
-- exercised by tests/rls/*. Any new table must be added to both.

-- ── Membership helpers (security definer, to avoid policy recursion) ──────────────────

-- Students the signed-in guardian may see: verified by the office and not revoked (E1-06).
create function app.my_student_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select gs.student_id from public.guardian_students gs
  where app.is_guardian() and gs.guardian_id = auth.uid()
    and gs.verified_at is not null and gs.revoked_at is null
$$;

-- Sections the signed-in staff member works in: as tutor, as an assigned teacher, or as an
-- active delegate for approval.
create function app.my_section_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select s.id from public.sections s
  where app.is_staff() and s.tutor_staff_id = auth.uid()
  union
  select ss.section_id from public.staff_sections ss
  where app.is_staff() and ss.staff_id = auth.uid() and ss.ended_at is null
  union
  select d.section_id from public.approval_delegations d
  where app.is_staff() and d.delegate_staff_id = auth.uid() and d.revoked_at is null
$$;

create function app.my_section_student_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select st.id from public.students st
  where st.section_id in (select app.my_section_ids())
$$;

-- Windows routed to Psicología by the hard-week protocol.
create function app.my_referred_window_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select r.window_id from public.psychology_referrals r
  where app.has_staff_role('psychology')
$$;

-- Staff who may see the school roster (names and sections, never window content).
create function app.is_school_wide_staff() returns boolean
language sql stable set search_path = ''
as $$ select app.has_staff_role('coordinator', 'leadership', 'admin') $$;

-- Tutor of the window's section, or the coordinator delegated for that section and week.
create function app.approver_capacity(p_window uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from public.windows w
                 join public.students st on st.id = w.student_id
                 join public.sections s on s.id = st.section_id
                 where w.id = p_window and s.tutor_staff_id = auth.uid()) then 'tutor'
    when exists (select 1 from public.windows w
                 join public.students st on st.id = w.student_id
                 join public.approval_delegations d
                   on d.section_id = st.section_id and d.week_id = w.week_id
                 where w.id = p_window and d.delegate_staff_id = auth.uid()
                   and d.revoked_at is null) then 'delegate'
  end
  where app.is_staff()
$$;

-- Guardians linked to students of my sections (tutors read who replied).
create function app.my_section_guardian_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select gs.guardian_id from public.guardian_students gs
  where gs.student_id in (select app.my_section_student_ids())
$$;

-- Staff who teach my verified children (guardians) or me (students).
create function app.my_teacher_ids() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  with my_sections as (
    select st.section_id from public.students st
    where (app.is_guardian() and st.id in (select app.my_student_ids()))
       or (app.is_student() and st.id = auth.uid())
  )
  select s.tutor_staff_id from public.sections s
  where s.id in (select section_id from my_sections) and s.tutor_staff_id is not null
  union
  select ss.staff_id from public.staff_sections ss
  where ss.section_id in (select section_id from my_sections) and ss.ended_at is null
$$;

-- ── Enable and force RLS on every table ───────────────────────────────────────────────
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('alter table public.%I force row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated, public', t.tablename);
    execute format('grant all on public.%I to service_role', t.tablename);
  end loop;
end
$$;
alter table app.window_transitions enable row level security;
revoke all on app.window_transitions from anon, authenticated, public;
grant select on app.window_transitions to authenticated, service_role;
create policy window_transitions_read on app.window_transitions for select to authenticated, service_role using (true);
grant usage on all sequences in schema public to service_role;

-- ── staff ──────────────────────────────────────────────────────────────────────────────
grant select, insert, update on public.staff to authenticated;
create policy staff_select on public.staff for select to authenticated using (
  app.is_staff()
  or id in (select app.my_teacher_ids())
);
create policy staff_admin_insert on public.staff for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy staff_admin_update on public.staff for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

grant select, insert, update on public.staff_private to authenticated;
create policy staff_private_select on public.staff_private for select to authenticated using (
  (app.is_staff() and staff_id = auth.uid()) or app.has_staff_role('admin')
);
create policy staff_private_admin_insert on public.staff_private for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy staff_private_admin_update on public.staff_private for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

-- ── sections / staff_sections ─────────────────────────────────────────────────────────
grant select, insert, update on public.sections to authenticated;
create policy sections_select on public.sections for select to authenticated using (
  app.is_staff()
  or id in (select st.section_id from public.students st where st.id in (select app.my_student_ids()))
  or (app.is_student() and id in (select st.section_id from public.students st where st.id = auth.uid()))
);
create policy sections_admin_insert on public.sections for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy sections_admin_update on public.sections for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

grant select, insert, update on public.staff_sections to authenticated;
create policy staff_sections_select on public.staff_sections for select to authenticated using (
  (app.is_staff() and (staff_id = auth.uid() or section_id in (select app.my_section_ids())))
  or app.is_school_wide_staff()
);
create policy staff_sections_admin_insert on public.staff_sections for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy staff_sections_admin_update on public.staff_sections for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

-- ── students / student_accounts ───────────────────────────────────────────────────────
grant select, insert, update on public.students to authenticated;
create policy students_select on public.students for select to authenticated using (
  id in (select app.my_student_ids())
  or (app.is_student() and id = auth.uid())
  or id in (select app.my_section_student_ids())
  or app.is_school_wide_staff()
  or (app.has_staff_role('psychology')
      and id in (select r.student_id from public.psychology_referrals r))
);
create policy students_admin_insert on public.students for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy students_admin_update on public.students for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

grant select, insert, update on public.student_accounts to authenticated;
create policy student_accounts_select on public.student_accounts for select to authenticated using (
  (app.is_student() and student_id = auth.uid()) or app.has_staff_role('admin')
);
create policy student_accounts_admin_insert on public.student_accounts for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy student_accounts_admin_update on public.student_accounts for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

-- ── guardians / guardian_contacts / guardian_students ─────────────────────────────────
grant select, insert, update on public.guardians to authenticated;
create policy guardians_select on public.guardians for select to authenticated using (
  (app.is_guardian() and id = auth.uid())
  or id in (select app.my_section_guardian_ids())
  or app.has_staff_role('admin')
);
create policy guardians_admin_insert on public.guardians for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy guardians_update on public.guardians for update to authenticated
  using ((app.is_guardian() and id = auth.uid()) or app.has_staff_role('admin'))
  with check ((app.is_guardian() and id = auth.uid()) or app.has_staff_role('admin'));

grant select, insert, update on public.guardian_contacts to authenticated;
create policy guardian_contacts_select on public.guardian_contacts for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid()) or app.has_staff_role('admin')
);
create policy guardian_contacts_admin_insert on public.guardian_contacts for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy guardian_contacts_admin_update on public.guardian_contacts for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

grant select, insert, update on public.guardian_students to authenticated;
create policy guardian_students_select on public.guardian_students for select to authenticated using (
  -- A guardian sees their own links, verified or not (to show "pending verification").
  (app.is_guardian() and guardian_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
  or app.has_staff_role('admin')
);
create policy guardian_students_admin_insert on public.guardian_students for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy guardian_students_admin_update on public.guardian_students for update to authenticated
  using (app.has_staff_role('admin'))
  with check (app.has_staff_role('admin'));

-- ── consent_documents / consents ──────────────────────────────────────────────────────
grant select, insert on public.consent_documents to authenticated;
create policy consent_documents_select on public.consent_documents for select to authenticated using (true);
create policy consent_documents_admin_insert on public.consent_documents for insert to authenticated
  with check (app.has_staff_role('admin'));

grant select, insert, update on public.consents to authenticated;
create policy consents_select on public.consents for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
  or app.has_staff_role('admin')
);
create policy consents_guardian_insert on public.consents for insert to authenticated with check (
  app.is_guardian() and guardian_id = auth.uid()
  and student_id in (select app.my_student_ids()) and revoked_at is null
);
create policy consents_guardian_revoke on public.consents for update to authenticated
  using (app.is_guardian() and guardian_id = auth.uid())
  with check (app.is_guardian() and guardian_id = auth.uid());

-- ── weeks / week_markers / approval_delegations ───────────────────────────────────────
grant select, insert, update on public.weeks to authenticated;
create policy weeks_select on public.weeks for select to authenticated using (true);
create policy weeks_admin_insert on public.weeks for insert to authenticated
  with check (app.has_staff_role('admin'));
create policy weeks_admin_update on public.weeks for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

grant select, insert on public.week_markers to authenticated;
create policy week_markers_select on public.week_markers for select to authenticated using (
  app.is_school_wide_staff()
  or student_id in (select app.my_section_student_ids())
  or section_id in (select app.my_section_ids())
);
create policy week_markers_insert on public.week_markers for insert to authenticated with check (
  created_by = auth.uid() and (
    app.has_staff_role('admin')
    or student_id in (select app.my_section_student_ids())
    or section_id in (select app.my_section_ids())
  )
);

grant select, insert, update on public.approval_delegations to authenticated;
create policy approval_delegations_select on public.approval_delegations for select to authenticated using (
  app.is_school_wide_staff()
  or delegate_staff_id = auth.uid()
  or section_id in (select s.id from public.sections s where s.tutor_staff_id = auth.uid())
);
create policy approval_delegations_insert on public.approval_delegations for insert to authenticated with check (
  granted_by = auth.uid() and revoked_at is null
  and exists (select 1 from public.staff d where d.id = delegate_staff_id and d.role = 'coordinator' and d.active)
  and (app.has_staff_role('coordinator', 'admin')
       or section_id in (select s.id from public.sections s where s.tutor_staff_id = auth.uid()))
);
create policy approval_delegations_revoke on public.approval_delegations for update to authenticated
  using (granted_by = auth.uid() or app.has_staff_role('admin'))
  with check (granted_by = auth.uid() or app.has_staff_role('admin'));

-- ── syllabus_units / mapa_goals / ruta_practices ──────────────────────────────────────
grant select, insert, update on public.syllabus_units to authenticated;
create policy syllabus_units_select on public.syllabus_units for select to authenticated using (
  section_id in (select app.my_section_ids()) or app.is_school_wide_staff()
);
create policy syllabus_units_write on public.syllabus_units for insert to authenticated
  with check (app.has_staff_role('coordinator', 'admin'));
create policy syllabus_units_update on public.syllabus_units for update to authenticated
  using (app.has_staff_role('coordinator', 'admin')) with check (app.has_staff_role('coordinator', 'admin'));

grant select, insert, update on public.mapa_goals to authenticated;
create policy mapa_goals_select on public.mapa_goals for select to authenticated using (
  (shared_with_family and student_id in (select app.my_student_ids()))
  or (app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy mapa_goals_insert on public.mapa_goals for insert to authenticated with check (
  (app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy mapa_goals_update on public.mapa_goals for update to authenticated
  using ((app.is_student() and student_id = auth.uid()) or student_id in (select app.my_section_student_ids()))
  with check ((app.is_student() and student_id = auth.uid()) or student_id in (select app.my_section_student_ids()));

grant select, insert, update on public.ruta_practices to authenticated;
create policy ruta_practices_select on public.ruta_practices for select to authenticated using (true);
create policy ruta_practices_write on public.ruta_practices for insert to authenticated
  with check (app.has_staff_role('coordinator', 'admin'));
create policy ruta_practices_update on public.ruta_practices for update to authenticated
  using (app.has_staff_role('coordinator', 'admin')) with check (app.has_staff_role('coordinator', 'admin'));

-- ── captures (never visible to guardians or students) ─────────────────────────────────
grant select, insert, update on public.captures to authenticated;
create policy captures_select on public.captures for select to authenticated using (
  student_id in (select app.my_section_student_ids())
);
create policy captures_insert on public.captures for insert to authenticated with check (
  staff_id = auth.uid() and student_id in (select app.my_section_student_ids())
);
create policy captures_update on public.captures for update to authenticated
  using (staff_id = auth.uid() and student_id in (select app.my_section_student_ids()))
  with check (staff_id = auth.uid() and student_id in (select app.my_section_student_ids()));

-- ── windows and their parts ───────────────────────────────────────────────────────────
grant select, insert, update on public.windows to authenticated;
create policy windows_select on public.windows for select to authenticated using (
  -- Families: their verified children's delivered windows. Never drafts.
  (status in ('entregado', 'abierto', 'respondido') and student_id in (select app.my_student_ids()))
  -- Students: their own delivered windows.
  or (app.is_student() and student_id = auth.uid() and status in ('entregado', 'abierto', 'respondido'))
  -- Staff of the section (tutor, assigned teacher, delegate).
  or student_id in (select app.my_section_student_ids())
  -- Psicología: only windows routed to them by the hard-week protocol.
  or id in (select app.my_referred_window_ids())
);
create policy windows_insert on public.windows for insert to authenticated with check (
  student_id in (select app.my_section_student_ids())
);
create policy windows_update on public.windows for update to authenticated
  using (student_id in (select app.my_section_student_ids()))
  with check (student_id in (select app.my_section_student_ids()));

grant select, insert, update, delete on public.window_behind to authenticated;
create policy window_behind_select on public.window_behind for select to authenticated using (
  window_id in (select w.id from public.windows w)  -- inherits the windows policy
);
create policy window_behind_write on public.window_behind for insert to authenticated with check (
  window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids()))
);
create policy window_behind_update on public.window_behind for update to authenticated
  using (window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids())))
  with check (window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids())));
create policy window_behind_delete on public.window_behind for delete to authenticated
  using (window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids())));

grant select, insert, update on public.window_flags to authenticated;
create policy window_flags_select on public.window_flags for select to authenticated using (
  window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids()))
);
create policy window_flags_insert on public.window_flags for insert to authenticated with check (
  window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids()))
);
create policy window_flags_update on public.window_flags for update to authenticated
  using (window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids())))
  with check (resolved_by is null or resolved_by = auth.uid());

grant select on public.draft_runs to authenticated;
create policy draft_runs_select on public.draft_runs for select to authenticated using (
  window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids()))
);

-- ── approvals: tutor of the section, or delegated coordinator ─────────────────────────
grant select, insert on public.approvals to authenticated;
create policy approvals_select on public.approvals for select to authenticated using (
  window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids()))
);
create policy approvals_insert on public.approvals for insert to authenticated with check (
  approved_by = auth.uid()
  and approved_as = app.approver_capacity(window_id)
);

-- ── deliveries: written by the delivery job only; staff read for failures ─────────────
grant select on public.deliveries to authenticated;
create policy deliveries_select on public.deliveries for select to authenticated using (
  window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids()))
);

-- ── replies: the guardian's own; staff of the section; never leadership ───────────────
grant select, insert, update on public.replies to authenticated;
create policy replies_select on public.replies for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid())
  or window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids()))
);
create policy replies_insert on public.replies for insert to authenticated with check (
  app.is_guardian() and guardian_id = auth.uid()
  and window_id in (select w.id from public.windows w
                    where w.student_id in (select app.my_student_ids())
                      and w.status in ('entregado', 'abierto', 'respondido'))
  and acknowledged_by is null
);
create policy replies_acknowledge on public.replies for update to authenticated
  using (window_id in (select w.id from public.windows w where w.student_id in (select app.my_section_student_ids())))
  with check (acknowledged_by is null or acknowledged_by = auth.uid());

-- ── psychology_referrals ──────────────────────────────────────────────────────────────
grant select, insert, update on public.psychology_referrals to authenticated;
create policy psychology_referrals_select on public.psychology_referrals for select to authenticated using (
  app.has_staff_role('psychology', 'coordinator')
  or student_id in (select app.my_section_student_ids())
);
create policy psychology_referrals_insert on public.psychology_referrals for insert to authenticated with check (
  referred_by = auth.uid()
  and (app.approver_capacity(window_id) is not null or app.has_staff_role('coordinator'))
);
create policy psychology_referrals_ack on public.psychology_referrals for update to authenticated
  using (app.has_staff_role('psychology'))
  with check (app.has_staff_role('psychology') and acknowledged_by = auth.uid());

-- ── student_submissions (Global Secondary authorship) ─────────────────────────────────
grant select, insert, update on public.student_submissions to authenticated;
create policy student_submissions_select on public.student_submissions for select to authenticated using (
  (app.is_student() and student_id = auth.uid())
  or student_id in (select app.my_section_student_ids())
);
create policy student_submissions_insert on public.student_submissions for insert to authenticated with check (
  app.is_student() and student_id = auth.uid() and status in ('borrador', 'enviado')
);
create policy student_submissions_update on public.student_submissions for update to authenticated
  using ((app.is_student() and student_id = auth.uid() and status in ('borrador', 'enviado'))
         or student_id in (select app.my_section_student_ids()))
  with check ((app.is_student() and student_id = auth.uid() and status in ('borrador', 'enviado', 'retirado'))
              or student_id in (select app.my_section_student_ids()));

-- ── Auth and operations tables: system only, with two narrow exceptions ───────────────
-- auth_codes, access_links, outbox: no grants to authenticated at all.
grant select on public.sessions to authenticated;
create policy sessions_select_own on public.sessions for select to authenticated using (
  id = app.session_id() and subject_id = auth.uid()
);

grant select on public.job_runs to authenticated;
create policy job_runs_admin_select on public.job_runs for select to authenticated
  using (app.has_staff_role('admin'));

grant select, insert on public.audit_log to authenticated;
create policy audit_log_admin_select on public.audit_log for select to authenticated
  using (app.has_staff_role('admin'));
-- Anyone signed in may append an entry about themselves, never on behalf of another.
create policy audit_log_self_insert on public.audit_log for insert to authenticated with check (
  actor_id = auth.uid() and actor_kind = (auth.jwt() ->> 'app_kind')
  and actor_role is not distinct from nullif(auth.jwt() ->> 'app_staff_role', '')
);

-- ── Security-definer entry points ─────────────────────────────────────────────────────

-- Staff outside the section (coordinator, leadership) read one window for their review
-- role. Every such read is written to the audit log first (spec §11).
create function app.read_window_for_review(p_window uuid, p_reason text)
returns setof public.windows
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not app.has_staff_role('coordinator', 'leadership') then
    raise exception 'forbidden: review reads are for coordination and leadership';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'reason_required';
  end if;
  perform app.audit('window.read_outside_section', 'windows', p_window,
                    jsonb_build_object('reason', left(p_reason, 200)));
  return query select * from public.windows w where w.id = p_window and w.status <> 'sin_momento';
end
$$;

-- Coverage for one week, by section: counts only, never content (spec §9, §14).
create function app.week_coverage(p_week uuid)
returns table (
  section_id uuid, section_name text, stage public.stage, enrolled integer,
  with_moment integer, ready integer, flagged integer, hard integer, approved integer,
  delivered integer, opened integer, replied integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.is_school_wide_staff() or app.has_staff_role('tutor')) then
    raise exception 'forbidden: coverage is for tutors, coordination and leadership';
  end if;
  return query
  select s.id, s.name, s.stage,
         count(st.id)::int,
         count(w.id) filter (where w.status not in ('sin_momento', 'descartado'))::int,
         count(w.id) filter (where w.status = 'listo')::int,
         count(w.id) filter (where w.status = 'marcado')::int,
         count(w.id) filter (where w.stage_variant = 'dificil')::int,
         count(w.id) filter (where w.status in ('aprobado', 'programado'))::int,
         count(w.id) filter (where w.status in ('entregado', 'abierto', 'respondido'))::int,
         count(w.id) filter (where w.status in ('abierto', 'respondido'))::int,
         count(w.id) filter (where w.status = 'respondido')::int
  from public.sections s
  join public.students st on st.section_id = s.id and st.active
  left join public.windows w on w.student_id = st.id and w.week_id = p_week
  where app.is_school_wide_staff() or s.id in (select app.my_section_ids())
  group by s.id, s.name, s.stage
  order by s.name;
end
$$;

-- Equity rule: students without a delivered window in the last N school weeks before
-- p_week (holiday weeks do not count). First name and initial only.
create function app.equity_gaps(p_week uuid, p_min_weeks integer default 2)
returns table (student_id uuid, display_name text, section_name text, weeks_without integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.is_school_wide_staff() or app.has_staff_role('tutor')) then
    raise exception 'forbidden';
  end if;
  return query
  with target as (select w.school_year, w.number from public.weeks w where w.id = p_week),
  past as (
    select wk.id, wk.number from public.weeks wk, target t
    where wk.school_year = t.school_year and wk.number < t.number and not wk.is_holiday
  ),
  last_seen as (
    select st.id as sid, max(p.number) as last_number
    from public.students st
    left join public.windows w on w.student_id = st.id
      and w.status in ('entregado', 'abierto', 'respondido')
    left join past p on p.id = w.week_id
    group by st.id
  )
  select st.id, st.first_name || ' ' || left(st.last_name, 1) || '.', s.name,
         (select count(*) from past p where p.number > coalesce(ls.last_number, 0))::int
  from public.students st
  join public.sections s on s.id = st.section_id
  join last_seen ls on ls.sid = st.id
  where st.active
    and (app.is_school_wide_staff() or s.id in (select app.my_section_ids()))
    and (select count(*) from past p where p.number > coalesce(ls.last_number, 0)) >= p_min_weeks
  order by 4 desc, 2;
end
$$;

-- A guardian opening a delivered window records the first open (E5-06).
create function app.mark_window_opened(p_window uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.windows w
                 where w.id = p_window and w.student_id in (select app.my_student_ids())
                   and w.status in ('entregado', 'abierto', 'respondido')) then
    raise exception 'forbidden';
  end if;
  update public.windows
     set opened_at = coalesce(opened_at, now()),
         status = case when status = 'entregado' then 'abierto'::public.window_status else status end
   where id = p_window;
end
$$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;
