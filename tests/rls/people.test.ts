import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const ids = (rows: { id?: unknown }[]) => rows.map((r) => r.id).sort();

describeTable("staff", () => {
  it("a guardian sees only the staff who teach their verified children", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ id: string }>("select id from public.staff");
    expect(ids(rows)).toEqual(
      [SEED.staff.lucia, SEED.staff.diego, SEED.staff.carla, SEED.staff.andres].sort(),
    );
  });
  it("a guardian of another family does not see this family's teachers", async () => {
    const rows = await db.as
      .guardian("milagros_huaman")
      .query<{ id: string }>("select id from public.staff");
    expect(ids(rows)).toEqual([SEED.staff.lucia, SEED.staff.andres].sort());
  });
  it("a student sees only their own teachers", async () => {
    const rows = await db.as.student("mateo").query<{ id: string }>("select id from public.staff");
    expect(ids(rows)).toEqual([SEED.staff.diego, SEED.staff.andres].sort());
  });
  it("only admin can change staff", async () => {
    expect(
      await db.as
        .staff("lucia")
        .query("update public.staff set role = 'admin' where id = $1 returning id", [
          SEED.staff.lucia,
        ]),
    ).toEqual([]);
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query("insert into public.staff (display_name, role) values ('Prof. X Y.', 'admin')"),
      DENIED,
    );
    const updated = await db.as
      .staff("karen")
      .query("update public.staff set active = true where id = $1 returning id", [
        SEED.staff.andres,
      ]);
    expect(updated).toHaveLength(1);
  });
});

describeTable("staff_private", () => {
  it("a teacher reads only their own private record", async () => {
    const rows = await db.as
      .staff("diego")
      .query<{ staff_id: string }>("select staff_id from public.staff_private");
    expect(rows.map((r) => r.staff_id)).toEqual([SEED.staff.diego]);
  });
  it("guardians, students and leadership read nothing", async () => {
    expect(await db.as.guardian("rosa_torres").query("select * from public.staff_private")).toEqual(
      [],
    );
    expect(await db.as.student("mateo").query("select * from public.staff_private")).toEqual([]);
    expect((await db.as.staff("teresa").query("select * from public.staff_private")).length).toBe(
      1,
    );
  });
  it("admin reads all", async () => {
    expect((await db.as.staff("karen").query("select * from public.staff_private")).length).toBe(
      15,
    );
  });
});

describeTable("sections", () => {
  it("a guardian sees only their children's sections", async () => {
    const rows = await db.as
      .guardian("milagros_huaman")
      .query<{ id: string }>("select id from public.sections");
    expect(ids(rows)).toEqual([SEED.sections["4b"]]);
  });
  it("an unverified guardian sees none", async () => {
    expect(await db.as.guardian("pedro_ramos").query("select id from public.sections")).toEqual([]);
  });
  it("a student sees only their own section", async () => {
    const rows = await db.as
      .student("mateo")
      .query<{ id: string }>("select id from public.sections");
    expect(ids(rows)).toEqual([SEED.sections["3a"]]);
  });
  it("a teacher cannot rename a section", async () => {
    const rows = await db.as
      .staff("lucia")
      .query("update public.sections set name = 'X' returning id");
    expect(rows).toEqual([]);
  });
});

describeTable("staff_sections", () => {
  it("guardians and students see no assignments", async () => {
    expect(
      await db.as.guardian("rosa_torres").query("select * from public.staff_sections"),
    ).toEqual([]);
    expect(await db.as.student("mateo").query("select * from public.staff_sections")).toEqual([]);
  });
  it("a teacher cannot assign themselves to another section", async () => {
    await expectRefused(
      db.as
        .staff("diego")
        .query("insert into public.staff_sections (staff_id, section_id) values ($1, $2)", [
          SEED.staff.diego,
          SEED.sections["4b"],
        ]),
      DENIED,
    );
  });
});

describeTable("students", () => {
  it("guardian A cannot see the children of family B", async () => {
    const rows = await db.as
      .guardian("milagros_huaman")
      .query<{ id: string }>("select id from public.students");
    expect(ids(rows)).toEqual([SEED.students.camila]);
    expect(
      await db.as
        .guardian("milagros_huaman")
        .query("select id from public.students where id = $1", [SEED.students.valentina]),
    ).toEqual([]);
  });
  it("an unverified guardian sees no student", async () => {
    expect(await db.as.guardian("pedro_ramos").query("select id from public.students")).toEqual([]);
  });
  it("a teacher sees only their sections' students", async () => {
    const rows = await db.as
      .staff("diego")
      .query<{ section_id: string }>("select distinct section_id from public.students");
    expect(rows.map((r) => r.section_id)).toEqual([SEED.sections["3a"]]);
  });
  it("a student sees only themselves", async () => {
    const rows = await db.as
      .student("mateo")
      .query<{ id: string }>("select id from public.students");
    expect(ids(rows)).toEqual([SEED.students.mateo]);
  });
  it("psychology sees only students referred by the hard-week protocol", async () => {
    const rows = await db.as
      .staff("mariela")
      .query<{ id: string }>("select id from public.students");
    const referred = await db.system((tx) =>
      tx.query<{ id: string }>("select distinct student_id as id from public.psychology_referrals"),
    );
    expect(ids(rows)).toEqual(ids(referred));
    expect(ids(rows)).toEqual(
      expect.arrayContaining([SEED.students.valentina, SEED.students.bruno]),
    );
    const all = await db.system((tx) =>
      tx.one<{ n: number }>("select count(*)::int as n from public.students"),
    );
    expect(rows.length).toBeLessThan(all.n);
  });
  it("only admin enrols students", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.students (first_name, last_name, section_id) values ('A', 'B', $1)",
          [SEED.sections["4b"]],
        ),
      DENIED,
    );
  });
});

