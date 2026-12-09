import { afterAll, beforeAll, expect, it } from "vitest";

import { CURRENT_WEEK } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const week = SEED.week(CURRENT_WEEK);

describeTable("weeks", () => {
  it("everyone signed in reads the calendar", async () => {
    expect((await db.as.guardian("rosa_torres").query("select id from public.weeks")).length).toBe(
      40,
    );
    expect((await db.as.student("mateo").query("select id from public.weeks")).length).toBe(40);
  });
  it("only admin changes the calendar", async () => {
    expect(
      await db.as
        .staff("lucia")
        .query("update public.weeks set is_holiday = true where id = $1 returning id", [week]),
    ).toEqual([]);
    expect(
      await db.as
        .staff("teresa")
        .query("update public.weeks set is_holiday = true where id = $1 returning id", [week]),
    ).toEqual([]);
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("update public.weeks set is_holiday = true where id = $1 returning id", [week]),
    ).toEqual([]);
    expect(
      await db.as
        .staff("karen")
        .query("update public.weeks set holiday_label = null where id = $1 returning id", [week]),
    ).toHaveLength(1);
  });
  it("nobody deletes a week", async () => {
    await expectRefused(
      db.as.staff("karen").query("delete from public.weeks where id = $1", [week]),
      DENIED,
    );
  });
});

describeTable("week_markers", () => {
  it("the tutor sees an absence in their section; other tutors and families do not", async () => {
    expect(
      (
        await db.as
          .staff("lucia")
          .query("select id from public.week_markers where student_id = $1", [
            SEED.students.antonella,
          ])
      ).length,
    ).toBe(1);
    expect(
      await db.as
        .staff("diego")
        .query("select id from public.week_markers where student_id = $1", [
          SEED.students.antonella,
        ]),
    ).toEqual([]);
    expect(await db.as.guardian("rosa_torres").query("select id from public.week_markers")).toEqual(
      [],
    );
    expect(await db.as.student("mateo").query("select id from public.week_markers")).toEqual([]);
  });
  it("a tutor cannot mark a student of another section absent", async () => {
    await expectRefused(
      db.as
        .staff("diego")
        .query(
          "insert into public.week_markers (week_id, kind, student_id, created_by) values ($1, 'ausente', $2, $3)",
          [week, SEED.students.renata, SEED.staff.diego],
        ),
      DENIED,
    );
  });
  it("a tutor cannot sign a marker as someone else", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.week_markers (week_id, kind, student_id, created_by) values ($1, 'ausente', $2, $3)",
          [week, SEED.students.renata, SEED.staff.karen],
        ),
      DENIED,
    );
  });
  it("guardians cannot write markers", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.week_markers (week_id, kind, student_id) values ($1, 'ausente', $2)",
          [week, SEED.students.valentina],
        ),
      DENIED,
    );
  });
});

describeTable("approval_delegations", () => {
  it("the granting tutor and the delegate see the delegation; another tutor does not", async () => {
    expect(
      (await db.as.staff("diego").query("select id from public.approval_delegations")).length,
    ).toBe(1);
    expect(
      (await db.as.staff("rosa").query("select id from public.approval_delegations")).length,
    ).toBe(1);
    expect(await db.as.staff("lucia").query("select id from public.approval_delegations")).toEqual(
      [],
    );
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.approval_delegations"),
    ).toEqual([]);
  });
  it("a tutor cannot delegate a section that is not theirs", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.approval_delegations (section_id, week_id, delegate_staff_id, granted_by) values ($1, $2, $3, $4)",
          [SEED.sections.sala4, week, SEED.staff.rosa, SEED.staff.lucia],
        ),
      DENIED,
    );
  });
  it("approval can only be delegated to a coordinator", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.approval_delegations (section_id, week_id, delegate_staff_id, granted_by) values ($1, $2, $3, $4)",
          [SEED.sections["4b"], week, SEED.staff.andres, SEED.staff.lucia],
        ),
      DENIED,
    );
  });
  it("a tutor delegates their own section to the coordinator and may revoke it", async () => {
    const [row] = await db.as
      .staff("lucia")
      .query<{ id: string }>(
        "insert into public.approval_delegations (section_id, week_id, delegate_staff_id, granted_by) values ($1, $2, $3, $4) returning id",
        [SEED.sections["4b"], week, SEED.staff.rosa, SEED.staff.lucia],
      );
    expect(
      await db.as
        .staff("diego")
        .query(
          "update public.approval_delegations set revoked_at = now() where id = $1 returning id",
          [row!.id],
        ),
    ).toEqual([]);
    expect(
      await db.as
        .staff("lucia")
        .query(
          "update public.approval_delegations set revoked_at = now() where id = $1 returning id",
          [row!.id],
        ),
    ).toHaveLength(1);
  });
  it("a granted delegation cannot be pointed at another section or person", async () => {
    const [row] = await db.as
      .staff("lucia")
      .query<{ id: string }>(
        "insert into public.approval_delegations (section_id, week_id, delegate_staff_id, granted_by) values ($1, $2, $3, $4) returning id",
        [SEED.sections["4b"], SEED.week(CURRENT_WEEK + 1), SEED.staff.rosa, SEED.staff.lucia],
      );
    // The escalation this blocks: Lucía would read and approve 3.º A as its "delegate".
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.approval_delegations set section_id = $2, delegate_staff_id = $3 where id = $1",
          [row!.id, SEED.sections["3a"], SEED.staff.lucia],
        ),
      /delegation_immutable/,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.approval_delegations set delegate_staff_id = $2 where id = $1", [
          row!.id,
          SEED.staff.andres,
        ]),
      /delegation_immutable/,
    );
    expect(
      await db.as
        .staff("lucia")
        .query("select id from public.windows where student_id = $1", [SEED.students.mateo]),
    ).toEqual([]);
  });
  it("a revoked delegation is re-granted only to an active coordinator", async () => {
    const [row] = await db.as
      .staff("lucia")
      .query<{ id: string }>(
        "insert into public.approval_delegations (section_id, week_id, delegate_staff_id, granted_by, revoked_at) values ($1, $2, $3, $4, null) returning id",
        [SEED.sections["4b"], SEED.week(CURRENT_WEEK + 2), SEED.staff.rosa, SEED.staff.lucia],
      );
    await db.as
      .staff("lucia")
      .query("update public.approval_delegations set revoked_at = now() where id = $1", [row!.id]);
    await db.system((tx) =>
      tx.query("update public.staff set active = false where id = $1", [SEED.staff.rosa]),
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.approval_delegations set revoked_at = null where id = $1", [row!.id]),
      /active coordinator/,
    );
    await db.system((tx) =>
      tx.query("update public.staff set active = true where id = $1", [SEED.staff.rosa]),
    );
    expect(
      await db.as
        .staff("lucia")
        .query(
          "update public.approval_delegations set revoked_at = null where id = $1 returning id",
          [row!.id],
        ),
    ).toHaveLength(1);
  });
});

