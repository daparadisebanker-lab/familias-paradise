-- 0004 · The weekly window: captures, windows and their parts, approvals, deliveries,
-- replies, and the database-level invariants of the approval gate (spec §3–§9).

-- ── Captures (teacher voice, 30 s; E2) ────────────────────────────────────────────────
create table public.captures (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  staff_id uuid not null references public.staff (id),
  week_id uuid not null references public.weeks (id),
  -- Idempotency key generated on the device, so an offline queue can retry safely (E2-02).
  client_capture_id text not null unique check (char_length(client_capture_id) between 8 and 80),
  audio_path text check (char_length(audio_path) <= 300),
  audio_seconds numeric(5, 2) check (audio_seconds > 0 and audio_seconds <= 30.5),
  photo_path text check (char_length(photo_path) <= 300),
  -- Teacher confirmed "solo aparece este estudiante o su trabajo" (spec §13).
  photo_only_this_student boolean not null default false,
  transcript text check (char_length(transcript) <= 2000),
  transcribed_at timestamptz,
  observed_on date not null,
  created_at timestamptz not null default now(),
  check (photo_path is null or photo_only_this_student)
);
create index captures_student_week_idx on public.captures (student_id, week_id);
create index captures_staff_idx on public.captures (staff_id, created_at desc);

-- ── Windows ────────────────────────────────────────────────────────────────────────────
create table public.windows (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  week_id uuid not null references public.weeks (id),
  stage_variant public.stage_variant not null,
  status public.window_status not null default 'sin_momento',
  drafted_by public.drafted_by,
  capture_id uuid references public.captures (id),
  -- Content (limits from DESIGN_GUIDE §6 and spec §4)
  moment text check (char_length(moment) <= 220),
  -- Hard week: one plain sentence under what happened ("No es grave y no es nuevo…").
  context_line text check (char_length(context_line) <= 160),
  child_words text check (char_length(child_words) <= 160),
  -- Primary and up: only with the child's agreement (spec §4).
  child_agreed_to_share boolean not null default false,
  child_audio_path text check (char_length(child_audio_path) <= 300),
  child_audio_seconds numeric(5, 2) check (child_audio_seconds > 0 and child_audio_seconds <= 60),
  photo_path text check (char_length(photo_path) <= 300),
  photo_alt text check (char_length(photo_alt) <= 200),
  drawing_path text check (char_length(drawing_path) <= 300),
  drawing_alt text check (char_length(drawing_alt) <= 200),
  question text check (char_length(question) <= 80),
  -- One line of guidance under the question ("Pregunte y espere. No le dé la respuesta.").
  question_guidance text check (char_length(question_guidance) <= 120),
  -- Global Secondary: "Una línea de su tutor".
  tutor_line text check (char_length(tutor_line) <= 160),
  ruta_practice_id uuid references public.ruta_practices (id),
  -- Thread filter: the four questions of the Programa de Desarrollo Personal Paradise.
  pdp_question public.pdp_question,
  author_staff_id uuid references public.staff (id),
  observed_on date,
  scheduled_for timestamptz,
  delivered_at timestamptz,
  opened_at timestamptz,
  withdrawn_reason text check (char_length(withdrawn_reason) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, week_id),
  -- A hard week never carries an automatic draft (brief rule 6, spec §5).
  constraint windows_dificil_not_pipeline
    check (not (stage_variant = 'dificil' and drafted_by = 'pipeline')),
  constraint windows_dificil_status check (status <> 'dificil' or stage_variant = 'dificil'),
  -- A hard week has no photo (DESIGN_GUIDE §5).
  constraint windows_dificil_no_photo check (stage_variant <> 'dificil' or photo_path is null),
  constraint windows_photo_alt check (photo_path is null or photo_alt is not null),
  constraint windows_drawing_alt check (drawing_path is null or drawing_alt is not null),
  -- Child's words outside Early Years need the child's agreement.
  constraint windows_child_words_agreement
    check (child_words is null or stage_variant = 'early_years' or child_agreed_to_share)
);
create index windows_week_idx on public.windows (week_id, status);
create index windows_student_idx on public.windows (student_id, week_id);
create trigger windows_touch before update on public.windows
  for each row execute function app.touch_updated_at();

