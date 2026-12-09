-- 0005 · Sign-in primitives, sessions, the messaging outbox, job runs and the audit log.
-- None of these hold secrets in clear: codes and link tokens are stored as HMAC digests.

create table public.auth_codes (
  id uuid primary key default gen_random_uuid(),
  -- Null subject: the destination is unknown. A row is still written (with a random code
  -- nobody receives) so rate limits and timing look the same as for a real person.
  subject_kind public.subject_kind,
  subject_id uuid,
  channel public.channel not null,
  -- Lowercased, normalised destination digest: rate limits without storing the address twice.
  destination_hash text not null check (destination_hash ~ '^[0-9a-f]{64}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts smallint not null default 0 check (attempts >= 0),
  max_attempts smallint not null default 5 check (max_attempts between 1 and 10),
  consumed_at timestamptz,
  check (expires_at > created_at),
  check ((subject_kind is null) = (subject_id is null))
);
create index auth_codes_subject_idx on public.auth_codes (subject_kind, subject_id, created_at desc);
create index auth_codes_destination_idx on public.auth_codes (destination_hash, created_at desc);

-- Per-guardian signed links sent by WhatsApp / e-mail (E5-04). Single use.
create table public.access_links (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  -- Where the link lands after the exchange (a window, or the family home).
  window_id uuid references public.windows (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  check (expires_at > created_at)
);
create index access_links_guardian_idx on public.access_links (guardian_id, created_at desc);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  subject_kind public.subject_kind not null,
  subject_id uuid not null,
  created_via text not null check (created_via in ('code', 'link', 'demo')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at)
);
create index sessions_subject_idx on public.sessions (subject_kind, subject_id);

-- Messenger fixture adapter writes here; /dev/outbox reads it. Real adapters may also
-- record provider ids here for idempotency.
create table public.outbox (
  id uuid primary key default gen_random_uuid(),
  channel public.channel not null,
  to_address text not null check (char_length(to_address) <= 200),
  template text not null check (char_length(template) between 1 and 80),
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text unique check (char_length(idempotency_key) <= 200),
  adapter text not null check (char_length(adapter) <= 40),
  created_at timestamptz not null default now()
);
create index outbox_created_idx on public.outbox (created_at desc);

-- Every scheduled job is idempotent and logged (CLAUDE.md).
create table public.job_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null check (char_length(job) between 1 and 80),
  idempotency_key text not null check (char_length(idempotency_key) between 1 and 200),
  status public.job_status not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  detail jsonb not null default '{}'::jsonb,
  error text check (char_length(error) <= 1000),
  unique (job, idempotency_key)
);

-- Append-only record of who did what. No personal content in `detail`: ids and codes only.
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_kind text not null check (actor_kind in ('guardian', 'staff', 'student', 'system', 'anonymous')),
  actor_id uuid,
  actor_role text check (char_length(actor_role) <= 40),
  action text not null check (char_length(action) between 3 and 80),
  entity text check (char_length(entity) <= 60),
  entity_id uuid,
  detail jsonb not null default '{}'::jsonb
);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);
create index audit_log_at_idx on public.audit_log (at desc);
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function app.forbid_mutation();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function app.forbid_mutation();

-- Audit entries written from inside the database (security-definer functions).
create function app.audit(p_action text, p_entity text, p_entity_id uuid, p_detail jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor_kind, actor_id, actor_role, action, entity, entity_id, detail)
  values (
    -- current_setting('role') is the role chosen with SET ROLE, unchanged by SECURITY DEFINER.
    coalesce(auth.jwt() ->> 'app_kind',
             case when current_setting('role', true) = 'service_role' then 'system' else 'anonymous' end),
    auth.uid(),
    nullif(auth.jwt() ->> 'app_staff_role', ''),
    p_action, p_entity, p_entity_id, coalesce(p_detail, '{}'::jsonb)
  )
$$;
