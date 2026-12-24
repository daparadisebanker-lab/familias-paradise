-- 1001 · Conversaciones (SIEWEB_REGISTER SW-06).
--
-- One conversation is between ONE guardian and the school about ONE child: another guardian
-- of the same child does not read it (as with replies). The section's tutor is always in it
-- (owner's decision, 24 Dec 2026: parents start with the tutor). Staff may invite another
-- staff member, who sees the earlier messages only if the inviter says so. Internal notes
-- are for the staff in the case, or for the people named in the note; a family can neither
-- read them nor learn that they exist. Nothing here sends anything outside the app.

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  guardian_id uuid not null references public.guardians (id),
  topic text not null check (topic in ('aprendizaje', 'asistencia', 'bienestar', 'convivencia', 'otro')),
  subject text not null check (char_length(subject) between 3 and 100),
  opened_by text not null check (opened_by in ('familia', 'colegio')),
  status text not null default 'abierta' check (status in ('abierta', 'cerrada')),
  -- Whose turn it is, and since when (the school's 24 hours count from here).
  waiting_on text check (waiting_on in ('colegio', 'familia')),
  waiting_since timestamptz,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  closed_at timestamptz,
  closed_by uuid references public.staff (id),
  check ((status = 'cerrada') = (closed_at is not null)),
  check ((waiting_on is null) = (waiting_since is null))
);
create index conversations_guardian_idx on public.conversations (guardian_id);
create index conversations_student_idx on public.conversations (student_id);

create table public.conversation_members (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id),
  staff_id uuid not null references public.staff (id),
  added_by uuid references public.staff (id),
  added_at timestamptz not null default now(),
  -- Null: reads the conversation from the start. Otherwise only what came from here on.
  sees_from timestamptz,
  left_at timestamptz
);
create unique index conversation_members_active_idx
  on public.conversation_members (conversation_id, staff_id) where left_at is null;
create index conversation_members_staff_idx on public.conversation_members (staff_id);

create table public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id),
  visibility text not null check (visibility in ('familia', 'interna')),
  author_guardian_id uuid references public.guardians (id),
  author_staff_id uuid references public.staff (id),
  body text not null check (char_length(body) between 1 and 2000),
  -- An internal note for these people only; null: for the staff in the conversation.
  note_to uuid[] check (cardinality(note_to) between 1 and 10),
  -- «Pedir una revisión»: the person asked, and the note that answers it.
  asks_staff_id uuid references public.staff (id),
  answers_id uuid references public.conversation_messages (id),
  created_at timestamptz not null default now(),
  check ((author_guardian_id is null) <> (author_staff_id is null)),
  check (author_guardian_id is null or visibility = 'familia'),
  check (visibility = 'interna'
         or (note_to is null and asks_staff_id is null and answers_id is null))
);
create index conversation_messages_idx on public.conversation_messages (conversation_id, created_at);

-- ── Who may read ──────────────────────────────────────────────────────────────────────
-- From when the signed-in staff member reads a conversation: -infinity (all of it), an
-- instant, or null (not in it). The child's current tutor always reads it all.
create function app.conversation_reads_from(p_conversation uuid) returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select min(x.since) from (
    select coalesce(m.sees_from, '-infinity'::timestamptz) as since
      from public.conversation_members m
     where app.is_staff() and m.conversation_id = p_conversation
       and m.staff_id = auth.uid() and m.left_at is null
    union all
    select '-infinity'::timestamptz
      from public.conversations c
      join public.students st on st.id = c.student_id
      join public.sections s on s.id = st.section_id
     where app.is_staff() and c.id = p_conversation and s.tutor_staff_id = auth.uid()
  ) x
$$;

-- Whether a staff member is in a conversation now (member or the child's tutor).
create function app.conversation_has_staff(p_conversation uuid, p_staff uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.conversation_members m
                  where m.conversation_id = p_conversation and m.staff_id = p_staff
                    and m.left_at is null)
      or exists (select 1 from public.conversations c
                   join public.students st on st.id = c.student_id
                   join public.sections s on s.id = st.section_id
                  where c.id = p_conversation and s.tutor_staff_id = p_staff)
$$;

create function app.is_my_conversation(p_conversation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.conversations c
                  where c.id = p_conversation and app.is_guardian()
                    and c.guardian_id = auth.uid()
                    and c.student_id in (select app.my_student_ids()))
$$;

alter table public.conversations enable row level security;
alter table public.conversations force row level security;
alter table public.conversation_members enable row level security;
alter table public.conversation_members force row level security;
alter table public.conversation_messages enable row level security;
alter table public.conversation_messages force row level security;
revoke all on public.conversations, public.conversation_members, public.conversation_messages
  from anon, authenticated, public;
grant all on public.conversations, public.conversation_members, public.conversation_messages
  to service_role;
grant select, insert on public.conversations, public.conversation_messages to authenticated;
grant select, insert on public.conversation_members to authenticated;
grant update (left_at) on public.conversation_members to authenticated;

create policy conversations_select on public.conversations for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid()
   and student_id in (select app.my_student_ids()))
  or (app.is_staff() and app.conversation_reads_from(id) is not null)
);
create policy conversations_insert on public.conversations for insert to authenticated with check (
  (opened_by = 'familia' and app.is_guardian() and guardian_id = auth.uid()
   and student_id in (select app.my_student_ids()))
  or (opened_by = 'colegio' and app.is_staff()
      and student_id in (select app.my_section_student_ids()))
);

