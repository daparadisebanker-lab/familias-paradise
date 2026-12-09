-- 0800 · Leadership insights (E12-02, E12-04, E14-07; spec §14).
--
-- Leadership and coordination read aggregates only, through the security-definer functions
-- below. None of them returns window content, reply content, a guardian or a family. The
-- only function that returns student names is app.insights_equity_names, and only to a
-- coordinator for the stages assigned to them (coordinator_stages).

-- ── Which stages each coordinator looks after ─────────────────────────────────────────
create table public.coordinator_stages (
  staff_id uuid not null references public.staff (id) on delete cascade,
  stage public.stage not null,
  granted_by uuid references public.staff (id),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  primary key (staff_id, stage)
);

alter table public.coordinator_stages enable row level security;
alter table public.coordinator_stages force row level security;
revoke all on public.coordinator_stages from anon, authenticated, public;
grant all on public.coordinator_stages to service_role;
grant select, insert on public.coordinator_stages to authenticated;
grant update (ended_at) on public.coordinator_stages to authenticated;
create policy coordinator_stages_select on public.coordinator_stages for select to authenticated
  using (app.is_school_wide_staff());
create policy coordinator_stages_admin_insert on public.coordinator_stages for insert to authenticated
  with check (app.has_staff_role('admin') and granted_by = auth.uid()
              and exists (select 1 from public.staff s where s.id = staff_id and s.role = 'coordinator'));
create policy coordinator_stages_admin_end on public.coordinator_stages for update to authenticated
  using (app.has_staff_role('admin')) with check (app.has_staff_role('admin'));

-- Stages the actor may see in the insights: every stage for leadership, the assigned
-- stages for a coordinator, none for anyone else.
create function app.insights_stages() returns setof public.stage
language sql stable security definer set search_path = ''
as $$
  select unnest(enum_range(null::public.stage)) where app.has_staff_role('leadership')
  union
  select cs.stage from public.coordinator_stages cs
   where app.has_staff_role('coordinator') and cs.staff_id = auth.uid() and cs.ended_at is null
$$;