create table public.window_behind (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id) on delete cascade,
  position smallint not null check (position between 1 and 3),
  kind public.behind_kind not null,
  -- Mono label: "Lo que aprendió", "Su Mapa Personal · Oficio".
  label text not null check (char_length(label) between 2 and 60),
  text text not null check (char_length(text) between 2 and 120),
  -- Source of the row: "syllabus:<uuid>", "mapa:<uuid>", "capture:<uuid>" (spec §4 source_refs).
  source_ref text check (char_length(source_ref) <= 120),
  unique (window_id, position)
);

create table public.window_flags (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id) on delete cascade,
  "check" public.window_check not null,
  message text not null check (char_length(message) between 3 and 160),
  suggestion text check (char_length(suggestion) <= 220),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.staff (id)
);
create index window_flags_open_idx on public.window_flags (window_id) where resolved_at is null;

-- Drafting runs: prompt and model version, cost and latency per window (E3-08).
create table public.draft_runs (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id) on delete cascade,
  capture_id uuid references public.captures (id),
  prompt_version text not null check (char_length(prompt_version) between 1 and 40),
  model text not null check (char_length(model) between 1 and 80),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cost_usd_micros bigint check (cost_usd_micros >= 0),
  latency_ms integer check (latency_ms >= 0),
  transcribe_ms integer check (transcribe_ms >= 0),
  outcome text not null check (outcome in ('listo', 'marcado', 'dificil', 'error')),
  error text check (char_length(error) <= 500),
  created_at timestamptz not null default now()
);
create index draft_runs_window_idx on public.draft_runs (window_id, created_at desc);

-- ── The window state machine (spec §3), mirrored by src/lib/domain/window-state.ts ─────
create table app.window_transitions (
  from_status public.window_status not null,
  to_status public.window_status not null,
  primary key (from_status, to_status)
);
insert into app.window_transitions (from_status, to_status) values
  ('sin_momento', 'capturado'), ('sin_momento', 'dificil'), ('sin_momento', 'descartado'),
  ('capturado', 'transcrito'), ('capturado', 'dificil'), ('capturado', 'descartado'),
  ('transcrito', 'borrador'), ('transcrito', 'dificil'), ('transcrito', 'descartado'),
  ('borrador', 'marcado'), ('borrador', 'listo'), ('borrador', 'dificil'), ('borrador', 'descartado'),
  ('marcado', 'listo'), ('marcado', 'borrador'), ('marcado', 'dificil'), ('marcado', 'descartado'),
  ('listo', 'aprobado'), ('listo', 'marcado'), ('listo', 'borrador'), ('listo', 'dificil'),
  ('listo', 'descartado'),
  ('dificil', 'aprobado'), ('dificil', 'descartado'),
  ('aprobado', 'programado'), ('aprobado', 'borrador'), ('aprobado', 'dificil'),
  ('aprobado', 'descartado'),
  ('programado', 'entregado'), ('programado', 'fallido'), ('programado', 'borrador'),
  ('programado', 'dificil'), ('programado', 'descartado'),
  ('fallido', 'programado'), ('fallido', 'entregado'), ('fallido', 'borrador'),
  ('fallido', 'descartado'),
  ('entregado', 'abierto'), ('entregado', 'respondido'), ('entregado', 'descartado'),
  ('abierto', 'respondido'), ('abierto', 'descartado'),
  ('respondido', 'descartado');

-- States that can only be held with a valid approval record (approval gate).
create function app.status_requires_approval(s public.window_status) returns boolean
language sql immutable set search_path = ''
as $$ select s in ('aprobado', 'programado', 'fallido', 'entregado', 'abierto', 'respondido') $$;