-- The table is the staff's; a family reads who is in the conversation through
-- app.conversation_people (names and dates, nothing else).
create policy conversation_members_select on public.conversation_members for select to authenticated
  using (app.is_staff() and app.conversation_reads_from(conversation_id) is not null);
create policy conversation_members_insert on public.conversation_members for insert to authenticated
  with check (app.is_staff() and added_by = auth.uid() and left_at is null
              and app.conversation_reads_from(conversation_id) is not null
              -- Nobody shows more than they can read themselves.
              and coalesce(sees_from, '-infinity'::timestamptz)
                  >= app.conversation_reads_from(conversation_id));
create policy conversation_members_leave on public.conversation_members for update to authenticated
  using (app.is_staff() and app.conversation_reads_from(conversation_id) is not null
         and (staff_id = auth.uid() or added_by = auth.uid()))
  with check (staff_id = auth.uid() or added_by = auth.uid());

create policy conversation_messages_select on public.conversation_messages for select to authenticated
  using (
    (visibility = 'familia' and app.is_my_conversation(conversation_id))
    or (app.is_staff() and created_at >= app.conversation_reads_from(conversation_id)
        and (visibility = 'familia' or note_to is null or author_staff_id = auth.uid()
             or auth.uid() = any (note_to)))
  );
create policy conversation_messages_insert on public.conversation_messages for insert to authenticated
  with check (
    (visibility = 'familia' and author_guardian_id = auth.uid()
     and app.is_my_conversation(conversation_id))
    or (app.is_staff() and author_staff_id = auth.uid()
        and app.conversation_reads_from(conversation_id) is not null)
  );

-- ── Invariants ────────────────────────────────────────────────────────────────────────
create function app.conversations_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'abierta' or new.waiting_on is not null or new.last_message_at is not null then
    raise exception 'conversation_starts_open';
  end if;
  if not exists (select 1 from public.guardian_students gs
                  where gs.guardian_id = new.guardian_id and gs.student_id = new.student_id
                    and gs.verified_at is not null and gs.revoked_at is null) then
    raise exception 'guardian_not_verified';
  end if;
  if not exists (select 1 from public.students st join public.sections s on s.id = st.section_id
                  where st.id = new.student_id and st.active and s.tutor_staff_id is not null) then
    raise exception 'conversation_needs_tutor';
  end if;
  return new;
end
$$;
create trigger conversations_guard before insert on public.conversations
  for each row execute function app.conversations_guard();

-- The tutor first, always; and the staff member who opened it.
create function app.conversations_add_tutor() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.conversation_members (conversation_id, staff_id, added_by, added_at)
    select new.id, s.tutor_staff_id, null, new.created_at
      from public.students st join public.sections s on s.id = st.section_id
     where st.id = new.student_id;
  if app.is_staff() then
    insert into public.conversation_members (conversation_id, staff_id, added_by, added_at)
      values (new.id, auth.uid(), null, new.created_at)
      on conflict (conversation_id, staff_id) where left_at is null do nothing;
  end if;
  return null;
end
$$;
create trigger conversations_add_tutor after insert on public.conversations
  for each row execute function app.conversations_add_tutor();

create function app.conversation_members_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.staff s
                    where s.id = new.staff_id and s.active
                      and s.role in ('teacher', 'tutor', 'coordinator', 'psychology')) then
      raise exception 'member_not_available';
    end if;
    return new;
  end if;
  if old.left_at is not null or new.left_at is null
     or (new.id, new.conversation_id, new.staff_id, new.added_by, new.added_at, new.sees_from)
        is distinct from
        (old.id, old.conversation_id, old.staff_id, old.added_by, old.added_at, old.sees_from) then
    raise exception 'member_immutable: only left_at may be set, once';
  end if;
  return new;
