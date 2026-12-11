-- 0009 · Which version of the fictional seed is loaded (hosted demo only).
--
-- One row, written by the seed (src/seed/version.ts). `pnpm db:hosted` compares it with the
-- code's SEED_VERSION and, only when FAMILIAS_DEMO=1 and FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1,
-- clears the demo data and loads the new seed (ARCHITECTURE.md §14). Nobody signed in reads
-- or writes it.

create table public.demo_seed (
  id boolean primary key default true check (id),
  version text not null check (char_length(version) between 1 and 40),
  seeded_at timestamptz not null default now()
);

alter table public.demo_seed enable row level security;
alter table public.demo_seed force row level security;
revoke all on public.demo_seed from public, anon, authenticated;
grant all on public.demo_seed to service_role;
