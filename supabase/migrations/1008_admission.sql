-- 1008 · Admission: a private invitation for a visiting family, and the first Momento.
--
-- The public site (paradise-tacna) keeps the request, the guided tour, the payment and the
-- documents. This is what happens around the child: before the visit, an invitation; after
-- it, one true thing the school saw, approved by a second person before the family reads it.
--
-- Prospective families are not guardians and have no account: their link is the credential
-- (src/lib/admission/token.ts), it expires, and they can delete everything themselves. So the
-- row holds the least that works: a first name, a grade, a day. No phone, no document, no
-- surname of the child. Nothing is written about a child without the family's consent.

create table public.admission_invitations (
  id uuid primary key default gen_random_uuid(),
  family_name text not null check (char_length(family_name) between 2 and 60),
  child_name text not null check (char_length(child_name) between 2 and 40),
  stage public.stage not null,
  -- 3, 4 or 5 (years) in Early Years; the grade in the other two.
  level smallint not null,
  entry_year smallint not null check (entry_year between 2026 and 2100),
  visit_at timestamptz not null,
  host_id uuid not null references public.staff (id),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  -- A new link replaces the old one.
  link_version smallint not null default 1 check (link_version > 0),
  expires_at timestamptz not null,
  visited_at timestamptz,
  -- Written by the family, through its link.
  confirmed_at timestamptz,
  family_words text check (char_length(family_words) between 2 and 280),
  consent_at timestamptz,
  consent_version text,
  opened_at timestamptz,
  check ((consent_at is null) = (consent_version is null)),
  check (expires_at > visit_at),
  check (case stage when 'early_years' then level between 3 and 5
                    when 'global_primary' then level between 1 and 6
                    else level between 1 and 5 end)
);
create index admission_invitations_visit_idx on public.admission_invitations (visit_at);

create table public.admission_moments (
  invitation_id uuid primary key references public.admission_invitations (id) on delete cascade,
  author_id uuid not null references public.staff (id),
  moment text not null check (char_length(moment) between 20 and 400),
  child_words text check (char_length(child_words) between 2 and 200),
  behind text not null check (char_length(behind) between 10 and 240),
  question text not null check (char_length(question) between 8 and 160),
  status text not null default 'borrador' check (status in ('borrador', 'en_revision', 'aprobado')),
  -- Goes up when a word changes: an approval names the version it read.
  version integer not null default 1,
  return_note text check (char_length(return_note) between 3 and 400),
  updated_at timestamptz not null default now(),
  approved_by uuid references public.staff (id),
  approved_at timestamptz,
  check ((status = 'aprobado') = (approved_at is not null)),
  check ((approved_by is null) = (approved_at is null)),
  check (approved_by is distinct from author_id)
);

-- Who works in admission: the office and leadership for every stage, a coordinator for theirs.
create function app.works_admission(p_stage public.stage) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.has_staff_role('admin', 'leadership')
      or (app.has_staff_role('coordinator')
          and exists (select 1 from public.coordinator_stages cs
                       where cs.staff_id = auth.uid() and cs.stage = p_stage
                         and cs.ended_at is null))
$$;

alter table public.admission_invitations enable row level security;
alter table public.admission_invitations force row level security;
alter table public.admission_moments enable row level security;
alter table public.admission_moments force row level security;
revoke all on public.admission_invitations, public.admission_moments
  from anon, authenticated, public;
grant all on public.admission_invitations, public.admission_moments to service_role;
grant select, insert, delete on public.admission_invitations to authenticated;
grant update (visit_at, host_id, visited_at, link_version, expires_at)
  on public.admission_invitations to authenticated;
grant select, insert on public.admission_moments to authenticated;
grant update (moment, child_words, behind, question, status, return_note, updated_at,
              approved_by, approved_at) on public.admission_moments to authenticated;

create policy admission_invitations_select on public.admission_invitations
  for select to authenticated using (app.works_admission(stage));
create policy admission_invitations_insert on public.admission_invitations
  for insert to authenticated with check (
    app.works_admission(stage) and created_by = auth.uid() and visited_at is null
    and confirmed_at is null and family_words is null and consent_at is null
    and opened_at is null);