describeTable("syllabus_units", () => {
  it("staff of the section read its syllabus; staff of other sections and families do not", async () => {
    const lucia = await db.as
      .staff("lucia")
      .query<{ section_id: string }>("select distinct section_id from public.syllabus_units");
    expect(lucia.map((r) => r.section_id)).toEqual([SEED.sections["4b"]]);
    expect(
      await db.as
        .staff("carla")
        .query("select id from public.syllabus_units where section_id = $1", [SEED.sections["4b"]]),
    ).toEqual([]);
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.syllabus_units"),
    ).toEqual([]);
    expect(await db.as.student("mateo").query("select id from public.syllabus_units")).toEqual([]);
  });
  it("tutors cannot edit the syllabus; the coordinator can", async () => {
    expect(
      await db.as
        .staff("lucia")
        .query("update public.syllabus_units set title = title || '.' returning id"),
    ).toEqual([]);
    expect(
      (
        await db.as
          .staff("rosa")
          .query("update public.syllabus_units set title = title returning id")
      ).length,
    ).toBeGreaterThan(0);
  });
});

describeTable("mapa_goals", () => {
  it("a family sees only the goals the student chose to share", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ shared_with_family: boolean; student_id: string }>(
        "select shared_with_family, student_id from public.mapa_goals",
      );
    expect(rows.length).toBe(5);
    expect(rows.every((r) => r.shared_with_family)).toBe(true);
  });
  it("another family sees none of them", async () => {
    const rows = await db.as
      .guardian("milagros_huaman")
      .query<{ student_id: string }>("select student_id from public.mapa_goals");
    expect(rows.map((r) => r.student_id)).toEqual([SEED.students.camila]);
  });
  it("a student sees all their own goals, shared or not, and nobody else's", async () => {
    const rows = await db.as
      .student("mateo")
      .query<{ student_id: string }>("select student_id from public.mapa_goals");
    expect(rows.length).toBe(3);
    expect(new Set(rows.map((r) => r.student_id))).toEqual(new Set([SEED.students.mateo]));
    expect(
      await db.as
        .student("daniela")
        .query("select id from public.mapa_goals where student_id = $1", [SEED.students.mateo]),
    ).toEqual([]);
  });
  it("a student writes their own goals only", async () => {
    await db.as
      .student("mateo")
      .query(
        "insert into public.mapa_goals (student_id, question, text) values ($1, 'ser', 'Una meta de prueba')",
        [SEED.students.mateo],
      );
    await expectRefused(
      db.as
        .student("mateo")
        .query(
          "insert into public.mapa_goals (student_id, question, text) values ($1, 'ser', 'Una meta de prueba')",
          [SEED.students.daniela],
        ),
      DENIED,
    );
  });
  it("a guardian cannot write or share a goal", async () => {
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("update public.mapa_goals set shared_with_family = true returning id"),
    ).toEqual([]);
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.mapa_goals (student_id, question, text) values ($1, 'ser', 'Meta')",
          [SEED.students.valentina],
        ),
      DENIED,
    );
  });
  it("leadership does not read goals", async () => {
    expect(await db.as.staff("teresa").query("select id from public.mapa_goals")).toEqual([]);
  });
});

describeTable("ruta_practices", () => {
  it("everyone signed in reads the practices", async () => {
    expect(
      (await db.as.guardian("rosa_torres").query("select id from public.ruta_practices")).length,
    ).toBeGreaterThan(0);
  });
  it("only coordination or admin writes them", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.ruta_practices (school_year, month, title, practice) values (2028, 3, 'Prueba', 'Una práctica de prueba.')",
        ),
      DENIED,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.ruta_practices (school_year, month, title, practice) values (2028, 3, 'Prueba', 'Una práctica de prueba.')",
        ),
      DENIED,
    );
    await db.as
      .staff("rosa")
      .query(
        "insert into public.ruta_practices (school_year, month, title, practice) values (2028, 3, 'Prueba', 'Una práctica de prueba.')",
      );
  });
});
