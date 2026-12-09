-- 0200 · Capture (E2): what a capture holds beyond the teacher's voice, and the rules the
-- database enforces for it whoever writes (the capture screen, the pipeline, the system).
--
--   * source: 'voz' (recorded on the device) or 'dictado_demo' (typed dictation, demo mode
--     only; the server refuses it otherwise and the row says so for ever).
--   * audio_mime and client_recorded_at: what the device sent and when it recorded it.
--   * Early Years (E2-06): the child's own words (recorded voice, needs voice consent) and a
--     photograph of the child's drawing (needs the same "only this child's work" confirmation
--     as a photo).
--   * Identity columns are immutable once written (a capture is a record of what was seen).

create type public.capture_source as enum ('voz', 'dictado_demo');

alter table public.captures
  add column source public.capture_source not null default 'voz',
  add column audio_mime text
    check (audio_mime in ('audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/wav')),
  add column client_recorded_at timestamptz,
  add column child_audio_path text check (char_length(child_audio_path) <= 300),
  add column child_audio_seconds numeric(5, 2)
    check (child_audio_seconds > 0 and child_audio_seconds <= 30.5),
  add column drawing_path text check (char_length(drawing_path) <= 300),
  -- Teacher confirmed the picture shows only the child's drawing (spec §13, D-04).
  add column drawing_only_child_work boolean not null default false,
  add constraint captures_drawing_confirmed check (drawing_path is null or drawing_only_child_work),
  add constraint captures_child_audio_seconds
    check ((child_audio_path is null) = (child_audio_seconds is null));

-- Same name as the 0004 guard so the existing trigger keeps calling it.
create or replace function app.captures_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  st_stage public.stage;
  wk public.weeks;
begin
  if tg_op = 'UPDATE' then
    if (new.student_id, new.staff_id, new.week_id, new.client_capture_id, new.created_at, new.source)
       is distinct from
       (old.student_id, old.staff_id, old.week_id, old.client_capture_id, old.created_at, old.source) then
      raise exception 'capture_identity_immutable';
    end if;
  else
    select * into wk from public.weeks where id = new.week_id;
    if wk.is_holiday then
      raise exception 'capture_holiday_week';
    end if;
    if not exists (select 1 from public.students s where s.id = new.student_id and s.active) then
      raise exception 'capture_student_inactive';
    end if;
  end if;

  -- Photo needs image consent (0004 rule, kept).
  if new.photo_path is not null
     and (tg_op = 'INSERT' or new.photo_path is distinct from old.photo_path)
     and not app.student_has_consent(new.student_id, 'imagen') then
    raise exception 'consent_required: imagen';
  end if;

  if new.child_audio_path is not null or new.drawing_path is not null then
    select sec.stage into st_stage
      from public.students s join public.sections sec on sec.id = s.section_id
     where s.id = new.student_id;
    if st_stage is distinct from 'early_years' then
      raise exception 'capture_early_years_only';
    end if;
  end if;

  -- The child's own recorded voice needs voice consent from every verified guardian.
  if new.child_audio_path is not null
     and (tg_op = 'INSERT' or new.child_audio_path is distinct from old.child_audio_path)
     and not app.student_has_consent(new.student_id, 'voz') then
    raise exception 'consent_required: voz';
  end if;
  return new;
end
$$;

revoke all on function app.captures_guard() from public;
grant execute on function app.captures_guard() to authenticated, service_role;

-- ── Re-record (E4-02 → E2): a new capture restarts the pipeline ───────────────────────
-- When the tutor asks for a new 30 s recording ('regrabar'), the capture that answers it
-- moves the window back to `capturado` so drafting runs again on the new transcript. An
-- approved window is first sent back to `borrador` (its approval no longer matches), so
-- nothing approved is ever re-drafted in place. Mirrored in src/lib/domain/window-state.ts.
insert into app.window_transitions (from_status, to_status) values
  ('borrador', 'capturado'), ('marcado', 'capturado'), ('listo', 'capturado');