create function app.status_is_delivered(s public.window_status) returns boolean
language sql immutable set search_path = ''
as $$ select s in ('entregado', 'abierto', 'respondido') $$;

-- Canonical hash of everything a family would read. Approvals store it; any later edit
-- changes it and so invalidates the approval (spec §6).
create function app.window_content_hash(w public.windows) returns text
language sql stable security definer set search_path = ''
as $$
  select encode(sha256(convert_to(jsonb_build_object(
    'student_id', w.student_id,
    'week_id', w.week_id,
    'stage_variant', w.stage_variant,
    'moment', w.moment,
    'context_line', w.context_line,
    'child_words', w.child_words,
    'child_agreed_to_share', w.child_agreed_to_share,
    'child_audio_path', w.child_audio_path,
    'photo_path', w.photo_path,
    'photo_alt', w.photo_alt,
    'drawing_path', w.drawing_path,
    'drawing_alt', w.drawing_alt,
    'question', w.question,
    'question_guidance', w.question_guidance,
    'tutor_line', w.tutor_line,
    'ruta_practice_id', w.ruta_practice_id,
    'pdp_question', w.pdp_question,
    'author_staff_id', w.author_staff_id,
    'observed_on', w.observed_on,
    'behind', coalesce((
      select jsonb_agg(jsonb_build_object(
               'position', b.position, 'kind', b.kind, 'label', b.label,
               'text', b.text, 'source_ref', b.source_ref) order by b.position)
      from public.window_behind b where b.window_id = w.id), '[]'::jsonb)
  )::text, 'UTF8')), 'hex')
$$;

create function app.window_content_changed(a public.windows, b public.windows) returns boolean
language sql immutable set search_path = ''
as $$
  select (a.stage_variant, a.moment, a.context_line, a.child_words, a.child_agreed_to_share,
          a.child_audio_path, a.photo_path, a.photo_alt, a.drawing_path, a.drawing_alt,
          a.question, a.question_guidance, a.tutor_line, a.ruta_practice_id, a.pdp_question,
          a.author_staff_id, a.observed_on, a.student_id, a.week_id)
         is distinct from
         (b.stage_variant, b.moment, b.context_line, b.child_words, b.child_agreed_to_share,
          b.child_audio_path, b.photo_path, b.photo_alt, b.drawing_path, b.drawing_alt,
          b.question, b.question_guidance, b.tutor_line, b.ruta_practice_id, b.pdp_question,
          b.author_staff_id, b.observed_on, b.student_id, b.week_id)
$$;

-- ── Approvals: explicit, append-only records (spec §6) ────────────────────────────────
create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  approved_by uuid not null references public.staff (id),
  -- 'tutor' or 'delegate' (coordinator delegated for the week).
  approved_as text not null check (approved_as in ('tutor', 'delegate')),
  bulk boolean not null default false,
  approved_at timestamptz not null default now()
);
create index approvals_window_idx on public.approvals (window_id, approved_at desc);

create function app.window_has_valid_approval(w public.windows) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.approvals a
    where a.window_id = w.id and a.content_hash = app.window_content_hash(w)
  )
$$;

create function app.approvals_before_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  w public.windows;
  current_hash text;
begin
  -- Signed-in callers who are not an approver for this window learn nothing about it
  -- (this trigger runs before the RLS check, with definer rights).
  if current_setting('role', true) is distinct from 'service_role'
     and app.approver_capacity(new.window_id) is null then
    raise exception 'permission denied: not an approver for this window';
  end if;
  select * into w from public.windows where id = new.window_id for update;
  if not found then
    raise exception 'window_not_found';
  end if;
  if w.status not in ('listo', 'dificil') then
    raise exception 'approval_wrong_status: window is %', w.status;
  end if;
  if exists (select 1 from public.window_flags f where f.window_id = w.id and f.resolved_at is null) then
    raise exception 'approval_open_flags: resolve every flag before approving';
  end if;
  if w.moment is null or w.question is null then
    raise exception 'approval_incomplete: a window needs a moment and a question';
  end if;
  current_hash := app.window_content_hash(w);
  -- The approver approves exactly what they saw: a stale hash is refused, not overwritten.
  if new.content_hash is distinct from current_hash then
    raise exception 'approval_stale: the window changed after it was shown for approval';
  end if;
  return new;
