-- 0500 · Delivery (E5): one message per guardian per batch, its attempts and fallback,
-- notification preferences and quiet hours, and the "sin canal" / failure view for tutors
-- and the office (E5-08). docs/DELIVERY.md explains the flow.
--
-- Invariants added here (they hold for the system too):
--   * a message enters 'enviando' only once, from 'pendiente' (never sent twice);
--   * message identity (guardian, week, channel, attempt, round, key) never changes;
--   * messages are never deleted.

-- ── delivery_messages: what the job sends (siblings share one message) ────────────────
create table public.delivery_messages (
  id uuid primary key default gen_random_uuid(),
  -- Creation order (attempts and fallbacks can share a clock instant).
  seq bigint generated always as identity,
  guardian_id uuid not null references public.guardians (id),
  week_id uuid not null references public.weeks (id),
  -- A later batch for the same guardian and week (a window scheduled after the first send).
  round smallint not null default 1 check (round between 1 and 20),
  channel public.channel not null,
  -- Attempt number within this channel (WhatsApp 1–2, then e-mail 1–3).
  attempt smallint not null default 1 check (attempt between 1 and 10),
  state text not null default 'pendiente'
    check (state in ('pendiente', 'enviando', 'aceptado', 'entregado', 'fallido', 'incierto', 'cancelado')),
  -- Backoff and quiet hours: not sent before this instant.
  not_before timestamptz not null,
  -- Passed to the provider; the same key is never used for two sends.
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 200),
  access_link_id uuid references public.access_links (id),
  provider_id text check (char_length(provider_id) <= 200),
  -- An error code (never provider free text: it can echo the address).
  error_code text check (char_length(error_code) <= 80),
  claimed_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (guardian_id, week_id, round, channel, attempt)
);
create index delivery_messages_due_idx on public.delivery_messages (not_before) where state = 'pendiente';
create index delivery_messages_provider_idx on public.delivery_messages (provider_id) where provider_id is not null;
create index delivery_messages_week_idx on public.delivery_messages (week_id, guardian_id);
create trigger delivery_messages_touch before update on public.delivery_messages
  for each row execute function app.touch_updated_at();

create function app.delivery_messages_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.state <> 'pendiente' then
      raise exception 'delivery_message_initial_state: messages start pendiente';
    end if;
    return new;
  end if;
  if (new.guardian_id, new.week_id, new.round, new.channel, new.attempt, new.idempotency_key)
     is distinct from (old.guardian_id, old.week_id, old.round, old.channel, old.attempt, old.idempotency_key) then
    raise exception 'delivery_message_identity_immutable';
  end if;
  if new.state <> old.state and not (
       (old.state = 'pendiente' and new.state in ('enviando', 'cancelado'))
    or (old.state = 'enviando' and new.state in ('aceptado', 'fallido', 'incierto', 'cancelado'))
    or (old.state = 'aceptado' and new.state in ('entregado', 'fallido'))
    or (old.state = 'incierto' and new.state in ('aceptado', 'entregado', 'fallido'))
  ) then
    raise exception 'delivery_message_invalid_transition: % -> %', old.state, new.state;
  end if;
  return new;
end
$$;
create trigger delivery_messages_guard before insert or update on public.delivery_messages
  for each row execute function app.delivery_messages_guard();
create trigger delivery_messages_no_delete before delete on public.delivery_messages
  for each row execute function app.forbid_mutation();

