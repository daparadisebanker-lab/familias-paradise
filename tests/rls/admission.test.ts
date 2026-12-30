import { afterAll, beforeAll, expect, it } from "vitest";

import { admissionId } from "@/seed/admission";

import { DENIED, expectRefused, freshDb, SEED, type Session, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/** Admission (migration 1008): the visiting families, and the first Momento's gate. */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const S = SEED.staff;
const outsiders = (): [string, Session][] => [
  ["a tutor", db.as.staff("lucia")],
  ["psychology", db.as.staff("mariela")],
  ["a guardian", db.as.guardian("rosa_torres")],
  ["a student", db.as.student("mateo")],
];
const names = async (who: Session) =>
  (
    await who.query<{ child_name: string }>(
      "select child_name from public.admission_invitations order by child_name",
    )
  ).map((r) => r.child_name);

/** A visited family that gave its consent, with a draft by `author`. */
async function draft(author: "karen" | "rosa" | "teresa", stage = "global_primary") {
  const { id } = await db.system((tx) =>
    tx.one<{ id: string }>(
      `insert into public.admission_invitations
         (family_name, child_name, stage, level, entry_year, visit_at, host_id, created_by,
          expires_at, visited_at, consent_at, consent_version)
       values ('Prueba', 'Alex', $2, 3, 2028, '2027-05-20T15:00Z', $1, $1,
               '2027-08-20T15:00Z', now(), now(), 'v') returning id`,
      [S[author], stage],
    ),
  );
  await db.as.staff(author).query(
    `insert into public.admission_moments (invitation_id, author_id, moment, behind, question)
     values ($1, auth.uid(), 'Miró la hoja durante un buen rato.', 'Sabe esperar y mirar.', '¿Qué viste?')`,
    [id],
  );
  return id;
}
const submit = (who: Session, id: string) =>
  who.query(
    "update public.admission_moments set status = 'en_revision' where invitation_id = $1 returning 1",
    [id],
  );
const approve = (who: Session, id: string) =>
  who.query(
    `update public.admission_moments set status = 'aprobado', approved_by = auth.uid(), approved_at = now()
      where invitation_id = $1 returning 1`,
    [id],
  );

describeTable("admission_invitations", () => {
  it("shows the families to the office and leadership, and a coordinator only their stages", async () => {
    expect(await names(db.as.staff("karen"))).toEqual(["Julián", "Maia", "Noa", "Olivia", "Simón"]);
    expect(await names(db.as.staff("teresa"))).toHaveLength(5);
    expect(await names(db.as.staff("rosa"))).toEqual(["Julián", "Maia", "Noa", "Simón"]);
  });

  it("shows nothing to anyone else, and refuses their writes", async () => {
    for (const [who, session] of outsiders()) {
      expect(await names(session), who).toEqual([]);
      expect(
        await session.query("delete from public.admission_invitations returning id"),
        who,
      ).toEqual([]);
    }
    await expectRefused(db.as.anon().query("select 1 from public.admission_invitations"));
    await expectRefused(
      db.as.staff("lucia").query(
        `insert into public.admission_invitations
           (family_name, child_name, stage, level, entry_year, visit_at, host_id, created_by, expires_at)
         values ('Uno', 'Alex', 'global_primary', 1, 2028, now(), $1, $1, now() + interval '1 day')`,
        [S.lucia],
      ),
      DENIED,
    );
  });

  it("refuses a coordinator another stage", async () => {
    await expectRefused(
      db.as.staff("rosa").query(
        `insert into public.admission_invitations
           (family_name, child_name, stage, level, entry_year, visit_at, host_id, created_by, expires_at)
         values ('Uno', 'Alex', 'early_years', 4, 2028, now(), $1, $1, now() + interval '1 day')`,
        [S.rosa],
      ),
      DENIED,
    );
  });

  it("keeps the family's own answers out of the team's hands", async () => {
    for (const set of ["consent_at = now(), consent_version = 'v'", "family_words = 'otra cosa'"])
      await expectRefused(
        db.as
          .staff("karen")
          .query(`update public.admission_invitations set ${set} where id = $1`, [
            admissionId("olivia"),
          ]),
        DENIED,
      );
  });
});

describeTable("admission_moments", () => {
  it("is read by the same people as its invitation", async () => {
    const count = async (who: Session) =>
      (await who.query("select 1 from public.admission_moments")).length;
    expect(await count(db.as.staff("rosa"))).toBe(2);
    for (const [who, session] of outsiders()) expect(await count(session), who).toBe(0);
  });

  it("is not written without the family's consent, nor before the visit", async () => {
    const write = (key: string) =>
      db.as.staff("karen").query(
        `insert into public.admission_moments (invitation_id, author_id, moment, behind, question)
         values ($1, auth.uid(), 'Miró la hoja durante un buen rato.', 'Sabe esperar y mirar.', '¿Qué viste?')`,
        [admissionId(key)],
      );
    await expectRefused(write("olivia"), /admission_consent_required/);
    await expectRefused(write("julian"), /admission_not_visited/);
  });

  it("is approved by someone else who may, and only while it is in review", async () => {
    const id = await draft("rosa");
    await expectRefused(approve(db.as.staff("teresa"), id), /admission_not_in_review/);
    await submit(db.as.staff("rosa"), id);
    await expectRefused(approve(db.as.staff("rosa"), id), /admission_approver_refused|check/);
    await expectRefused(approve(db.as.staff("karen"), id), /admission_approver_refused/);
    expect(await approve(db.as.staff("teresa"), id)).toHaveLength(1);
    await expectRefused(
      db.as
        .staff("rosa")
        .query(
          "update public.admission_moments set moment = moment || ' Y más.' where invitation_id = $1",
          [id],
        ),
      /admission_moment_final/,
    );
  });

  it("refuses a change of words by whoever approves, and the system too", async () => {
    const id = await draft("karen");
    await submit(db.as.staff("karen"), id);
    await expectRefused(
      db.as
        .staff("teresa")
        .query(
          "update public.admission_moments set moment = 'Otra cosa que no se vio.' where invitation_id = $1",
          [id],
        ),
      /admission_author_only/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query(
          `update public.admission_moments set moment = 'Otra cosa que no se vio.', status = 'aprobado',
                  approved_by = $2, approved_at = now() where invitation_id = $1`,
          [id, S.teresa],
        ),
      ),
      /admission_not_in_review/,
    );
  });

  it("goes with its invitation", async () => {
    const id = await draft("karen");
    await db.as
      .staff("karen")
      .query("delete from public.admission_invitations where id = $1", [id]);
    expect(
      await db.system((tx) =>
        tx.query("select 1 from public.admission_moments where invitation_id = $1", [id]),
      ),
    ).toEqual([]);
  });
});