end
$$;
create trigger approvals_before_insert before insert on public.approvals
  for each row execute function app.approvals_before_insert();
create trigger approvals_append_only before update or delete on public.approvals
  for each row execute function app.forbid_mutation();
create trigger approvals_no_truncate before truncate on public.approvals
  for each statement execute function app.forbid_mutation();

-- ── Window invariants ─────────────────────────────────────────────────────────────────
create function app.windows_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.student_id <> new.student_id or old.week_id <> new.week_id then
      raise exception 'window_identity_immutable';
    end if;

    if app.window_content_changed(old, new) then
      -- Delivered content is a record: it can be withdrawn, never rewritten.
      if app.status_is_delivered(old.status) then
        raise exception 'window_content_locked: delivered windows cannot be edited';
      end if;
      -- Editing after approval re-opens the checks (spec §6).
      if app.status_requires_approval(old.status) and new.status = old.status then
        new.status := case when new.stage_variant = 'dificil'
                           then 'dificil'::public.window_status
                           else 'borrador'::public.window_status end;
      end if;
    end if;

    if new.status <> old.status
       and not exists (select 1 from app.window_transitions t
                       where t.from_status = old.status and t.to_status = new.status) then
      raise exception 'invalid_transition: % -> %', old.status, new.status;
    end if;
  elsif tg_op = 'INSERT' then
    if new.status not in ('sin_momento', 'capturado', 'transcrito', 'borrador', 'marcado', 'listo', 'dificil') then
      raise exception 'invalid_initial_status: %', new.status;
    end if;
  end if;

  -- Approval gate: no approved / scheduled / delivered state without a matching approval.
  if app.status_requires_approval(new.status) and not app.window_has_valid_approval(new) then
    raise exception 'approval_required: % needs an approval record matching the current content',
      new.status;
  end if;

  -- Photo and recorded voice require consent on file (spec §4, §13).
  if new.photo_path is not null
     and (tg_op = 'INSERT' or new.photo_path is distinct from old.photo_path)
     and not app.student_has_consent(new.student_id, 'imagen') then
    raise exception 'consent_required: imagen';
  end if;
  if new.child_audio_path is not null
     and (tg_op = 'INSERT' or new.child_audio_path is distinct from old.child_audio_path)
     and not app.student_has_consent(new.student_id, 'voz') then
    raise exception 'consent_required: voz';
  end if;
  return new;
end
$$;
create trigger windows_guard before insert or update on public.windows
  for each row execute function app.windows_guard();
create trigger windows_no_delete before delete on public.windows
  for each row execute function app.forbid_mutation();

create function app.captures_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.photo_path is not null
     and (tg_op = 'INSERT' or new.photo_path is distinct from old.photo_path)
     and not app.student_has_consent(new.student_id, 'imagen') then
    raise exception 'consent_required: imagen';
  end if;
  return new;
end
$$;
create trigger captures_guard before insert or update on public.captures
  for each row execute function app.captures_guard();

-- Behind rows are part of the content: same lock and re-open rules as the window.
create function app.window_behind_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  w public.windows;
  wid uuid := coalesce(new.window_id, old.window_id);
begin
  select * into w from public.windows where id = wid;
  if app.status_is_delivered(w.status) then
    raise exception 'window_content_locked: delivered windows cannot be edited';
  end if;
  if tg_op = 'UPDATE' and new.window_id <> old.window_id then
    raise exception 'window_identity_immutable';
  end if;
  if app.status_requires_approval(w.status) then
    update public.windows
       set status = case when stage_variant = 'dificil' then 'dificil'::public.window_status
                         else 'borrador'::public.window_status end
     where id = wid;
  end if;
  return coalesce(new, old);
