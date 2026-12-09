import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { StaffActor } from "@/lib/admin/actor";
import { listAudit } from "@/lib/admin/audit";
import {
  createSchoolYear,
  instantToLimaLocal,
  limaLocalToInstant,
  listWeeks,
  updateWeek,
} from "@/lib/admin/calendar";
import { listPendingLinks, revokeLink, verifyLink } from "@/lib/admin/links";
import {
  addAssignment,
  endAssignment,
  listSections,
  listStaff,
  listStudents,
  setStudentPronoun,
  setTutor,
  updateStaff,
  withdrawStudent,
} from "@/lib/admin/people";
import { listRequests, resolveRequest } from "@/lib/admin/requests";
import {
  getRetention,
  runCaptureAudioRetention,
  updateRetention,
  RETENTION_JOB,
} from "@/lib/admin/retention";
import { listTextVersions, publishTextVersion } from "@/lib/admin/texts";
import { requestDeletion } from "@/lib/consent/account";
import { loadThread } from "@/lib/family/queries";
import type { GuardianActor } from "@/lib/consent/service";
import { createSession } from "@/lib/auth/sessions";
import { runJob } from "@/lib/jobs/run";
import { JOBS } from "@/lib/jobs";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const admin = () => db.actors.staff("karen") as StaffActor;
const staff = (k: string) => db.actors.staff(k) as StaffActor;
const now = () => db.clock.now();
const REFUSED = /row-level security|permission denied|link_not_pending|not_found|forbidden/;

describe("role boundaries: only the admin runs console actions", () => {
  for (const k of ["lucia", "andres", "rosa", "teresa", "mariela"]) {
    it(`${k} cannot verify links, change sections, publish texts, edit weeks or resolve requests`, async () => {
      const s = staff(k);
      await expect(
        verifyLink(
          s,
          { guardianId: SEED.guardians.pedro_ramos!, studentId: SEED.students.camila! },
          now(),
        ),
      ).rejects.toThrow(REFUSED);
      // Tutors read their section's links (foundation RLS), never the contacts behind them.
      expect((await listPendingLinks(s)).every((r) => r.phone === null && r.email === null)).toBe(
        true,
      );
      await setTutor(s, { sectionId: SEED.sections["4b"]!, staffId: SEED.staff.andres! });
      const sec = await db.system((tx) =>
        tx.one<{ tutor_staff_id: string }>(
          "select tutor_staff_id from public.sections where id = $1",
          [SEED.sections["4b"]],
        ),
      );
      expect(sec.tutor_staff_id).toBe(SEED.staff.lucia);
      await expect(
        publishTextVersion(s, {
          kind: "datos",
          version: "9.0",
          title: "Prueba",
          body: "Texto de prueba suficientemente largo.",
        }),
      ).rejects.toThrow(REFUSED);
      const week = SEED.week(20);
      await updateWeek(s, {
        weekId: week,
        captureClosesAt: "2027-07-16T10:00",
        sendAt: "2027-07-16T11:00",
        isHoliday: false,
      });
      const w = await db.system((tx) =>
        tx.one<{ send_at: Date }>("select send_at from public.weeks where id = $1", [week]),
      );
      expect(instantToLimaLocal(w.send_at)).toBe("2027-07-16T16:00");
      expect(await listRequests(s)).toEqual([]);
      expect(await listAudit(s, {})).toEqual([]);
      await expect(
        withdrawStudent(s, { studentId: SEED.students.samuel! }, now()),
      ).rejects.toThrow();
    });
  }
});

