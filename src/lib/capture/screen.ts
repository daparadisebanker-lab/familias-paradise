import "server-only";

import { withActor, type Tx } from "@/lib/db";
import type { StaffActor } from "@/lib/auth/guards";
import type { Stage } from "@/lib/domain/enums";
import { studentShortName } from "@/lib/format";

import { weekStateAt, type WeekState } from "./week";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Everything the capture screen shows, read under the teacher's rights (E2-01, E2-03,
 * E2-04): their sections, the open week, who still lacks a moment, who was absent, who has
 * gone two school weeks without a window, and the consent each student's family gave.
 */

export type StudentState = "falta" | "con_momento" | "ausente";

export interface CaptureStudent {
  id: string;
  firstName: string;
  shortName: string;
  state: StudentState;
  windowStatus: string | null;
  /** Image consent from every verified guardian: photo capture allowed. */
  imagen: boolean;
  /** Voice consent: the child's own recorded words allowed (Early Years). */
  voz: boolean;
  /** School weeks in a row without a delivered window (equity rule), when two or more. */
  weeksWithout: number | null;
}

export interface CaptureSection {
  id: string;
  name: string;
  stage: Stage;
}

export interface CaptureScreenData {
  sections: CaptureSection[];
  section: CaptureSection | null;
  week: {
    kind: WeekState["kind"];
    id: string | null;
    number: number | null;
    closesAt: string | null;
    nextStartsOn: string | null;
  };
  /** Whole section without classes this week (week_markers). */
  sectionOff: boolean;
  students: CaptureStudent[];
  counts: { withMoment: number; expected: number; absent: number; enrolled: number };
}

const ACTIVE_WINDOW = (status: string | null) =>
  status !== null && status !== "sin_momento" && status !== "descartado";

async function mySections(tx: Tx): Promise<CaptureSection[]> {
  return tx.query<CaptureSection & Record<string, unknown>>(
    `select s.id, s.name, s.stage from public.sections s
      where s.id in (select app.my_section_ids()) order by s.name`,
  );
}

/**
 * Students of this section with two or more school weeks in a row without a delivered window
 * (app.equity_gaps: the one definition, shared with the tutor panel and the dashboard). Only
 * weeks already sent at `now` count, so the week in progress is never a gap.
 */
async function equity(
  tx: Tx,
  weekId: string,
  section: CaptureSection,
  now: Date,
): Promise<Map<string, number>> {
  const rows = await tx.query<{
    student_id: string | null;
    weeks_without: number;
    section_name: string;
  }>("select student_id, weeks_without, section_name from app.equity_gaps($1, 2, $2)", [
    weekId,
    now,
  ]);
  return new Map(
    rows
      .filter((r) => r.student_id && r.section_name === section.name)
      .map((r) => [r.student_id!, Number(r.weeks_without)]),
  );
}

export async function loadCaptureScreen(
  actor: StaffActor,
  now: Date,
  sectionId?: string,
  /** `?estudiante=`: the review asked for a new recording; open that student's section. */
  studentId?: string,
): Promise<CaptureScreenData> {
  return withActor(actor, async (tx) => {
    const sections = await mySections(tx);
    let wanted = sectionId;
    if (!wanted && studentId && UUID.test(studentId)) {
      const own = await tx.maybeOne<{ section_id: string }>(
        `select section_id from public.students
          where id = $1 and section_id in (select app.my_section_ids())`,
        [studentId],
      );
      wanted = own?.section_id;
    }
    const section = sections.find((s) => s.id === wanted) ?? sections[0] ?? null;
    const state = await weekStateAt(tx, now);
    const weekRow = state.kind === "none" ? null : state.week;
    const next = state.kind === "open" ? null : state.next;
    const week = {
      kind: state.kind,
      id: weekRow?.id ?? null,
      number: weekRow?.number ?? null,
      closesAt: weekRow?.capture_closes_at.toISOString() ?? null,
      nextStartsOn: next?.starts_on ?? null,
    };
    const empty = { withMoment: 0, expected: 0, absent: 0, enrolled: 0 };
    if (!section)
      return { sections, section, week, sectionOff: false, students: [], counts: empty };

    const roster = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      imagen: boolean;
      voz: boolean;
    }>(
      `select st.id, st.first_name, st.last_name,
              app.student_has_consent(st.id, 'imagen') as imagen,
              app.student_has_consent(st.id, 'voz') as voz
         from public.students st
        where st.section_id = $1 and st.active
        order by st.first_name, st.last_name`,
      [section.id],
    );
    if (!weekRow) {
      return {
        sections,
        section,
        week,
        sectionOff: false,
        students: roster.map((r) => ({
          id: r.id,
          firstName: r.first_name,
          shortName: studentShortName(r.first_name, r.last_name),
          state: "falta" as const,
          windowStatus: null,
          imagen: r.imagen,
          voz: r.voz,
          weeksWithout: null,
        })),
        counts: { ...empty, enrolled: roster.length },
      };
    }

    const windows = new Map(
      (
        await tx.query<{ student_id: string; status: string }>(
          `select w.student_id, w.status from public.windows w
             join public.students st on st.id = w.student_id
            where w.week_id = $1 and st.section_id = $2`,
          [weekRow.id, section.id],
        )
      ).map((w) => [w.student_id, w.status]),
    );
    const markers = await tx.query<{ kind: string; student_id: string | null }>(
      `select kind, student_id from public.week_markers
        where week_id = $1 and (section_id = $2
              or student_id in (select id from public.students where section_id = $2))`,
      [weekRow.id, section.id],
    );
    const sectionOff = markers.some((m) => m.kind === "sin_clases_seccion");
    const absent = new Set(markers.filter((m) => m.kind === "ausente").map((m) => m.student_id));
    const gaps = await equity(tx, weekRow.id, section, now);

    const students: CaptureStudent[] = roster.map((r) => {
      const status = windows.get(r.id) ?? null;
      const state: StudentState = ACTIVE_WINDOW(status)
        ? "con_momento"
        : absent.has(r.id)
          ? "ausente"
          : "falta";
      return {
        id: r.id,
        firstName: r.first_name,
        shortName: studentShortName(r.first_name, r.last_name),
        state,
        windowStatus: status,
        imagen: r.imagen,
        voz: r.voz,
        weeksWithout: gaps.get(r.id) ?? null,
      };
    });
    const absentCount = students.filter((s) => s.state === "ausente").length;
    return {
      sections,
      section,
      week,
      sectionOff,
      students,
      counts: {
        withMoment: students.filter((s) => s.state === "con_momento").length,
        expected: students.length - absentCount,
        absent: absentCount,
        enrolled: students.length,
      },
    };
  });
}