end
$$;
create trigger window_behind_guard before insert or update or delete on public.window_behind
  for each row execute function app.window_behind_guard();

-- A hard week is never drafted by the pipeline (spec §5: "never uses step 3").
create function app.draft_runs_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.windows w where w.id = new.window_id and w.stage_variant = 'dificil') then
    raise exception 'dificil_no_automatic_draft';
  end if;
  return new;
end
$$;
create trigger draft_runs_guard before insert on public.draft_runs
  for each row execute function app.draft_runs_guard();

-- ── Deliveries (E5) ────────────────────────────────────────────────────────────────────
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id),
  guardian_id uuid not null references public.guardians (id),
  -- The approval this delivery was released under (set by trigger, never by the caller).
  approval_id uuid not null references public.approvals (id),
  channel public.channel not null,
  attempt smallint not null default 1 check (attempt between 1 and 10),
  status public.delivery_status not null default 'pendiente',
  provider_id text check (char_length(provider_id) <= 200),
  error text check (char_length(error) <= 500),
  attempted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (window_id, guardian_id, channel, attempt)
);
create index deliveries_window_idx on public.deliveries (window_id);
create trigger deliveries_touch before update on public.deliveries
  for each row execute function app.touch_updated_at();

create function app.deliveries_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  w public.windows;
  a_id uuid;
begin
  if tg_op = 'UPDATE' then
    if (new.window_id, new.guardian_id, new.approval_id, new.channel, new.attempt)
       is distinct from (old.window_id, old.guardian_id, old.approval_id, old.channel, old.attempt) then
      raise exception 'delivery_identity_immutable';
    end if;
    return new;
  end if;

  select * into w from public.windows where id = new.window_id;
  if w.status not in ('programado', 'fallido', 'entregado', 'abierto', 'respondido') then
    raise exception 'delivery_not_scheduled: window is %', w.status;
  end if;
  select a.id into a_id from public.approvals a
   where a.window_id = w.id and a.content_hash = app.window_content_hash(w)
   order by a.approved_at desc limit 1;
  if a_id is null then
    raise exception 'approval_required: no approval matches the current content';
  end if;
  new.approval_id := a_id;

  if not exists (select 1 from public.guardian_students gs
                 where gs.guardian_id = new.guardian_id and gs.student_id = w.student_id
                   and gs.verified_at is not null and gs.revoked_at is null) then
    raise exception 'guardian_not_verified';
  end if;
  if new.channel = 'whatsapp' and not exists (
       select 1 from public.guardian_contacts gc
       join public.consents c on c.guardian_id = gc.guardian_id and c.kind = 'whatsapp'
                              and c.student_id = w.student_id and c.revoked_at is null
       where gc.guardian_id = new.guardian_id and gc.whatsapp_opt_in_at is not null) then
    raise exception 'consent_required: whatsapp';
  end if;
  return new;
end
$$;
create trigger deliveries_guard before insert or update on public.deliveries
  for each row execute function app.deliveries_guard();
create trigger deliveries_no_delete before delete on public.deliveries
  for each row execute function app.forbid_mutation();

-- ── Replies (E7) ───────────────────────────────────────────────────────────────────────
create table public.replies (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id),
  guardian_id uuid not null references public.guardians (id),
  audio_path text check (char_length(audio_path) <= 300),
  audio_seconds numeric(5, 2) check (audio_seconds > 0 and audio_seconds <= 60.5),
  transcript text check (char_length(transcript) <= 2000),
  text text check (char_length(text) between 1 and 1000),
  -- Guardian agreed that the tutor may propose it for the Mapa Personal (spec §9).
  mapa_agreement boolean not null default false,
  created_at timestamptz not null default now(),
  acknowledged_by uuid references public.staff (id),
  acknowledged_at timestamptz,
  check (audio_path is not null or text is not null),
  check ((acknowledged_by is null) = (acknowledged_at is null))
);
create index replies_window_idx on public.replies (window_id);
create index replies_guardian_idx on public.replies (guardian_id);