describe("link verification (E1-06)", () => {
  it("lists the pending link and verifies it in the admin's own name", async () => {
    const pending = await listPendingLinks(admin());
    expect(pending.map((p) => p.guardianName)).toContain("Pedro Ramos Vilca");
    expect(pending.find((p) => p.guardianName === "Pedro Ramos Vilca")?.otherVerified).toBe(1);
    await verifyLink(
      admin(),
      { guardianId: SEED.guardians.pedro_ramos!, studentId: SEED.students.camila! },
      now(),
    );
    const row = await db.system((tx) =>
      tx.one<{ verified_by_staff_id: string }>(
        "select verified_by_staff_id from public.guardian_students where guardian_id = $1",
        [SEED.guardians.pedro_ramos],
      ),
    );
    expect(row.verified_by_staff_id).toBe(SEED.staff.karen);
    await expect(
      verifyLink(
        admin(),
        { guardianId: SEED.guardians.pedro_ramos!, studentId: SEED.students.camila! },
        now(),
      ),
    ).rejects.toThrow(/link_not_pending/);
  });

  it("the database refuses a verification signed in someone else's name", async () => {
    await db.system((tx) =>
      tx.query(
        "insert into public.guardian_students (guardian_id, student_id, relationship) values ($1, $2, 'tía')",
        [SEED.guardians.carmen_paredes, SEED.students.samuel],
      ),
    );
    await expect(
      db.as
        .staff("karen")
        .query(
          "update public.guardian_students set verified_at = now(), verified_by_staff_id = $1 where guardian_id = $2 and student_id = $3",
          [SEED.staff.lucia, SEED.guardians.carmen_paredes, SEED.students.samuel],
        ),
    ).rejects.toThrow(/link_verifier_must_be_self/);
  });

  it("rejects with a reason, and signs the guardian out when no verified child is left", async () => {
    await expect(
      revokeLink(
        admin(),
        {
          guardianId: SEED.guardians.carmen_paredes!,
          studentId: SEED.students.samuel!,
          reason: "no",
        },
        now(),
      ),
    ).rejects.toThrow();
    await revokeLink(
      admin(),
      {
        guardianId: SEED.guardians.carmen_paredes!,
        studentId: SEED.students.samuel!,
        reason: "No es apoderada registrada.",
      },
      now(),
    );
    const s = await createSession(
      { kind: "guardian", id: SEED.guardians.luis_mendoza! },
      "code",
      db.clock,
    );
    await revokeLink(
      admin(),
      {
        guardianId: SEED.guardians.luis_mendoza!,
        studentId: SEED.students.bruno!,
        reason: "Fin del vínculo por pedido de la familia.",
      },
      now(),
    );
    const sess = await db.system((tx) =>
      tx.one<{ revoked_at: Date | null }>("select revoked_at from public.sessions where id = $1", [
        s.actor.sessionId,
      ]),
    );
    expect(sess.revoked_at).not.toBeNull();
    expect(await db.as.guardian("luis_mendoza").query("select id from public.students")).toEqual(
      [],
    );
  });
});

describe("family-facing addressing set by the office", () => {
  it("the tutor title and a student's pronoun reach the family's wording; others cannot set them", async () => {
    await setTutor(admin(), {
      sectionId: SEED.sections["4b"]!,
      staffId: SEED.staff.lucia!,
      tutorTitle: "maestra",
    });
    await setStudentPronoun(admin(), { studentId: SEED.students.valentina!, pronoun: "ella" });
    const sections = await listSections(admin(), 2027);
    expect(sections.find((x) => x.name === "4.º B")?.tutorTitle).toBe("maestra");
    const students = await listStudents(admin(), { sectionId: SEED.sections["4b"] });
    expect(students.find((x) => x.id === SEED.students.valentina)?.pronoun).toBe("ella");
    const family = await loadThread(
      db.actors.guardian("rosa_torres"),
      SEED.students.valentina!,
      null,
      now(),
    );
    expect(family?.student).toMatchObject({ pronoun: "ella", tutorTitle: "maestra" });
    // Neutral again with an empty choice; a missing title keeps the one on file.
    await setStudentPronoun(admin(), { studentId: SEED.students.valentina!, pronoun: null });
    await setTutor(admin(), { sectionId: SEED.sections["4b"]!, staffId: SEED.staff.lucia! });
    const again = await loadThread(
      db.actors.guardian("rosa_torres"),
      SEED.students.valentina!,
      null,
      now(),
    );
    expect(again?.student).toMatchObject({ pronoun: null, tutorTitle: "maestra" });
    await expect(
      setStudentPronoun(admin(), { studentId: SEED.students.valentina!, pronoun: "elle" }),
    ).rejects.toThrow();
    await expect(
      setStudentPronoun(db.actors.staff("lucia") as StaffActor, {
        studentId: SEED.students.valentina!,
        pronoun: "el",
      }),
    ).rejects.toThrow(/not_found|permission denied/);
    await setTutor(admin(), {
      sectionId: SEED.sections["4b"]!,
      staffId: SEED.staff.lucia!,
      tutorTitle: "tutora",
    });
  });
});

