-- 0400 · Friday review (E4) and tutor replies (E7-03/04): requests the review sends to
-- other areas, the reply-reminder record, the bulk-approval rule and the coordinator's
-- "not approved by 4:00 p. m." view. See docs/SECURITY_MODEL.md for the matrix rows.

-- ── Review requests: seams to Capture (re-record) and Drafting (model re-check) ───────
-- The review never re-records or re-drafts by itself. It writes a request here; the
-- owning area reads it and resolves it.
--   kind 'regrabar'  → Capture: ask the teacher for a new 30 s capture of this student
--                      (shown on /docente/captura); resolved when a new capture lands.
--   kind 'revisar'   → Drafting: the tutor edited the text; the deterministic checks were
--                      re-run by the review, the model pass (nicknames, tone) is pending.
create table public.review_requests (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id),
  student_id uuid not null references public.students (id),
  week_id uuid not null references public.weeks (id),
  kind text not null check (kind in ('regrabar', 'revisar')),
  -- Which check prompted it (for 'regrabar' from a flag), if any.
  "check" public.window_check,
  note text check (char_length(note) <= 200),
  requested_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.staff (id)
);
create index review_requests_open_idx on public.review_requests (kind, week_id) where resolved_at is null;
create index review_requests_window_idx on public.review_requests (window_id);
-- One open request of each kind per window: asking twice is idempotent.
create unique index review_requests_one_open_idx on public.review_requests (window_id, kind)
  where resolved_at is null;

create function app.review_requests_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.windows w
                   where w.id = new.window_id and w.student_id = new.student_id
                     and w.week_id = new.week_id) then
      raise exception 'review_request_mismatch: window, student and week must agree';
    end if;
    if new.resolved_at is not null or new.resolved_by is not null then
      raise exception 'review_request_resolved_on_insert';
    end if;
    return new;
  end if;
  if (new.window_id, new.student_id, new.week_id, new.kind, new."check", new.note,
      new.requested_by, new.created_at)
     is distinct from
     (old.window_id, old.student_id, old.week_id, old.kind, old."check", old.note,
      old.requested_by, old.created_at) then
    raise exception 'review_request_immutable: only the resolution may change';
  end if;
  if old.resolved_at is not null then
    raise exception 'review_request_immutable: already resolved';
  end if;
  return new;
end
$$;
create trigger review_requests_guard before insert or update on public.review_requests
  for each row execute function app.review_requests_guard();
create trigger review_requests_no_delete before delete on public.review_requests
  for each row execute function app.forbid_mutation();

alter table public.review_requests enable row level security;
alter table public.review_requests force row level security;
revoke all on public.review_requests from anon, authenticated, public;
grant all on public.review_requests to service_role;
grant select, insert, update on public.review_requests to authenticated;
create policy review_requests_select on public.review_requests for select to authenticated using (
  student_id in (select app.my_section_student_ids())
);
create policy review_requests_insert on public.review_requests for insert to authenticated with check (
  requested_by = auth.uid() and student_id in (select app.my_section_student_ids())
);
create policy review_requests_resolve on public.review_requests for update to authenticated
  using (student_id in (select app.my_section_student_ids()))
  with check (resolved_by is null or resolved_by = auth.uid());

-- ── Reply reminders (E7-04): one reminder per reply, sent by the job ───────────────────
create table public.reply_reminders (
  reply_id uuid primary key references public.replies (id),
  staff_id uuid not null references public.staff (id),
  channel public.channel not null,
  sent_at timestamptz not null default now()
);
create index reply_reminders_staff_idx on public.reply_reminders (staff_id, sent_at desc);
create trigger reply_reminders_append_only before update or delete on public.reply_reminders
  for each row execute function app.forbid_mutation();

alter table public.reply_reminders enable row level security;
alter table public.reply_reminders force row level security;
revoke all on public.reply_reminders from anon, authenticated, public;
grant all on public.reply_reminders to service_role;
grant select on public.reply_reminders to authenticated;
create policy reply_reminders_select on public.reply_reminders for select to authenticated using (
  reply_id in (select r.id from public.replies r
               join public.windows w on w.id = r.window_id
               where w.student_id in (select app.my_section_student_ids()))
);

-- ── Bulk approval rule (spec §6: flagged windows are never bulk-approved) ─────────────
-- approvals_before_insert (0004) already refuses open flags and wrong statuses for every
-- approval. A bulk approval is narrower still: only a window in 'listo' (all checks pass),
-- never a hard week, and never a window with a flag that no person resolved (a flag the
-- tutor fixed one by one, e.g. by accepting the suggestion, counts as looked at: V08).
create function app.approvals_bulk_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  w public.windows;
begin
  if not new.bulk then
    return new;
  end if;
  select * into w from public.windows where id = new.window_id;
  if w.status is distinct from 'listo' or w.stage_variant = 'dificil' then
    raise exception 'bulk_not_allowed: only windows that pass every check are approved in bulk';
  end if;
  if exists (select 1 from public.window_flags f
             where f.window_id = w.id and (f.resolved_at is null or f.resolved_by is null)) then
    raise exception 'bulk_not_allowed: a flagged window is approved one by one';
  end if;
  return new;
end
$$;
create trigger approvals_bulk_guard before insert on public.approvals
  for each row execute function app.approvals_bulk_guard();

-- ── Coordinator view: sections not approved by the week's send time (E4-06) ──────────
-- Counts only, never content. Coordination, leadership and admin see every section; a
-- tutor sees their own. Leadership (/direccion) reads this function.
create function app.review_late_sections(p_week uuid)
returns table (
  section_id uuid, section_name text, stage public.stage, tutor_name text,
  send_at timestamptz, pending integer, flagged integer, hard integer, approved integer,
  delegated boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.is_school_wide_staff() or app.has_staff_role('tutor')) then
    raise exception 'forbidden: review status is for tutors, coordination and leadership';
  end if;
  return query
  select s.id, s.name, s.stage, t.display_name, wk.send_at,
         count(w.id) filter (where w.status in ('borrador', 'marcado', 'listo', 'dificil'))::int,
         count(w.id) filter (where w.status = 'marcado')::int,
         count(w.id) filter (where w.status = 'dificil')::int,
         count(w.id) filter (where w.status in ('aprobado', 'programado', 'fallido',
                                                'entregado', 'abierto', 'respondido'))::int,
         exists (select 1 from public.approval_delegations d
                 where d.section_id = s.id and d.week_id = wk.id and d.revoked_at is null)
  from public.sections s
  join public.weeks wk on wk.id = p_week
  left join public.staff t on t.id = s.tutor_staff_id
  join public.students st on st.section_id = s.id and st.active
  left join public.windows w on w.student_id = st.id and w.week_id = wk.id
  where app.is_school_wide_staff() or s.id in (select app.my_section_ids())
  group by s.id, s.name, s.stage, t.display_name, wk.id, wk.send_at
  having count(w.id) filter (where w.status in ('borrador', 'marcado', 'listo', 'dificil')) > 0
  order by s.name;
end
$$;

revoke all on function app.review_requests_guard() from public;
revoke all on function app.approvals_bulk_guard() from public;
revoke all on function app.review_late_sections(uuid) from public;
grant execute on function app.review_late_sections(uuid) to authenticated, service_role;
grant execute on function app.review_requests_guard() to authenticated, service_role;
grant execute on function app.approvals_bulk_guard() to authenticated, service_role;
