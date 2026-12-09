-- 0300 · Drafting pipeline (E3): what each run decided and why (E3-05, E3-08).
-- draft_runs already records prompt version, model, tokens, cost and latency (0004). The
-- pipeline also records, per run: the result of each check, the one-line reason and the
-- one suggested fix shown in the review list (V08), the sensitive-topic categories that
-- routed a capture to a hard week, the adapters used, cache usage, and the trigger.
-- No new table: the RLS policies of 0006 (section staff read, nobody else) still apply.

alter table public.draft_runs
  add column checks jsonb not null default '{}'::jsonb
    check (jsonb_typeof(checks) = 'object'),
  add column reason text check (char_length(reason) <= 160),
  add column suggestion text check (char_length(suggestion) <= 220),
  add column sensitive_categories text[] not null default '{}'
    check (sensitive_categories <@ array['salud', 'disciplina', 'situacion_familiar', 'conflicto', 'seguridad']::text[]),
  add column sensitive_by text check (sensitive_by in ('rule', 'model', 'output', 'screen_unavailable')),
  add column drafter text check (char_length(drafter) <= 40),
  add column transcriber text check (char_length(transcriber) <= 40),
  add column cache_read_tokens integer check (cache_read_tokens >= 0),
  add column cache_write_tokens integer check (cache_write_tokens >= 0),
  add column dropped_rows smallint not null default 0 check (dropped_rows between 0 and 10),
  add column injection_found boolean not null default false,
  add column drafter_called boolean not null default false,
  add column trigger text not null default 'job'
    check (trigger in ('job', 'capture', 'student', 'manual', 'review'));

-- Retries look up failed runs per capture.
create index draft_runs_capture_idx on public.draft_runs (capture_id, outcome);
