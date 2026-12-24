-- 1004 · Whose conversation it is, for whoever is in it.
--
-- Someone invited to a case (Psychology, a teacher of another section) cannot read the
-- child's row or the guardian's: the students and guardians policies do not open for a
-- conversation. This gives them the names on the case they were invited to, and nothing else.

create function app.conversation_heads()
returns table (conversation_id uuid, first_name text, last_name text, section_name text,
               stage public.stage, guardian_name text)
language sql stable security definer set search_path = ''
as $$
  select c.id, st.first_name, st.last_name, s.name, s.stage,
         coalesce(g.preferred_name, split_part(g.full_name, ' ', 1))
    from public.conversations c
    join public.students st on st.id = c.student_id
    join public.sections s on s.id = st.section_id
    join public.guardians g on g.id = c.guardian_id
   where app.is_my_conversation(c.id) or app.conversation_reads_from(c.id) is not null
$$;
revoke all on function app.conversation_heads() from public;
grant execute on function app.conversation_heads() to authenticated, service_role;