-- ── Per week and section: counts only ─────────────────────────────────────────────────
create function app.insights_rows(p_weeks uuid[])
returns table (
  week_id uuid, section_id uuid, section_name text, stage public.stage,
  enrolled integer, absent integer, no_classes boolean,
  with_moment integer, delivered integer, opened integer, opened_before_monday integer,
  replied integer, approved_by_deadline integer, pending_at_deadline integer,
  failed_deliveries integer, without_channel integer,
  drafted integer, first_pass integer,
  captures integer, capture_seconds_median numeric, review_minutes numeric,
  cost_usd_micros bigint
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not app.has_staff_role('coordinator', 'leadership') then
    raise exception 'forbidden: insights are for coordination and leadership';
  end if;
  return query
  with wk as (
    select w.id, w.starts_on, w.send_at from public.weeks w
     where w.id = any (p_weeks) and not w.is_holiday
  ),
  sec as (
    select s.id, s.name, s.stage from public.sections s
     where s.stage in (select app.insights_stages())
  ),
  st as (
    select x.id, x.section_id from public.students x
     where x.active and x.section_id in (select sec.id from sec)
  ),
  win as (
    select w.id, w.week_id, w.status, w.moment, w.opened_at, st.section_id
      from public.windows w join st on st.id = w.student_id
     where w.week_id in (select wk.id from wk)
  )
  select wk.id, sec.id, sec.name, sec.stage,
         (select count(*) from st where st.section_id = sec.id)::int,
         (select count(*) from public.week_markers m join st on st.id = m.student_id
           where m.week_id = wk.id and st.section_id = sec.id and m.kind = 'ausente')::int,
         exists (select 1 from public.week_markers m
                  where m.week_id = wk.id and m.section_id = sec.id and m.kind = 'sin_clases_seccion'),
         agg.with_moment, agg.delivered, agg.opened, agg.opened_before_monday, agg.replied,
         agg.approved_by_deadline, agg.pending_at_deadline, agg.failed, agg.without_channel,
         agg.drafted, agg.first_pass,
         cap.n, cap.median, rev.minutes, cost.micros
    from wk cross join sec
    cross join lateral (
      select
        count(*) filter (where win.status not in ('sin_momento', 'descartado'))::int as with_moment,
        count(*) filter (where win.status in ('entregado', 'abierto', 'respondido'))::int as delivered,
        count(*) filter (where win.status in ('entregado', 'abierto', 'respondido')
                           and win.opened_at is not null)::int as opened,
        count(*) filter (where win.status in ('entregado', 'abierto', 'respondido')
                           and win.opened_at < ((wk.starts_on + 7)::timestamp at time zone 'America/Lima'))::int
          as opened_before_monday,
        count(*) filter (where exists (select 1 from public.replies r where r.window_id = win.id))::int as replied,
        count(*) filter (where exists (select 1 from public.approvals a
                                        where a.window_id = win.id and a.approved_at <= wk.send_at))::int
          as approved_by_deadline,
        count(*) filter (where win.moment is not null and win.status <> 'descartado'
                           and not exists (select 1 from public.approvals a
                                            where a.window_id = win.id and a.approved_at <= wk.send_at))::int
          as pending_at_deadline,
        count(*) filter (where exists (select 1 from public.deliveries d
                                        where d.window_id = win.id and d.status = 'fallido'))::int as failed,
        count(*) filter (where win.status not in ('sin_momento', 'descartado') and exists (
          select 1 from public.guardian_students gs
            join public.windows w2 on w2.id = win.id and w2.student_id = gs.student_id
            left join public.guardian_contacts gc on gc.guardian_id = gs.guardian_id
           where gs.verified_at is not null and gs.revoked_at is null
             and gc.email is null
             and not (gc.phone_e164 is not null and gc.whatsapp_opt_in_at is not null
                      and exists (select 1 from public.consents c
                                   where c.guardian_id = gs.guardian_id and c.student_id = gs.student_id
                                     and c.kind = 'whatsapp' and c.revoked_at is null)))
        )::int as without_channel,
        count(*) filter (where exists (select 1 from public.draft_runs r
                                        where r.window_id = win.id and r.outcome <> 'error'))::int as drafted,
        count(*) filter (where (select r.outcome from public.draft_runs r
                                 where r.window_id = win.id and r.outcome <> 'error'
                                 order by r.created_at limit 1) = 'listo')::int as first_pass
      from win where win.week_id = wk.id and win.section_id = sec.id
    ) agg
    cross join lateral (
      select count(c.id)::int as n,
             (percentile_cont(0.5) within group (order by c.audio_seconds))::numeric as median
        from public.captures c join st on st.id = c.student_id
       where c.week_id = wk.id and st.section_id = sec.id and c.audio_seconds is not null
    ) cap
    cross join lateral (
      -- Friday review: from the first to the last approval of that Friday, in minutes.
      select round((extract(epoch from max(a.approved_at) - min(a.approved_at)) / 60)::numeric, 0) as minutes
        from public.approvals a join win on win.id = a.window_id
       where win.week_id = wk.id and win.section_id = sec.id
         and (a.approved_at at time zone 'America/Lima')::date = wk.starts_on + 4
         and a.approved_at <= wk.send_at
    ) rev
    cross join lateral (
      select coalesce(sum(r.cost_usd_micros), 0)::bigint as micros
        from public.draft_runs r join win on win.id = r.window_id
       where win.week_id = wk.id and win.section_id = sec.id
    ) cost
   order by wk.starts_on, sec.stage, sec.name;
end
$$;

-- The last p_count school weeks up to p_week, totals per week (trend as rows).
create function app.insights_trend(p_week uuid, p_count integer default 8)
returns table (
  week_id uuid, number smallint, starts_on date, ends_on date, send_at timestamptz,
  enrolled integer, with_moment integer, delivered integer, opened_before_monday integer,
  replied integer, drafted integer, first_pass integer, failed_deliveries integer
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_weeks uuid[];
begin
  if not app.has_staff_role('coordinator', 'leadership') then
    raise exception 'forbidden: insights are for coordination and leadership';
  end if;
  select array_agg(x.id) into v_weeks from (
    select w.id from public.weeks w, public.weeks t
     where t.id = p_week and w.school_year = t.school_year and w.number <= t.number
       and not w.is_holiday
     order by w.number desc limit greatest(1, least(coalesce(p_count, 8), 40))
  ) x;
  return query
  select wk.id, wk.number, wk.starts_on, wk.ends_on, wk.send_at,
         sum(r.enrolled)::int, sum(r.with_moment)::int, sum(r.delivered)::int,
         sum(r.opened_before_monday)::int, sum(r.replied)::int, sum(r.drafted)::int,
         sum(r.first_pass)::int, sum(r.failed_deliveries)::int
    from app.insights_rows(v_weeks) r join public.weeks wk on wk.id = r.week_id
   group by wk.id, wk.number, wk.starts_on, wk.ends_on, wk.send_at
   order by wk.number desc;
end
$$;

-- ── Equity (spec §13, §14): consecutive school weeks without a delivered window ───────
-- The ONE definition of the equity gap, used by the capture screen, the tutor panel, the
-- leadership dashboard and the Monday report:
--   * a school week counts once its windows have been sent: weeks of the same school year up
--     to and including p_week whose send_at <= p_as_of (null p_as_of: through p_week, for a
--     week already reported on);
--   * holiday weeks, weeks the student was marked absent and weeks the section had no classes
--     never count;
--   * the count is the run of such weeks since the student's last delivered window.
-- Internal: returns student ids. Callable only by the definer functions below (and the
-- system), never by a signed-in person.
create function app.insights_gaps(p_week uuid, p_min_weeks integer, p_as_of timestamptz default null)
returns table (student_id uuid, display_name text, section_id uuid, section_name text,
               stage public.stage, weeks_without integer)
language sql stable security definer set search_path = ''
as $$
  with target as (select w.school_year, w.number from public.weeks w where w.id = p_week),
  countable as (
    select wk.id, wk.number from public.weeks wk, target t
     where wk.school_year = t.school_year and wk.number <= t.number and not wk.is_holiday
       and (p_as_of is null or wk.send_at <= p_as_of)
  ),
  last_seen as (
    select st.id as sid, st.section_id, max(c.number) as last_number
      from public.students st
      left join public.windows w on w.student_id = st.id
        and w.status in ('entregado', 'abierto', 'respondido')
      left join countable c on c.id = w.week_id
     where st.active
     group by st.id, st.section_id
  ),
  counted as (
    select ls.sid, ls.section_id,
           (select count(*) from countable c
             where c.number > coalesce(ls.last_number, 0)
               and not exists (select 1 from public.week_markers m
                                where m.week_id = c.id
                                  and (m.student_id = ls.sid or m.section_id = ls.section_id)))::int as n
      from last_seen ls
  )
  select st.id, st.first_name || ' ' || left(st.last_name, 1) || '.', s.id, s.name, s.stage, c.n
    from counted c
    join public.students st on st.id = c.sid
    join public.sections s on s.id = c.section_id
   where c.n >= greatest(coalesce(p_min_weeks, 2), 1)
$$;

-- Counts per section, for leadership and coordination within their stages.
create function app.insights_equity(p_week uuid, p_min_weeks integer default 2,
                                    p_as_of timestamptz default null)
returns table (section_id uuid, section_name text, stage public.stage, students integer)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not app.has_staff_role('coordinator', 'leadership') then
    raise exception 'forbidden: insights are for coordination and leadership';
  end if;
  return query
  select s.id, s.name, s.stage, count(g.student_id)::int
    from public.sections s
    left join app.insights_gaps(p_week, p_min_weeks, p_as_of) g on g.section_id = s.id
   where s.stage in (select app.insights_stages())
   group by s.id, s.name, s.stage
   order by s.stage, s.name;
end
$$;

-- Names (first name and initial), only for a coordinator, only for their stages.
create function app.insights_equity_names(p_week uuid, p_min_weeks integer default 2,
                                          p_as_of timestamptz default null)
returns table (student_id uuid, display_name text, section_name text, stage public.stage,
               weeks_without integer)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not app.has_staff_role('coordinator') then
    raise exception 'forbidden: names are for the coordinator of the stage';
  end if;
  return query
  select g.student_id, g.display_name, g.section_name, g.stage, g.weeks_without
    from app.insights_gaps(p_week, p_min_weeks, p_as_of) g
   where g.stage in (select cs.stage from public.coordinator_stages cs
                      where cs.staff_id = auth.uid() and cs.ended_at is null)
   order by g.weeks_without desc, g.section_name, g.display_name;
end
$$;

-- Replaces the foundation's app.equity_gaps (0006), which counted only weeks before p_week,
-- ignored absences, refused teachers and returned names to leadership. Same rule as the
-- insights now (app.insights_gaps). Who gets what:
--   tutors and teachers: their own sections (app.my_section_ids()), with names;
--   coordinators: every section, names only within their coordinator_stages;
--   leadership: every section, counts only (student_id and display_name are null);
--   anyone else: forbidden.
drop function app.equity_gaps(uuid, integer);
create function app.equity_gaps(p_week uuid, p_min_weeks integer default 2,
                                p_as_of timestamptz default null)
returns table (student_id uuid, display_name text, section_name text, weeks_without integer)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not app.has_staff_role('tutor', 'teacher', 'coordinator', 'leadership') then
    raise exception 'forbidden';
  end if;
  return query
  with g as (
    select x.*,
           (x.section_id in (select app.my_section_ids())
            or x.stage in (select cs.stage from public.coordinator_stages cs
                            where app.has_staff_role('coordinator') and cs.staff_id = auth.uid()
                              and cs.ended_at is null)) as named
      from app.insights_gaps(p_week, p_min_weeks, p_as_of) x
  )
  select case when g.named then g.student_id end,
         case when g.named then g.display_name end,
         g.section_name, g.weeks_without
    from g
   where app.has_staff_role('coordinator', 'leadership')
      or g.section_id in (select app.my_section_ids())
   order by g.weeks_without desc, g.section_name, g.display_name;
end
$$;

-- ── Cost (E14-07): recorded run costs for weeks sent between two instants, within the actor's stages ─
create function app.insights_cost(p_from timestamptz, p_to timestamptz)
returns table (runs integer, windows integer, cost_usd_micros bigint)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not app.has_staff_role('coordinator', 'leadership') then
    raise exception 'forbidden: insights are for coordination and leadership';
  end if;
  return query
  select count(r.id)::int, count(distinct r.window_id)::int,
         coalesce(sum(r.cost_usd_micros), 0)::bigint
    from public.draft_runs r
    join public.windows w on w.id = r.window_id
    join public.students st on st.id = w.student_id
    join public.sections s on s.id = st.section_id
    join public.weeks wk on wk.id = w.week_id
   -- A run counts in the month its window's week is sent, so a re-draft on
   -- Monday still lands in the month of the window it served.
   where wk.send_at >= p_from and wk.send_at < p_to
     and s.stage in (select app.insights_stages());
end
$$;

revoke all on function app.insights_stages() from public;
revoke all on function app.insights_rows(uuid[]) from public;
revoke all on function app.insights_trend(uuid, integer) from public;
revoke all on function app.insights_gaps(uuid, integer, timestamptz) from public, authenticated;
revoke all on function app.insights_equity(uuid, integer, timestamptz) from public;
revoke all on function app.insights_equity_names(uuid, integer, timestamptz) from public;
revoke all on function app.equity_gaps(uuid, integer, timestamptz) from public, anon;
revoke all on function app.insights_cost(timestamptz, timestamptz) from public;
grant execute on function app.insights_stages() to authenticated, service_role;
grant execute on function app.insights_rows(uuid[]) to authenticated, service_role;
grant execute on function app.insights_trend(uuid, integer) to authenticated, service_role;
grant execute on function app.insights_gaps(uuid, integer, timestamptz) to service_role;
grant execute on function app.insights_equity(uuid, integer, timestamptz) to authenticated, service_role;
grant execute on function app.insights_equity_names(uuid, integer, timestamptz) to authenticated, service_role;
grant execute on function app.equity_gaps(uuid, integer, timestamptz) to authenticated, service_role;
grant execute on function app.insights_cost(timestamptz, timestamptz) to authenticated, service_role;
