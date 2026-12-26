import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type Session, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/** The student's profile (migration 1007). Every block tries to cross. */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const S = SEED.students;
const HOME = { address: "Calle de Prueba 10, Tacna" };
const CALL = { people: [{ name: "Ana Prueba", relationship: "tía", phone: "+51900000999" }] };
const parts = async (who: Session, student: string) =>
  (
    await who.query<{ k: string }>(
      `select part || ':' || household || ':' || status as k from public.profile_records
        where student_id = $1 order by 1`,
      [student],
    )
  ).map((r) => r.k);
const give = (
  who: Session,
  o: {
    student: string;
    part: string;
    household?: number;
    data: unknown;
    status?: string;
    source?: string;
  },
) =>
  who.one<{ id: string }>(
    `insert into public.profile_records
       (student_id, part, household, data, status, source, given_by_guardian, given_by_staff)
     values ($1, $2, $3, $4::jsonb, $5, $6,
             case when $6 = 'familia' then auth.uid() end,
             case when $6 = 'oficina' then auth.uid() end)
     returning id`,
    [
      o.student,
      o.part,
      o.household ?? 0,
      JSON.stringify(o.data),
      o.status ?? "propuesto",
      o.source ?? "familia",
    ],
  );

describeTable("profile_records", () => {
  it("each part has its own readers", async () => {
    const rosa = db.as.guardian("rosa_torres");
    // Rosa does not pay: she does not learn who does.
    expect(await parts(rosa, S.valentina!)).toEqual([
      "emergencia:1:vigente",
      "hogar:1:vigente",
      "identidad:0:vigente",
    ]);
    expect(await parts(db.as.guardian("jorge_quispe"), S.valentina!)).toContain("pago:0:vigente");
    // Whom to call, and nothing else.
    for (const k of ["lucia", "rosa", "teresa"])
      expect(await parts(db.as.staff(k), S.valentina!), k).toEqual(["emergencia:1:vigente"]);
    // Her English teacher, Psychology, a student and another family: nothing.
    for (const who of [
      db.as.staff("andres"),
      db.as.staff("mariela"),
      db.as.student("mateo"),
      db.as.guardian("milagros_huaman"),
    ])
      expect(await parts(who, S.valentina!)).toEqual([]);
    expect(await parts(db.as.staff("karen"), S.valentina!)).toHaveLength(4);
  });

  it("one home of a child never learns the other's address or contacts", async () => {
    const mother = await parts(db.as.guardian("carmen_paredes"), S.bruno!);
    const father = await parts(db.as.guardian("luis_mendoza"), S.bruno!);
    expect(mother).toEqual(["emergencia:1:vigente", "hogar:1:vigente", "identidad:0:vigente"]);
    expect(father).toEqual(["hogar:2:propuesto", "hogar:2:vigente", "identidad:0:vigente"]);
    await expectRefused(
      give(db.as.guardian("luis_mendoza"), {
        student: S.bruno!,
        part: "hogar",
        household: 1,
        data: HOME,
      }),
      DENIED,
    );
  });

  it("a guardian without a verified link reads and gives nothing", async () => {
    const pedro = db.as.guardian("pedro_ramos");
    expect(await parts(pedro, S.camila!)).toEqual([]);
    await expectRefused(
      give(pedro, { student: S.camila!, part: "emergencia", household: 1, data: CALL }),
      DENIED,
    );
    await expectRefused(
      give(db.as.guardian("rosa_torres"), {
        student: S.camila!,
        part: "emergencia",
        household: 1,
        data: CALL,
      }),
      DENIED,
    );
  });

  it("a family proposes, never decides; staff outside the office write nothing", async () => {
    const rosa = db.as.guardian("rosa_torres");
    const base = { student: S.thiago!, part: "emergencia", household: 1, data: CALL };
    await expectRefused(give(rosa, { ...base, status: "vigente" }), DENIED);
    await expectRefused(
      give(rosa, {
        student: S.thiago!,
        part: "pago",
        data: { guardianId: SEED.guardians.rosa_torres },
      }),
      DENIED,
    );
    for (const k of ["carla", "lucia", "rosa", "teresa", "mariela"])
      await expectRefused(
        give(db.as.staff(k), { ...base, status: "vigente", source: "oficina" }),
        DENIED,
      );
    const { id } = await give(rosa, base);
    await expectRefused(
      rosa.query("update public.profile_records set status = 'vigente' where id = $1", [id]),
      DENIED,
    );
    // Thiago's teacher can already call; the other sections' tutor cannot.
    expect(await parts(db.as.staff("carla"), S.thiago!)).toEqual(["emergencia:1:propuesto"]);
    expect(await parts(db.as.staff("lucia"), S.thiago!)).toEqual([]);
    // A second correction takes the first one's place.
    const second = await give(rosa, base);
    expect(await parts(rosa, S.thiago!)).toContain("emergencia:1:reemplazado");
    const karen = db.as.staff("karen");
    await karen.query(
      `update public.profile_records set status = 'vigente', decided_by = auth.uid(),
              decided_at = now() where id = $1`,
      [second.id],
    );
    expect(await parts(rosa, S.thiago!)).toContain("emergencia:1:vigente");
    // What stands is replaced only by a newer value.
    await expectRefused(
      karen.query(
        `update public.profile_records set status = 'reemplazado', decided_by = auth.uid(),
                decided_at = now() where id = $1`,
        [second.id],
      ),
      /profile_invalid_transition/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.profile_records set data = $2::jsonb where id = $1", [
          second.id,
          JSON.stringify(CALL).replace("Ana", "Eva"),
        ]),
      ),
      /profile_record_immutable/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.profile_records where id = $1", [id])),
      /append_only/,
    );
  });

  it("the office's value replaces the one before it and keeps it as history", async () => {
    const karen = db.as.staff("karen");
    const office = { status: "vigente", source: "oficina" };
    await give(karen, {
      student: S.mateo!,
      part: "hogar",
      household: 1,
      data: HOME,
      ...office,
    });
    expect((await parts(karen, S.mateo!)).filter((k) => k.startsWith("hogar"))).toEqual([
      "hogar:1:reemplazado",
      "hogar:1:vigente",
    ]);
    // The payer is one of the child's own verified guardians; a home, one the child has.
    await expectRefused(
      give(karen, {
        student: S.mateo!,
        part: "pago",
        data: { guardianId: SEED.guardians.milagros_huaman },
        ...office,
      }),
      /profile_payer_unknown/,
    );
    await expectRefused(
      give(karen, { student: S.mateo!, part: "hogar", household: 5, data: HOME, ...office }),
      /profile_household_unknown/,
    );
  });

  it("refuses any field the school decided not to keep", async () => {
    const karen = db.as.staff("karen");
    const id = { documentKind: "dni", documentNumber: "00000999" };
    for (const data of [
      { ...id, religion: "x" },
      { ...id, bloodType: "x" },
      { ...id, documentNumber: "123" },
      { documentKind: "dni" },
      { ...id, birthPlace: { place: "Tacna" } },
      [],
    ])
      await expectRefused(
        give(karen, {
          student: S.mateo!,
          part: "identidad",
          data,
          status: "vigente",
          source: "oficina",
        }),
        /check constraint/,
      );
    for (const people of [
      [],
      [{ name: "Ana", relationship: "tía" }],
      [{ ...CALL.people[0], allergies: "x" }],
    ])
      await expectRefused(
        give(db.as.guardian("rosa_torres"), {
          student: S.mateo!,
          part: "emergencia",
          household: 1,
          data: { people },
        }),
        /check constraint/,
      );
  });

  it("the audit log says which part changed and never what it says", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ detail: unknown }>(
        "select detail from public.audit_log where entity = 'profile_records'",
      ),
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toMatch(/Ana Prueba|Calle|\+51/);
  });
});