create function app.replies_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  w public.windows;
begin
  if tg_op = 'UPDATE' then
    if (new.window_id, new.guardian_id, new.audio_path, new.text, new.created_at, new.mapa_agreement)
       is distinct from (old.window_id, old.guardian_id, old.audio_path, old.text, old.created_at, old.mapa_agreement) then
      raise exception 'reply_immutable: only the transcript and acknowledgement may change';
    end if;
    return new;
  end if;
  -- Runs before RLS with definer rights: a caller replying outside their own family
  -- learns nothing about the window.
  if current_setting('role', true) is distinct from 'service_role'
     and not (app.is_guardian() and new.guardian_id = auth.uid()
              and exists (select 1 from public.guardian_students gs
                          join public.windows w2 on w2.student_id = gs.student_id
                          where w2.id = new.window_id and gs.guardian_id = auth.uid()
                            and gs.verified_at is not null and gs.revoked_at is null)) then
    raise exception 'permission denied: not a guardian of this student';
  end if;
  select * into w from public.windows where id = new.window_id;
  if not app.status_is_delivered(w.status) then
    raise exception 'reply_window_not_delivered';
  end if;
  if not exists (select 1 from public.guardian_students gs
                 where gs.guardian_id = new.guardian_id and gs.student_id = w.student_id
                   and gs.verified_at is not null and gs.revoked_at is null) then
    raise exception 'guardian_not_verified';
  end if;
  return new;
end
$$;
create trigger replies_guard before insert or update on public.replies
  for each row execute function app.replies_guard();
create trigger replies_no_delete before delete on public.replies
  for each row execute function app.forbid_mutation();

-- A reply moves the window to "respondido" (runs with definer rights: guardians cannot
-- update windows themselves).
create function app.replies_after_insert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.windows set status = 'respondido'
   where id = new.window_id and status in ('entregado', 'abierto');
  return null;
end
$$;
create trigger replies_after_insert after insert on public.replies
  for each row execute function app.replies_after_insert();

-- ── Hard-week protocol routing to Psicología (D-06) ───────────────────────────────────
create table public.psychology_referrals (
  id uuid primary key default gen_random_uuid(),
  window_id uuid not null references public.windows (id),
  student_id uuid not null references public.students (id),
  referred_by uuid not null references public.staff (id),
  reason text not null check (char_length(reason) between 3 and 300),
  created_at timestamptz not null default now(),
  acknowledged_by uuid references public.staff (id),
  acknowledged_at timestamptz
);
create index psychology_referrals_window_idx on public.psychology_referrals (window_id);

create function app.psychology_referrals_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.windows w
                 where w.id = new.window_id and w.student_id = new.student_id
                   and w.stage_variant = 'dificil') then
    raise exception 'referral_requires_hard_week_window';
  end if;
  if tg_op = 'UPDATE' and (new.window_id, new.student_id, new.referred_by, new.reason, new.created_at)
     is distinct from (old.window_id, old.student_id, old.referred_by, old.reason, old.created_at) then
    raise exception 'referral_immutable: only the acknowledgement may change';
  end if;
  return new;
end
$$;
create trigger psychology_referrals_guard before insert or update on public.psychology_referrals
  for each row execute function app.psychology_referrals_guard();

-- ── Global Secondary authorship (E9-01, D-07) ─────────────────────────────────────────
create table public.student_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  week_id uuid not null references public.weeks (id),
  moment text not null check (char_length(moment) between 3 and 220),
  question text check (char_length(question) <= 80),
  -- The student chooses whether this week's moment reaches the family.
  share_with_family boolean not null default false,
  status public.submission_status not null default 'borrador',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, week_id)
);
create trigger student_submissions_touch before update on public.student_submissions
  for each row execute function app.touch_updated_at();