describe("sections, staff and withdrawal (E1-09, E1-10)", () => {
  it("assigns tutors and teachers, audited", async () => {
    await setTutor(admin(), { sectionId: SEED.sections["4b"]!, staffId: SEED.staff.lucia! });
    await addAssignment(admin(), {
      sectionId: SEED.sections["3a"]!,
      staffId: SEED.staff.andres!,
      area: "Arte",
    });
    let sections = await listSections(admin(), 2027);
    expect(sections.find((s) => s.name === "3.º A")?.teachers.map((t) => t.area)).toContain("Arte");
    await endAssignment(
      admin(),
      { sectionId: SEED.sections["3a"]!, staffId: SEED.staff.andres! },
      now(),
    );
    sections = await listSections(admin(), 2027);
    expect(sections.find((s) => s.name === "3.º A")?.teachers.map((t) => t.area)).not.toContain(
      "Arte",
    );
    const audit = await listAudit(admin(), { entity: "staff_sections" });
    expect(audit.map((a) => a.action)).toContain("staff_sections.update");
    expect(audit[0]?.actorRole).toBe("admin");
  });

  it("an admin cannot lock themselves out", async () => {
    await expect(
      updateStaff(admin(), { staffId: SEED.staff.karen!, role: "tutor", active: true }),
    ).rejects.toThrow(/self_lockout/);
    expect((await listStaff(admin())).length).toBeGreaterThan(5);
  });

  it("withdrawal deactivates, ends links and starts the retention clock; nothing is deleted", async () => {
    await withdrawStudent(admin(), { studentId: SEED.students.samuel! }, now());
    const st = await db.system((tx) =>
      tx.one<{ active: boolean; withdrawn_at: Date | null }>(
        "select active, withdrawn_at from public.students where id = $1",
        [SEED.students.samuel],
      ),
    );
    expect(st.active).toBe(false);
    expect(st.withdrawn_at).not.toBeNull();
    const links = await db.system((tx) =>
      tx.query<{ revoked_at: Date | null }>(
        "select revoked_at from public.guardian_students where student_id = $1",
        [SEED.students.samuel],
      ),
    );
    expect(links.every((l) => l.revoked_at !== null)).toBe(true);
    const windows = await db.system((tx) =>
      tx.one<{ n: number }>("select count(*)::int as n from public.windows where student_id = $1", [
        SEED.students.samuel,
      ]),
    );
    expect(windows.n).toBeGreaterThan(0);
    expect((await listStudents(admin(), {})).some((s) => s.id === SEED.students.samuel)).toBe(
      false,
    );
    expect(
      (await listStudents(admin(), { includeWithdrawn: true })).some(
        (s) => s.id === SEED.students.samuel,
      ),
    ).toBe(true);
    await expect(
      withdrawStudent(admin(), { studentId: SEED.students.samuel! }, now()),
    ).rejects.toThrow(/student_not_active/);
  });
});

describe("weeks calendar and new school year", () => {
  it("captures closing and send times in Lima time; a holiday needs a name", async () => {
    await updateWeek(admin(), {
      weekId: SEED.week(21),
      captureClosesAt: "2027-07-23T14:00",
      sendAt: "2027-07-23T17:30",
      isHoliday: true,
      holidayLabel: "Fiestas Patrias",
    });
    const w = (await listWeeks(admin(), 2027)).find((x) => x.number === 21)!;
    expect(w.sendAt.toISOString()).toBe(limaLocalToInstant("2027-07-23T17:30").toISOString());
    expect(w.sendAt.toISOString()).toBe("2027-07-23T22:30:00.000Z");
    expect(w.holidayLabel).toBe("Fiestas Patrias");
    await expect(
      updateWeek(admin(), {
        weekId: SEED.week(21),
        captureClosesAt: "2027-07-23T17:00",
        sendAt: "2027-07-23T16:00",
        isHoliday: false,
      }),
    ).rejects.toThrow();
  });

  it("creates next year's weeks once, and ends last year's assignments", async () => {
    const r = await createSchoolYear(
      admin(),
      { schoolYear: 2028, firstMonday: "2028-03-06", weeks: 38 },
      now(),
    );
    expect(r.weeks).toBe(38);
    expect(r.endedAssignments).toBeGreaterThan(0);
    const weeks = await listWeeks(admin(), 2028);
    expect(weeks[0]).toMatchObject({ startsOn: "2028-03-06", endsOn: "2028-03-10" });
    expect(instantToLimaLocal(weeks[0]!.sendAt)).toBe("2028-03-10T16:00");
    await expect(
      createSchoolYear(admin(), { schoolYear: 2028, firstMonday: "2028-03-06", weeks: 38 }, now()),
    ).rejects.toThrow(/year_exists/);
    await expect(
      createSchoolYear(admin(), { schoolYear: 2029, firstMonday: "2029-03-06", weeks: 38 }, now()),
    ).rejects.toThrow(/not_monday/);
  });
});