describeTable("profile_confirmations", () => {
  it("only a guardian who reads a value confirms it, in their own name", async () => {
    const { id } = await db.system((tx) =>
      tx.one<{ id: string }>(
        `select id from public.profile_records
          where student_id = $1 and part = 'hogar' and status = 'vigente'`,
        [S.valentina],
      ),
    );
    const confirm = (who: Session, guardian = "auth.uid()") =>
      who.query(
        `insert into public.profile_confirmations (record_id, school_year, guardian_id)
         values ($1, 2027, ${guardian})`,
        [id],
      );
    for (const who of [
      db.as.guardian("milagros_huaman"),
      db.as.staff("lucia"),
      db.as.staff("karen"),
      db.as.student("mateo"),
    ])
      await expectRefused(confirm(who), DENIED);
    const rosa = db.as.guardian("rosa_torres");
    await expectRefused(confirm(rosa, `'${SEED.guardians.jorge_quispe}'`), DENIED);
    await confirm(rosa);
    const seen = (who: Session) => who.query("select id from public.profile_confirmations");
    expect(await seen(db.as.guardian("jorge_quispe"))).toHaveLength(1);
    for (const who of [db.as.guardian("milagros_huaman"), db.as.staff("lucia")])
      expect(await seen(who)).toEqual([]);
    await expectRefused(
      db.system((tx) => tx.query("update public.profile_confirmations set school_year = 2028")),
      /append_only/,
    );
  });
});
