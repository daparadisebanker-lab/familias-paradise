-- 1006 · Bienestar: follow-up cases, private notes and dated follow-ups.
--
-- The most sensitive records of the app. Only Psychology reads or writes them: not the tutor
-- who referred the child, not coordination, leadership or the office, not the family. A case
-- opens only from something the person already reads: a referral, or a conversation they were
-- invited to. No change feed: not even the existence of a case leaves this area.

create table public.wellbeing_cases (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  referral_id uuid references public.psychology_referrals (id),
  conversation_id uuid references public.conversations (id),
  opened_by uuid not null references public.staff (id),
  opened_at timestamptz not null default now(),
  closed_by uuid references public.staff (id),
  closed_at timestamptz,
  check (num_nonnulls(referral_id, conversation_id) = 1),
  check ((closed_by is null) = (closed_at is null))
);
create unique index wellbeing_cases_open_idx on public.wellbeing_cases (student_id)
  where closed_at is null;

create table public.wellbeing_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.wellbeing_cases (id),
  author_id uuid not null references public.staff (id),
  body text not null check (char_length(body) between 3 and 2000),
  created_at timestamptz not null default now()
);
create index wellbeing_notes_case_idx on public.wellbeing_notes (case_id, created_at);

create table public.wellbeing_followups (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.wellbeing_cases (id),
  due_on date not null,
  what text not null check (char_length(what) between 3 and 160),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  done_by uuid references public.staff (id),
  done_at timestamptz,
  check ((done_by is null) = (done_at is null))
);
create index wellbeing_followups_case_idx on public.wellbeing_followups (case_id, due_on);

alter table public.wellbeing_cases enable row level security;
alter table public.wellbeing_cases force row level security;
alter table public.wellbeing_notes enable row level security;
alter table public.wellbeing_notes force row level security;
alter table public.wellbeing_followups enable row level security;
alter table public.wellbeing_followups force row level security;
revoke all on public.wellbeing_cases, public.wellbeing_notes, public.wellbeing_followups
  from anon, authenticated, public;
grant all on public.wellbeing_cases, public.wellbeing_notes, public.wellbeing_followups
  to service_role;
grant select, insert on public.wellbeing_cases, public.wellbeing_notes, public.wellbeing_followups
  to authenticated;
grant update (closed_by, closed_at) on public.wellbeing_cases to authenticated;
grant update (done_by, done_at) on public.wellbeing_followups to authenticated;

create policy wellbeing_cases_select on public.wellbeing_cases for select to authenticated
  using (app.has_staff_role('psychology'));
create policy wellbeing_cases_insert on public.wellbeing_cases for insert to authenticated
  with check (app.has_staff_role('psychology') and opened_by = auth.uid() and closed_at is null);
create policy wellbeing_cases_close on public.wellbeing_cases for update to authenticated
  using (app.has_staff_role('psychology'))
  with check (app.has_staff_role('psychology') and closed_by = auth.uid());
create policy wellbeing_notes_select on public.wellbeing_notes for select to authenticated
  using (app.has_staff_role('psychology'));
create policy wellbeing_notes_insert on public.wellbeing_notes for insert to authenticated
  with check (app.has_staff_role('psychology') and author_id = auth.uid());
create policy wellbeing_followups_select on public.wellbeing_followups for select to authenticated
  using (app.has_staff_role('psychology'));
create policy wellbeing_followups_insert on public.wellbeing_followups for insert to authenticated
  with check (app.has_staff_role('psychology') and created_by = auth.uid() and done_at is null);
create policy wellbeing_followups_done on public.wellbeing_followups for update to authenticated
  using (app.has_staff_role('psychology'))
  with check (app.has_staff_role('psychology') and done_by = auth.uid());

create function app.wellbeing_cases_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.referral_id is not null and not exists (
         select 1 from public.psychology_referrals r
          where r.id = new.referral_id and r.student_id = new.student_id) then
      raise exception 'wellbeing_origin_mismatch';
    end if;
    if new.conversation_id is not null and not exists (
         select 1 from public.conversations c
          where c.id = new.conversation_id and c.student_id = new.student_id
            and (auth.uid() is null or app.conversation_reads_from(c.id) is not null)) then
      raise exception 'wellbeing_origin_mismatch';
    end if;
    return new;
  end if;
  if old.closed_at is not null then
    raise exception 'wellbeing_case_closed';
  end if;
  if (new.id, new.student_id, new.referral_id, new.conversation_id, new.opened_by, new.opened_at)
     is distinct from
     (old.id, old.student_id, old.referral_id, old.conversation_id, old.opened_by, old.opened_at) then
    raise exception 'wellbeing_identity_immutable';
  end if;
  if new.closed_at is not null and exists (
       select 1 from public.wellbeing_followups f where f.case_id = new.id and f.done_at is null) then
    raise exception 'wellbeing_followup_pending';
  end if;
  return new;
end
$$;
create trigger wellbeing_cases_guard before insert or update on public.wellbeing_cases
  for each row execute function app.wellbeing_cases_guard();

-- Notes and follow-ups are written in an open case; the case row is locked so it cannot close
-- under them. A follow-up changes once, when it is done.
create function app.wellbeing_entry_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.wellbeing_cases c
                  where c.id = new.case_id and c.closed_at is null for update) then
    raise exception 'wellbeing_case_closed';
  end if;
  if tg_op = 'UPDATE' then
    if old.done_at is not null
       or (new.id, new.case_id, new.due_on, new.what, new.created_by, new.created_at)
          is distinct from
          (old.id, old.case_id, old.due_on, old.what, old.created_by, old.created_at) then
      raise exception 'wellbeing_identity_immutable';
    end if;
  end if;
  return new;
end
$$;
create trigger wellbeing_notes_guard before insert on public.wellbeing_notes
  for each row execute function app.wellbeing_entry_guard();
create trigger wellbeing_followups_guard before insert or update on public.wellbeing_followups
  for each row execute function app.wellbeing_entry_guard();
create trigger wellbeing_notes_no_change before update or delete on public.wellbeing_notes
  for each row execute function app.forbid_mutation();
create trigger wellbeing_cases_no_delete before delete on public.wellbeing_cases
  for each row execute function app.forbid_mutation();
create trigger wellbeing_followups_no_delete before delete on public.wellbeing_followups
  for each row execute function app.forbid_mutation();

-- Whose case it is: the child's name and section, for Psychology only (as 1004).
create function app.wellbeing_heads()
returns table (case_id uuid, first_name text, last_name text, section_name text, stage public.stage)
language sql stable security definer set search_path = ''
as $$
  select c.id, st.first_name, st.last_name, s.name, s.stage
    from public.wellbeing_cases c
    join public.students st on st.id = c.student_id
    join public.sections s on s.id = st.section_id
   where app.has_staff_role('psychology')
$$;

revoke all on function app.wellbeing_cases_guard() from public;
revoke all on function app.wellbeing_entry_guard() from public;
revoke all on function app.wellbeing_heads() from public;
grant execute on function app.wellbeing_cases_guard(), app.wellbeing_entry_guard(),
  app.wellbeing_heads() to authenticated, service_role;