describe("consent texts and requests", () => {
  it("publishes only newer versions, marked pending legal review", async () => {
    await publishTextVersion(admin(), {
      kind: "imagen",
      version: "1.1",
      title: "Borrador · fotos",
      body: "Texto provisional de prueba, pendiente de revisión legal.",
    });
    await expect(
      publishTextVersion(admin(), {
        kind: "imagen",
        version: "1.0",
        title: "Prueba",
        body: "Texto provisional de prueba de nuevo.",
      }),
    ).rejects.toThrow(/version_exists/);
    const v = (await listTextVersions(admin())).find(
      (t) => t.kind === "imagen" && t.version === "1.1",
    )!;
    expect(v).toMatchObject({ legalStatus: "pendiente_revision_legal", effectiveFrom: null });
    await expect(
      db.as.staff("karen").query("update public.consent_documents set body = 'x'"),
    ).rejects.toThrow();
  });

  it("the office moves a deletion request through its states; a refusal needs a reason", async () => {
    await requestDeletion(
      db.actors.guardian("milagros_huaman") as GuardianActor,
      { studentId: null },
      now(),
    );
    const [req] = await listRequests(admin(), { open: true });
    expect(req).toMatchObject({
      kind: "eliminacion",
      status: "pendiente",
      guardianName: "Milagros Huamán Ccori",
    });
    await resolveRequest(admin(), { requestId: req!.id, status: "en_proceso" }, now());
    await expect(
      resolveRequest(admin(), { requestId: req!.id, status: "rechazada" }, now()),
    ).rejects.toThrow();
    await resolveRequest(
      admin(),
      { requestId: req!.id, status: "atendida", note: "Atendida según el procedimiento." },
      now(),
    );
    await expect(
      resolveRequest(admin(), { requestId: req!.id, status: "en_proceso" }, now()),
    ).rejects.toThrow(/request_closed|data_request_closed/);
  });
});

describe("retention job (D-10)", () => {
  it("simulates by default: counts, deletes nothing, runs once per day", async () => {
    db.clock.set("2027-09-30T03:00:00-05:00");
    const before = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.captures where audio_path is not null",
      ),
    );
    const job = JOBS[RETENTION_JOB]!;
    const first = await runJob(RETENTION_JOB, job.key(db.clock), () => job.run(db.clock));
    expect(first.status).toBe("succeeded");
    const detail = (
      first as unknown as { detail: { mode: string; wouldDelete: number; deleted: number } }
    ).detail;
    expect(detail.mode).toBe("simulacion");
    expect(detail.deleted).toBe(0);
    expect(detail.wouldDelete).toBeGreaterThan(0);
    expect((await runJob(RETENTION_JOB, job.key(db.clock), () => job.run(db.clock))).status).toBe(
      "skipped",
    );
    const after = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.captures where audio_path is not null",
      ),
    );
    expect(after.n).toBe(before.n);
    const view = await getRetention(admin(), now());
    expect(view.dueNow).toBe(detail.wouldDelete);
    expect(view.runs[0]?.status).toBe("succeeded");
  });

  it("deletes only after counsel's confirmation is recorded; idempotent", async () => {
    await expect(
      updateRetention(
        admin(),
        { captureAudioDays: 90, mode: "activo", legalConfirmed: false },
        now(),
      ),
    ).rejects.toThrow();
    await updateRetention(
      admin(),
      { captureAudioDays: 90, mode: "activo", legalConfirmed: true },
      now(),
    );
    const first = await runCaptureAudioRetention(now(), db.media);
    expect(first.deleted).toBe(first.wouldDelete);
    const second = await runCaptureAudioRetention(now(), db.media);
    expect(second).toMatchObject({ wouldDelete: 0, deleted: 0 });
    const logged = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.audit_log where detail ->> 'reason' = 'admin.retention.capture_audio'",
      ),
    );
    expect(logged.n).toBe(first.deleted);
    await expect(
      db.as.staff("lucia").query("select app.retention_capture_audio_due(now())"),
    ).rejects.toThrow(/forbidden/);
  });
});