describeTable("student_accounts", () => {
  it("a student sees only their own account; another student's is hidden", async () => {
    const rows = await db.as
      .student("mateo")
      .query<{ student_id: string }>("select student_id from public.student_accounts");
    expect(rows.map((r) => r.student_id)).toEqual([SEED.students.mateo]);
  });
  it("guardians and tutors see none", async () => {
    expect(
      await db.as.guardian("rosa_torres").query("select * from public.student_accounts"),
    ).toEqual([]);
    expect(await db.as.staff("diego").query("select * from public.student_accounts")).toEqual([]);
  });
});

describeTable("guardians", () => {
  it("a guardian sees only themselves, not the other parent nor other families", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ id: string }>("select id from public.guardians");
    expect(ids(rows)).toEqual([SEED.guardians.rosa_torres]);
  });
  it("a tutor sees the guardians of their section, not of another section", async () => {
    const lucia = await db.as
      .staff("lucia")
      .query<{ id: string }>("select id from public.guardians where id = $1", [
        SEED.guardians.milagros_huaman,
      ]);
    expect(lucia).toHaveLength(1);
    const diego = await db.as
      .staff("diego")
      .query("select id from public.guardians where id = $1", [SEED.guardians.milagros_huaman]);
    expect(diego).toEqual([]);
  });
  it("a guardian cannot rename another guardian", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query("update public.guardians set preferred_name = 'X' where id = $1 returning id", [
        SEED.guardians.jorge_quispe,
      ]);
    expect(rows).toEqual([]);
  });
  it("a guardian changes only their preferred name, never the import key or legal name", async () => {
    const rosa = db.as.guardian("rosa_torres");
    expect(
      await rosa.query(
        "update public.guardians set preferred_name = 'Rosita' where id = $1 returning id",
        [SEED.guardians.rosa_torres],
      ),
    ).toHaveLength(1);
    await expectRefused(
      rosa.query("update public.guardians set external_ref = 'APO-0999' where id = $1", [
        SEED.guardians.rosa_torres,
      ]),
      DENIED,
    );
    await expectRefused(
      rosa.query("update public.guardians set full_name = 'Otra Persona' where id = $1", [
        SEED.guardians.rosa_torres,
      ]),
      DENIED,
    );
  });
  it("nobody signed in can ask whether a guardian consented for a child", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query("select app.guardian_has_data_consent($1, $2)", [
          SEED.guardians.milagros_huaman,
          SEED.students.camila,
        ]),
      DENIED,
    );
  });
});

describeTable("guardian_contacts", () => {
  it("contact data is visible to the guardian and the office only, never to tutors", async () => {
    expect(
      (await db.as.guardian("rosa_torres").query("select * from public.guardian_contacts")).length,
    ).toBe(1);
    expect(await db.as.staff("lucia").query("select * from public.guardian_contacts")).toEqual([]);
    expect(await db.as.staff("teresa").query("select * from public.guardian_contacts")).toEqual([]);
    expect(
      (await db.as.staff("karen").query("select * from public.guardian_contacts")).length,
    ).toBeGreaterThan(40);
  });
  it("a guardian cannot opt themselves into WhatsApp by writing the table", async () => {
    const rows = await db.as
      .guardian("luis_mendoza")
      .query(
        "update public.guardian_contacts set whatsapp_opt_in_at = now() returning guardian_id",
      );
    expect(rows).toEqual([]);
  });
});

describeTable("guardian_students", () => {
  it("an unverified guardian sees their own pending link and nothing else", async () => {
    const rows = await db.as
      .guardian("pedro_ramos")
      .query<{ verified_at: Date | null }>("select verified_at from public.guardian_students");
    expect(rows).toEqual([{ verified_at: null }]);
  });
  it("guardian A cannot see family B's links", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query("select * from public.guardian_students where student_id = $1", [
        SEED.students.camila,
      ]);
    expect(rows).toEqual([]);
  });
  it("a guardian cannot verify themselves", async () => {
    const rows = await db.as
      .guardian("pedro_ramos")
      .query(
        "update public.guardian_students set verified_at = now(), verified_by_staff_id = $1 returning guardian_id",
        [SEED.staff.karen],
      );
    expect(rows).toEqual([]);
  });
  it("only the office (admin) verifies", async () => {
    const rows = await db.as
      .staff("lucia")
      .query(
        "update public.guardian_students set verified_at = now(), verified_by_staff_id = $1 where guardian_id = $2 returning guardian_id",
        [SEED.staff.lucia, SEED.guardians.pedro_ramos],
      );
    expect(rows).toEqual([]);
  });
});