-- Per-window rows of a message (deliveries is the foundation's per-guardian status table).
alter table public.deliveries add column message_id uuid references public.delivery_messages (id);
create index deliveries_message_idx on public.deliveries (message_id);
create index deliveries_guardian_idx on public.deliveries (guardian_id, window_id);

alter table public.delivery_messages enable row level security;
alter table public.delivery_messages force row level security;
revoke all on public.delivery_messages from anon, authenticated, public;
grant all on public.delivery_messages to service_role;
-- No grants to authenticated: staff see failures through app.delivery_issues().

-- ── notification_preferences (E5-07) ──────────────────────────────────────────────────
-- Defined once, in 0100_admin_account.sql (preferred_channel, quiet_start, quiet_end; RLS: the
-- guardian's own row, admin reads). The job reads it under asSystem.

-- ── Channels a guardian can be reached on for one child (system only) ─────────────────
-- WhatsApp: a phone, opt-in and an active WhatsApp consent for this child (same rule as
-- deliveries_guard). E-mail: an address on file.
create function app.delivery_channels(p_guardian uuid, p_student uuid)
returns table (whatsapp boolean, email boolean)
language sql stable security definer set search_path = ''
as $$
  select
    coalesce(gc.phone_e164 is not null and gc.whatsapp_opt_in_at is not null
      and exists (select 1 from public.consents c
                  where c.guardian_id = p_guardian and c.student_id = p_student
                    and c.kind = 'whatsapp' and c.revoked_at is null), false),
    coalesce(gc.email is not null, false)
  from (select 1) one
  left join public.guardian_contacts gc on gc.guardian_id = p_guardian
$$;
revoke all on function app.delivery_channels(uuid, uuid) from public, anon, authenticated;
grant execute on function app.delivery_channels(uuid, uuid) to service_role;

-- ── E5-08: what did not reach a family this week, for the tutor and the office ────────
-- One row per (window, verified guardian) with a problem:
--   sin_autorizacion  the guardian's `datos` consent for the child is not in force (0100);
--                     the job does not plan a message until they answer /cuenta/autorizaciones
--   sin_canal     no WhatsApp (with opt-in and consent) and no e-mail on file
--   fallido       every attempt failed
--   incierto      the provider may or may not have sent it (never re-sent automatically)
--   reintentando  a retry or the e-mail fallback is waiting
-- Tutors see their sections; coordinators and the office (admin) see the school.
-- Leadership sees counts only (app.delivery_issue_counts): no student, no family.
-- The one definition: app.delivery_issues_in (internal; callers go through the two below).
create function app.delivery_issues_in(p_week uuid, p_whole_school boolean)
returns table (
  window_id uuid, student_id uuid, student_first_name text, section_name text,
  guardian_id uuid, guardian_name text, issue text, channel public.channel,
  attempts integer, error_code text, since timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
  with scope as (
    select w.id as wid, w.student_id as sid, st.first_name, s.name as sname, w.status, w.scheduled_for
    from public.windows w
    join public.students st on st.id = w.student_id
    join public.sections s on s.id = st.section_id
    where w.week_id = p_week
      and w.status in ('aprobado', 'programado', 'fallido', 'entregado', 'abierto', 'respondido')
      and (p_whole_school or s.id in (select app.my_section_ids()))
  ),
  pairs as (
    select sc.*, gs.guardian_id as gid, g.full_name as gname
    from scope sc
    join public.guardian_students gs on gs.student_id = sc.sid
      and gs.verified_at is not null and gs.revoked_at is null
    join public.guardians g on g.id = gs.guardian_id
  ),
  latest as (
    select distinct on (p.wid, p.gid)
           p.wid, p.gid, m.state, m.channel as ch, m.error_code as err,
           coalesce(m.failed_at, m.claimed_at, m.created_at) as at
    from pairs p
    join public.deliveries d on d.window_id = p.wid and d.guardian_id = p.gid
    join public.delivery_messages m on m.id = d.message_id
    order by p.wid, p.gid, m.seq desc
  ),
  counted as (
    select p.wid, p.gid, count(*)::int as n from pairs p
    join public.deliveries d on d.window_id = p.wid and d.guardian_id = p.gid
    group by p.wid, p.gid
  )
  select p.wid, p.sid, p.first_name, p.sname, p.gid, p.gname,
         case
           when l.wid is null and not app.guardian_has_data_consent(p.gid, p.sid)
             then 'sin_autorizacion'
           when l.wid is null then 'sin_canal'
           when l.state in ('pendiente', 'enviando') then 'reintentando'
           when l.state = 'incierto' then 'incierto'
           else 'fallido'
         end,
         l.ch, coalesce(c.n, 0), l.err, coalesce(l.at, p.scheduled_for)
  from pairs p
  left join latest l on l.wid = p.wid and l.gid = p.gid
  left join counted c on c.wid = p.wid and c.gid = p.gid
  cross join lateral app.delivery_channels(p.gid, p.sid) ch
  where not exists (select 1 from public.deliveries d
                    where d.window_id = p.wid and d.guardian_id = p.gid
                      and d.status in ('enviado', 'entregado'))
    and (
      -- No channel at all (shown from approval on, so the office can fix it before Friday).
      (l.wid is null and not ch.whatsapp and not ch.email)
      or (l.wid is null and not app.guardian_has_data_consent(p.gid, p.sid))
      or l.state in ('fallido', 'incierto')
      -- A retry or the e-mail fallback is waiting after a failed attempt.
      or (l.state in ('pendiente', 'enviando') and coalesce(c.n, 0) > 1)
    )
  order by p.sname, p.first_name, p.gname;
end
$$;
revoke all on function app.delivery_issues_in(uuid, boolean) from public, anon, authenticated;

create function app.delivery_issues(p_week uuid)
returns table (
  window_id uuid, student_id uuid, student_first_name text, section_name text,
  guardian_id uuid, guardian_name text, issue text, channel public.channel,
  attempts integer, error_code text, since timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.has_staff_role('coordinator', 'admin') or app.has_staff_role('tutor', 'teacher')) then
    raise exception 'forbidden: delivery issues are for tutors, coordination and the office';
  end if;
  return query select * from app.delivery_issues_in(p_week, app.has_staff_role('coordinator', 'admin'));
end
$$;
revoke all on function app.delivery_issues(uuid) from public, anon;
grant execute on function app.delivery_issues(uuid) to authenticated, service_role;

-- Counts per section and kind, for the leadership dashboard: no names, no ids of people.
create function app.delivery_issue_counts(p_week uuid)
returns table (section_name text, issue text, n integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app.is_school_wide_staff() then
    raise exception 'forbidden: delivery counts are for coordination, leadership and the office';
  end if;
  return query
  select i.section_name, i.issue, count(*)::int
    from app.delivery_issues_in(p_week, true) i
   group by i.section_name, i.issue
   order by i.section_name, i.issue;
end
$$;
revoke all on function app.delivery_issue_counts(uuid) from public, anon;
grant execute on function app.delivery_issue_counts(uuid) to authenticated, service_role;