end
$$;
create trigger conversation_members_guard before insert or update on public.conversation_members
  for each row execute function app.conversation_members_guard();

create function app.conversation_messages_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.note_to is not null and exists (
       select 1 from unnest(new.note_to) p
        where p is null or not app.conversation_has_staff(new.conversation_id, p)) then
    raise exception 'note_reader_not_in_conversation';
  end if;
  if new.asks_staff_id is not null then
    if new.asks_staff_id = new.author_staff_id
       or not app.conversation_has_staff(new.conversation_id, new.asks_staff_id)
       or (new.note_to is not null and not (new.asks_staff_id = any (new.note_to))) then
      raise exception 'review_not_possible';
    end if;
  end if;
  if new.answers_id is not null and not exists (
       select 1 from public.conversation_messages q
        where q.id = new.answers_id and q.conversation_id = new.conversation_id
          and q.asks_staff_id = new.author_staff_id) then
    raise exception 'review_answer_mismatch';
  end if;
  return new;
end
$$;
create trigger conversation_messages_guard before insert on public.conversation_messages
  for each row execute function app.conversation_messages_guard();

-- A message the family can read moves the turn. An internal note moves nothing the family
-- can see: not the state, not the time.
create function app.conversation_messages_turn() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.visibility = 'familia' then
    update public.conversations c
       set last_message_at = new.created_at,
           status = 'abierta', closed_at = null, closed_by = null,
           waiting_since = case
             when new.author_guardian_id is not null and c.waiting_on = 'colegio' then c.waiting_since
             else new.created_at end,
           waiting_on = case when new.author_guardian_id is not null then 'colegio' else 'familia' end
     where c.id = new.conversation_id;
  end if;
  return null;
end
$$;
create trigger conversation_messages_turn after insert on public.conversation_messages
  for each row execute function app.conversation_messages_turn();

create trigger conversations_no_delete before delete on public.conversations
  for each row execute function app.forbid_mutation();
create trigger conversation_members_no_delete before delete on public.conversation_members
  for each row execute function app.forbid_mutation();
create trigger conversation_messages_append_only before update or delete on public.conversation_messages
  for each row execute function app.forbid_mutation();

-- ── What each side may do beyond writing ──────────────────────────────────────────────
create function app.close_conversation(p_conversation uuid, p_at timestamptz) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if app.conversation_reads_from(p_conversation) is null then
    raise exception 'forbidden';
  end if;
  update public.conversations
     set status = 'cerrada', closed_at = p_at, closed_by = auth.uid(),
         waiting_on = null, waiting_since = null
   where id = p_conversation and status = 'abierta';
end
$$;

-- Who is, or was, in the conversation: what the family is told, and the staff too.
create function app.conversation_people(p_conversation uuid)
returns table (staff_id uuid, display_name text, role public.staff_role, is_tutor boolean,
               joined_at timestamptz, left_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (app.is_my_conversation(p_conversation)
          or app.conversation_reads_from(p_conversation) is not null) then
    return;
  end if;
  return query
    select t.id, t.display_name, t.role, coalesce(s.tutor_staff_id = t.id, false),
           m.added_at, m.left_at
      from public.conversation_members m
      join public.staff t on t.id = m.staff_id
      join public.conversations c on c.id = m.conversation_id
      join public.students st on st.id = c.student_id
      join public.sections s on s.id = st.section_id
     where m.conversation_id = p_conversation
     order by m.added_at, t.display_name;
end
$$;

revoke all on function app.conversation_reads_from(uuid) from public;
revoke all on function app.conversation_has_staff(uuid, uuid) from public;
revoke all on function app.is_my_conversation(uuid) from public;
revoke all on function app.conversations_guard() from public;
revoke all on function app.conversations_add_tutor() from public;
revoke all on function app.conversation_members_guard() from public;
revoke all on function app.conversation_messages_guard() from public;
revoke all on function app.conversation_messages_turn() from public;
revoke all on function app.close_conversation(uuid, timestamptz) from public;
revoke all on function app.conversation_people(uuid) from public;
-- app.conversation_has_staff answers about any conversation, so nobody signed in may call it.
grant execute on function app.conversation_has_staff(uuid, uuid) to service_role;
grant execute on function app.conversation_reads_from(uuid), app.is_my_conversation(uuid),
  app.conversations_guard(), app.conversations_add_tutor(), app.conversation_members_guard(),
  app.conversation_messages_guard(), app.conversation_messages_turn(),
  app.close_conversation(uuid, timestamptz), app.conversation_people(uuid)
  to authenticated, service_role;