create policy admission_invitations_update on public.admission_invitations
  for update to authenticated using (app.works_admission(stage))
  with check (app.works_admission(stage));
create policy admission_invitations_delete on public.admission_invitations
  for delete to authenticated using (app.works_admission(stage));

create policy admission_moments_select on public.admission_moments
  for select to authenticated using (exists (
    select 1 from public.admission_invitations i where i.id = invitation_id));
create policy admission_moments_insert on public.admission_moments
  for insert to authenticated with check (
    author_id = auth.uid() and status = 'borrador'
    and exists (select 1 from public.admission_invitations i where i.id = invitation_id));
create policy admission_moments_update on public.admission_moments
  for update to authenticated using (exists (
    select 1 from public.admission_invitations i where i.id = invitation_id))
  with check (exists (
    select 1 from public.admission_invitations i where i.id = invitation_id));

-- The gate. For everyone, jobs and scripts included.
create function app.admission_moments_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.admission_invitations%rowtype;
  changed boolean;
begin
  select * into inv from public.admission_invitations where id = new.invitation_id for update;
  if inv.consent_at is null then raise exception 'admission_consent_required'; end if;
  if inv.visited_at is null then raise exception 'admission_not_visited'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'borrador' then raise exception 'admission_starts_as_draft'; end if;
    new.version := 1;
    return new;
  end if;
  if old.status = 'aprobado' then raise exception 'admission_moment_final'; end if;
  if (new.invitation_id, new.author_id) is distinct from (old.invitation_id, old.author_id) then
    raise exception 'admission_identity_immutable';
  end if;
  changed := (new.moment, new.child_words, new.behind, new.question)
             is distinct from (old.moment, old.child_words, old.behind, old.question);
  new.version := old.version + case when changed then 1 else 0 end;
  if changed and auth.uid() is not null and auth.uid() <> old.author_id then
    raise exception 'admission_author_only';
  end if;
  if new.status = 'en_revision' and old.status = 'borrador'
     and auth.uid() is not null and auth.uid() <> old.author_id then
    raise exception 'admission_author_only';
  end if;
  if new.status = 'aprobado' then
    -- The exact words that were in review, approved by someone else who may.
    if old.status <> 'en_revision' or changed then raise exception 'admission_not_in_review'; end if;
    if not exists (select 1 from public.staff s
                    where s.id = new.approved_by and s.active and s.id <> old.author_id
                      and (s.role = 'leadership'
                           or (s.role = 'coordinator' and exists (
                                 select 1 from public.coordinator_stages cs
                                  where cs.staff_id = s.id and cs.stage = inv.stage
                                    and cs.ended_at is null))))
       or (auth.uid() is not null and new.approved_by <> auth.uid()) then
      raise exception 'admission_approver_refused';
    end if;
    new.return_note := null;
  end if;
  return new;
end
$$;
create trigger admission_moments_guard before insert or update on public.admission_moments
  for each row execute function app.admission_moments_guard();

-- What happened, by id: never a name or a word.
create function app.admission_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'admission_moments' then
    if tg_op = 'INSERT' or new.status <> old.status then
      perform app.audit('admission.moment.' || new.status, 'admission_invitations',
                        new.invitation_id, jsonb_build_object('version', new.version));
    end if;
  elsif tg_op = 'DELETE' then
    perform app.audit('admission.deleted', 'admission_invitations', old.id);
    return old;
  elsif tg_op = 'INSERT' then
    perform app.audit('admission.invited', 'admission_invitations', new.id);
  elsif new.consent_at is distinct from old.consent_at then
    perform app.audit('admission.consent', 'admission_invitations', new.id,
                      jsonb_build_object('granted', new.consent_at is not null,
                                         'version', new.consent_version));
  end if;
  return new;
end
$$;
create trigger admission_invitations_audit after insert or update or delete
  on public.admission_invitations for each row execute function app.admission_audit();
create trigger admission_moments_audit after insert or update on public.admission_moments
  for each row execute function app.admission_audit();

revoke all on function app.works_admission(public.stage) from public;
revoke all on function app.admission_moments_guard() from public;
revoke all on function app.admission_audit() from public;
grant execute on function app.works_admission(public.stage), app.admission_moments_guard(),
  app.admission_audit() to authenticated, service_role;
