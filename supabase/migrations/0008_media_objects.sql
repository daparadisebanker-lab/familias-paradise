-- 0008 · Private media in the database (MediaStore adapter "database").
--
-- For a hosted demo with no object storage: audio and images live as bytea rows. Nobody
-- signed in reads or writes them directly; the app reads an object as the system only
-- after verifying a signed URL minted for a caller who passed row-level security on the
-- row that references it (src/app/media/[...key]/route.ts). Fictional data only.

create table public.media_objects (
  key text primary key
    check (char_length(key) between 3 and 281 and key ~ '^[a-z0-9][a-z0-9/_.-]+$' and key not like '%..%' and key not like '%//%'),
  content_type text not null check (char_length(content_type) between 3 and 120),
  bytes bytea not null check (octet_length(bytes) <= 26214400),
  created_at timestamptz not null default now()
);

alter table public.media_objects enable row level security;
alter table public.media_objects force row level security;
revoke all on public.media_objects from public, anon, authenticated;
grant all on public.media_objects to service_role;
