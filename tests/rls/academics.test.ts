import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type Session, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/**
 * Aprendizajes and the change feed (migrations 0020–0023): the curriculum reference,
 * attendance, learning evidence and results, school dates and notices, and public.changes.
 * Roles: the student, the guardian, another family, the tutor, another tutor, leadership.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const S = SEED.students;
const TODAY = "2027-05-27"; // DEMO_NOW, a Thursday the seed leaves unrecorded
const SATURDAY = "2027-05-29";
const MAT_4 = "global_primary:4:mat";
const MAT_3S = "global_secondary:3:mat";

const ids = (rows: { student_id: string }[]) => [...new Set(rows.map((r) => r.student_id))].sort();
const studentsOf = async (section: string) =>
  db.system((tx) =>
    tx.query<{ id: string }>(
      "select st.id from public.students st join public.sections s on s.id = st.section_id where s.name = $1 and st.active",
      [section],
    ),
  );

describeTable("curriculum_subjects", () => {
  it("every signed-in person reads the reference; anon does not", async () => {
    const staff = await db.as.staff("lucia").query("select id from public.curriculum_subjects");
    expect(staff.length).toBe(112);
    expect(
      (await db.as.guardian("rosa_torres").query("select id from public.curriculum_subjects"))
        .length,
    ).toBe(112);
    expect(
      (await db.as.student("mateo").query("select id from public.curriculum_subjects")).length,
    ).toBe(112);
    await expectRefused(db.as.anon().query("select id from public.curriculum_subjects"), DENIED);
  });

  it("nobody writes it from the app, not even leadership (it is loaded from the data files)", async () => {
    await expectRefused(
      db.as.staff("teresa").query("update public.curriculum_subjects set name = 'x'"),
      DENIED,
    );
    await expectRefused(
      db.as
        .staff("rosa")
        .query(
          "insert into public.curriculum_subjects (id, stage, grade, area_key, name, position, summary, source) values ('global_primary:4:zzz', 'global_primary', 4, 'zzz', 'Z', 99, 'z', 'z')",
        ),
      DENIED,
    );
  });
});

describeTable("curriculum_units", () => {
  it("readable by the signed-in, not writable; empty until the 2027 syllabi arrive", async () => {
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.curriculum_units"),
    ).toEqual([]);
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.curriculum_units (id, subject_id, bimester, position, title, source) values ('x:u1', $1, 1, 1, 'Unidad', 'x')",
          [MAT_4],
        ),
      DENIED,
    );
    await expectRefused(db.as.anon().query("select id from public.curriculum_units"), DENIED);
  });
});

describeTable("curriculum_statements", () => {
  it("readable by the signed-in, not writable", async () => {
    const rows = await db.as
      .student("mateo")
      .query<{ kind: string }>("select kind from public.curriculum_statements");
    expect(rows.length).toBe(463);
    await expectRefused(
      db.as.staff("teresa").query("delete from public.curriculum_statements"),
      DENIED,
    );
  });
});

describeTable("attendance", () => {
  it("a guardian reads their own children's days only", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ student_id: string }>("select student_id from public.attendance");
    expect(ids(rows)).toEqual([S.valentina, S.mateo, S.thiago].sort());
    const other = await db.as
      .guardian("milagros_huaman")
      .query<{ student_id: string }>("select student_id from public.attendance");
    expect(ids(other)).toEqual([S.camila]);
  });

  it("the student reads their own; the tutor their section; another tutor and leadership read no rows", async () => {
    const own = await db.as
      .student("mateo")
      .query<{ student_id: string }>("select student_id from public.attendance");
    expect(ids(own)).toEqual([S.mateo]);
    const section = (await studentsOf("4.º B")).map((r) => r.id).sort();
    const lucia = await db.as
      .staff("lucia")
      .query<{ student_id: string }>("select student_id from public.attendance");
    expect(ids(lucia)).toEqual(section);
    expect(
      await db.as
        .staff("diego")
        .query("select id from public.attendance where student_id = $1", [S.valentina]),
    ).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.attendance")).toEqual([]);
  });

  it("leadership and coordination read counts by section only; a tutor may not", async () => {
    const counts = await db.as
      .staff("teresa")
      .query<{ section_name: string; status: string; n: number }>(
        "select section_name, status, n from app.attendance_counts('2027-05-01', '2027-05-31')",
      );
    expect(counts.length).toBeGreaterThan(0);
    expect(Object.keys(counts[0]!).sort()).toEqual(["n", "section_name", "status"]);
    expect(
      (
        await db.as
          .staff("rosa")
          .query("select * from app.attendance_counts('2027-05-01', '2027-05-31')")
      ).length,
    ).toBeGreaterThan(0);
    await expectRefused(
      db.as.staff("lucia").query("select * from app.attendance_counts('2027-05-01', '2027-05-31')"),
      /forbidden/,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query("select * from app.attendance_counts('2027-05-01', '2027-05-31')"),
      /forbidden|permission denied/,
    );
  });

  const insert =
    "insert into public.attendance (student_id, day, status, recorded_by) values ($1, $2, $3, auth.uid()) returning id";

  it("the section's staff record a school day in their own name; another tutor, a family and a student may not", async () => {
    await db.as.staff("lucia").query(insert, [S.valentina, TODAY, "tardanza"]);
    await db.as.staff("andres").query(insert, [S.camila, TODAY, "presente"]);
    await expectRefused(db.as.staff("diego").query(insert, [S.samuel, TODAY, "falta"]), DENIED);
    await expectRefused(
      db.as.guardian("rosa_torres").query(insert, [S.valentina, TODAY, "presente"]),
      DENIED,
    );
    await expectRefused(db.as.student("mateo").query(insert, [S.mateo, TODAY, "presente"]), DENIED);
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.attendance (student_id, day, status, recorded_by) values ($1, $2, 'presente', $3)",
          [S.samuel, TODAY, SEED.staff.diego],
        ),
      DENIED,
    );
  });

  it("only school days: not a weekend; the student and the day never change; no deletes", async () => {
    await expectRefused(
      db.as.staff("lucia").query(insert, [S.samuel, SATURDAY, "presente"]),
      /attendance_not_school_day/,
    );
    await db.as
      .staff("lucia")
      .query(
        "update public.attendance set status = 'presente' where student_id = $1 and day = $2",
        [S.valentina, TODAY],
      );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.attendance set day = '2027-05-26' where student_id = $1 and day = $2",
          [S.valentina, TODAY],
        ),
      /attendance_identity_immutable/,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query("delete from public.attendance where student_id = $1 and day = $2", [
          S.valentina,
          TODAY,
        ]),
      /forbid|not allowed|permission denied|immutable|append/i,
    );
  });
});

describeTable("learning_evidence", () => {
  const insert = `insert into public.learning_evidence
      (student_id, subject_id, bimester, observed_on, what, recorded_by)
    values ($1, $2, 2, $3, $4, auth.uid()) returning id`;

  it("the guardian, the student and the section's staff read it; another family, another tutor and leadership do not", async () => {
    const rosa = await db.as
      .guardian("rosa_torres")
      .query<{ student_id: string }>("select student_id from public.learning_evidence");
    expect(ids(rosa)).toEqual([S.valentina, S.mateo, S.thiago].sort());
    expect(
      await db.as
        .guardian("milagros_huaman")
        .query("select id from public.learning_evidence where student_id = $1", [S.valentina]),
    ).toEqual([]);
    const own = await db.as
      .student("mateo")
      .query<{ student_id: string }>("select student_id from public.learning_evidence");
    expect(ids(own)).toEqual([S.mateo]);
    expect(
      (
        await db.as
          .staff("lucia")
          .query("select id from public.learning_evidence where student_id = $1", [S.valentina])
      ).length,
    ).toBeGreaterThan(0);
    expect(
      await db.as
        .staff("diego")
        .query("select id from public.learning_evidence where student_id = $1", [S.valentina]),
    ).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.learning_evidence")).toEqual(
      [],
    );
  });

  it("the section's staff add it for a subject of the student's grade; others may not", async () => {
    await db.as.staff("lucia").query(insert, [S.valentina, MAT_4, TODAY, "Resolvió el reto."]);
    await db.as
      .staff("andres")
      .query(insert, [S.valentina, "global_primary:4:ing", TODAY, "Leyó en voz alta."]);
    await expectRefused(
      db.as.staff("lucia").query(insert, [S.valentina, MAT_3S, TODAY, "Otro grado."]),
      /learning_subject_mismatch/,
    );
    await expectRefused(
      db.as.staff("diego").query(insert, [S.valentina, MAT_4, TODAY, "No es su sección."]),
      DENIED,
    );
    await expectRefused(
      db.as.guardian("rosa_torres").query(insert, [S.valentina, MAT_4, TODAY, "Familia."]),
      DENIED,
    );
  });

  it("a statement must belong to the subject; entries are never edited or deleted", async () => {
    const other = await db.system((tx) =>
      tx.one<{ id: string }>(
        "select id from public.curriculum_statements where subject_id = 'global_primary:4:com' and kind = 'puede_hacer' limit 1",
      ),
    );
    await expectRefused(
      db.as.staff("lucia").query(
        `insert into public.learning_evidence
             (student_id, subject_id, statement_id, bimester, observed_on, what, recorded_by)
           values ($1, $2, $3, 2, $4, 'Con otro curso.', auth.uid())`,
        [S.valentina, MAT_4, other.id, TODAY],
      ),
      /learning_statement_mismatch/,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.learning_evidence set what = 'x' where student_id = $1", [
          S.valentina,
        ]),
      /forbid|not allowed|permission denied|immutable|append/i,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query("delete from public.learning_evidence where student_id = $1", [S.valentina]),
      /forbid|not allowed|permission denied|immutable|append/i,
    );
  });
});

describeTable("learning_results", () => {
  const upsert = `insert into public.learning_results
      (student_id, subject_id, bimester, scale_id, scale_value, recorded_by)
    values ($1, $2, 2, 'ejemplo-4-niveles', $3, auth.uid())
    on conflict (student_id, subject_id, bimester) do update
      set scale_value = excluded.scale_value, recorded_by = excluded.recorded_by
    returning id`;

  it("read like evidence: own child, own self, own section", async () => {
    const rosa = await db.as
      .guardian("rosa_torres")
      .query<{ student_id: string }>("select student_id from public.learning_results");
    expect(ids(rosa)).toEqual([S.valentina, S.mateo, S.thiago].sort());
    expect(
      await db.as
        .guardian("milagros_huaman")
        .query("select id from public.learning_results where student_id = $1", [S.valentina]),
    ).toEqual([]);
    expect(
      ids(
        await db.as
          .student("mateo")
          .query<{ student_id: string }>("select student_id from public.learning_results"),
      ),
    ).toEqual([S.mateo]);
    expect(await db.as.staff("teresa").query("select id from public.learning_results")).toEqual([]);
  });

  it("the section's staff set and correct a bimester result; another tutor may not; no deletes", async () => {
    await db.as.staff("lucia").query(upsert, [S.valentina, MAT_4, "B"]);
    await db.as.staff("lucia").query(upsert, [S.valentina, MAT_4, "A"]);
    const [row] = await db.as
      .guardian("rosa_torres")
      .query<{ scale_value: string }>(
        "select scale_value from public.learning_results where student_id = $1 and subject_id = $2 and bimester = 2",
        [S.valentina, MAT_4],
      );
    expect(row?.scale_value).toBe("A");
    await expectRefused(db.as.staff("diego").query(upsert, [S.valentina, MAT_4, "C"]), DENIED);
    await expectRefused(
      db.as
        .staff("lucia")
        .query("delete from public.learning_results where student_id = $1", [S.valentina]),
      /forbid|not allowed|permission denied|immutable|append/i,
    );
  });
});

describeTable("school_events", () => {
  const insert = `insert into public.school_events
      (kind, title, starts_on, audience, audience_section_id, created_by, source, is_example)
    values ($1, $2, '2027-06-02', 'seccion', (select id from public.sections where name = $3),
            auth.uid(), 'Registrado por la sección', $4)
    returning id`;

  it("families read what reaches their children's sections; staff read the school's", async () => {
    const titles = async (who: Session) =>
      (await who.query<{ title: string }>("select title from public.school_events"))
        .map((r) => r.title)
        .sort();
    const cuartoB = [
      "Exposición de Personal Social",
      "Reunión de aula con las familias",
      "Tarde de lectura en la biblioteca",
    ];
    const terceroA = [
      "Exposiciones de Comunicación",
      "Muestra de proyectos de Ciencia y Tecnología",
      "Salida de estudio a la quinta escolar",
    ];
    const sala = ["Día de los juguetes de casa", "Mañana de juegos con las familias"];
    const all = [...cuartoB, ...terceroA, ...sala].sort();
    expect(await titles(db.as.guardian("rosa_torres"))).toEqual(all);
    expect(await titles(db.as.guardian("milagros_huaman"))).toEqual(cuartoB);
    expect(await titles(db.as.student("mateo"))).toEqual(terceroA);
    expect(await titles(db.as.staff("teresa"))).toEqual(all);
    await expectRefused(db.as.anon().query("select id from public.school_events"), DENIED);
  });

  it("a teacher adds a section notice for their own section only, of the four teacher kinds, never as an example", async () => {
    await db.as.staff("lucia").query(insert, ["aviso", "Traer cuaderno", "4.º B", false]);
    await expectRefused(
      db.as.staff("lucia").query(insert, ["aviso", "Otra sección", "3.º A", false]),
      DENIED,
    );
    await expectRefused(
      db.as.staff("lucia").query(insert, ["feriado", "Feriado propio", "4.º B", false]),
      DENIED,
    );
    await expectRefused(
      db.as.staff("lucia").query(insert, ["aviso", "Ejemplo", "4.º B", true]),
      DENIED,
    );
    await expectRefused(
      db.as.guardian("rosa_torres").query(insert, ["aviso", "Familia", "4.º B", false]),
      DENIED,
    );
  });

  it("leadership adds a date for the whole school", async () => {
    const milagros = () =>
      db.as
        .guardian("milagros_huaman")
        .query<{ title: string }>("select title from public.school_events");
    const before = (await milagros()).length;
    await db.as
      .staff("teresa")
      .query(
        "insert into public.school_events (kind, title, starts_on, audience, created_by, source) values ('actividad', 'Jornada', '2027-06-04', 'todos', auth.uid(), 'Dirección')",
      );
    const after = (await milagros()).map((r) => r.title);
    expect(after).toHaveLength(before + 1);
    expect(after).toContain("Jornada");
  });

  it("only withdrawal changes a row, by its author or the school; a withdrawn notice leaves the family's view", async () => {
    const [mine] = await db.as
      .staff("lucia")
      .query<{ id: string }>(insert, ["actividad", "Feria de lectura", "4.º B", false]);
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.school_events set title = 'Otra' where id = $1", [mine!.id]),
      /event_immutable/,
    );
    const byOther = await db.as
      .staff("diego")
      .query("update public.school_events set withdrawn_at = now() where id = $1 returning id", [
        mine!.id,
      ]);
    expect(byOther).toEqual([]);
    await db.as
      .staff("lucia")
      .query("update public.school_events set withdrawn_at = now() where id = $1", [mine!.id]);
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("select id from public.school_events where id = $1", [mine!.id]),
    ).toEqual([]);
    await expectRefused(
      db.as.staff("teresa").query("delete from public.school_events where id = $1", [mine!.id]),
      /forbid|not allowed|permission denied|immutable|append/i,
    );
  });
});

describeTable("changes", () => {
  const visible = (who: ReturnType<TestDb["as"]["guardian"]>, entity: string) =>
    who.query<{ kind: string }>("select kind from public.changes where entity_id = $1", [entity]);

  it("a change is readable only by whoever may read the row behind it", async () => {
    const [ev] = await db.as
      .staff("lucia")
      .query<{ id: string }>(
        "insert into public.learning_evidence (student_id, subject_id, bimester, observed_on, what, recorded_by) values ($1, $2, 2, $3, 'Midió el patio.', auth.uid()) returning id",
        [S.valentina, MAT_4, TODAY],
      );
    expect((await visible(db.as.guardian("rosa_torres"), ev!.id)).map((r) => r.kind)).toEqual([
      "evidencia",
    ]);
    expect(await visible(db.as.student("valentina"), ev!.id)).toHaveLength(1);
    expect(await visible(db.as.staff("lucia"), ev!.id)).toHaveLength(1);
    expect(await visible(db.as.guardian("milagros_huaman"), ev!.id)).toEqual([]);
    expect(await visible(db.as.student("mateo"), ev!.id)).toEqual([]);
    expect(await visible(db.as.staff("diego"), ev!.id)).toEqual([]);
    expect(await visible(db.as.staff("teresa"), ev!.id)).toEqual([]);
  });

  it("a notice for 3.º A reaches that section's families and not another family", async () => {
    const [notice] = await db.as
      .staff("diego")
      .query<{ id: string }>(
        "insert into public.school_events (kind, title, starts_on, audience, audience_section_id, created_by, source) values ('aviso', 'Salida al museo', '2027-06-09', 'seccion', (select id from public.sections where name = '3.º A'), auth.uid(), 'Registrado por la sección') returning id",
      );
    expect(await visible(db.as.guardian("rosa_torres"), notice!.id)).toHaveLength(1);
    expect(await visible(db.as.student("mateo"), notice!.id)).toHaveLength(1);
    expect(await visible(db.as.guardian("milagros_huaman"), notice!.id)).toEqual([]);
    expect(await visible(db.as.student("valentina"), notice!.id)).toEqual([]);
  });

  it("window states are for the section's staff; families see a window's change once it is delivered", async () => {
    const states = await db.as
      .guardian("rosa_torres")
      .query("select id from public.changes where kind = 'ventana_estado'");
    expect(states).toEqual([]);
    const staff = await db.as
      .staff("lucia")
      .query("select id from public.changes where kind = 'ventana_estado' limit 1");
    expect(staff).toHaveLength(1);
    const delivered = await db.as
      .guardian("rosa_torres")
      .query<{ student_id: string }>(
        "select student_id from public.changes where kind = 'ventana_entregada'",
      );
    expect(delivered.length).toBeGreaterThan(0);
    expect(ids(delivered).every((id) => [S.valentina, S.mateo, S.thiago].includes(id))).toBe(true);
  });

  it("nobody writes the feed directly, and its writers run only as triggers", async () => {
    await expectRefused(
      db.as
        .staff("teresa")
        .query("insert into public.changes (kind, entity_id) values ('evento', gen_random_uuid())"),
      DENIED,
    );
    await expectRefused(
      db.as.staff("lucia").query("select app.changes_on_event()"),
      /trigger functions can only be called as triggers|permission denied/,
    );
    await expectRefused(db.as.staff("teresa").query("delete from public.changes"), DENIED);
    await expectRefused(db.as.anon().query("select id from public.changes"), DENIED);
  });
});
