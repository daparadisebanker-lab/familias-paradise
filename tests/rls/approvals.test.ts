import { afterAll, beforeAll, expect, it } from "vitest";

import { CURRENT_WEEK } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type Session, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const W = SEED.window;
const NOW = CURRENT_WEEK;

const hashOf = async (as: Session, windowId: string) =>
  (
    await as.one<{ h: string }>(
      "select app.window_content_hash(w) as h from public.windows w where w.id = $1",
      [windowId],
    )
  ).h;

const statusOf = async (windowId: string) =>
  (
    await db.system((tx) =>
      tx.one<{ status: string }>("select status from public.windows where id = $1", [windowId]),
    )
  ).status;

async function approve(
  as: Session,
  windowId: string,
  capacity: "tutor" | "delegate",
  hash?: string,
) {
  const h = hash ?? (await hashOf(as, windowId));
  return as.query(
    "insert into public.approvals (window_id, content_hash, approved_by, approved_as) values ($1, $2, $3, $4) returning id",
    [windowId, h, as.actor.kind === "staff" ? as.actor.id : null, capacity],
  );
}

describeTable("approvals", () => {
  it("staff of the section read approvals; families, other tutors and leadership do not", async () => {
    expect(
      (
        await db.as
          .staff("lucia")
          .query("select id from public.approvals where window_id = $1", [W("joaquin", NOW)])
      ).length,
    ).toBe(1);
    expect(
      await db.as
        .staff("diego")
        .query("select id from public.approvals where window_id = $1", [W("joaquin", NOW)]),
    ).toEqual([]);
    expect(await db.as.guardian("rosa_torres").query("select id from public.approvals")).toEqual(
      [],
    );
    expect(await db.as.staff("teresa").query("select id from public.approvals")).toEqual([]);
  });
  it("the tutor approves exactly the content they saw", async () => {
    const lucia = db.as.staff("lucia");
    const id = W("emilia", NOW);
    await expectRefused(approve(lucia, id, "tutor", "0".repeat(64)), /approval_stale/);
    expect(await approve(lucia, id, "tutor")).toHaveLength(1);
    await lucia.query("update public.windows set status = 'aprobado' where id = $1", [id]);
    expect(await statusOf(id)).toBe("aprobado");
  });
  it("an approval with a hash from before an edit is refused", async () => {
    const lucia = db.as.staff("lucia");
    const id = W("gael", NOW);
    const seen = await hashOf(lucia, id);
    await lucia.query(
      "update public.windows set question = '¿Dónde viste el agua evaporarse?' where id = $1",
      [id],
    );
    await expectRefused(approve(lucia, id, "tutor", seen), /approval_stale/);
  });
  it("a window cannot be marked approved without an approval record", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.windows set status = 'aprobado' where id = $1", [
          W("valentina", NOW),
        ]),
      /approval_required/,
    );
    // Not even by the system.
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.windows set status = 'aprobado' where id = $1", [
          W("valentina", NOW),
        ]),
      ),
      /approval_required/,
    );
  });
  it("a flagged window cannot be approved", async () => {
    await expectRefused(
      approve(db.as.staff("lucia"), W("samuel", NOW), "tutor"),
      /approval_wrong_status/,
    );
  });
  it("editing an approved window sends it back to review", async () => {
    const lucia = db.as.staff("lucia");
    const id = W("joaquin", NOW);
    expect(await statusOf(id)).toBe("aprobado");
    await lucia.query(
      "update public.windows set moment = 'Midió cuatro veces la sombra del poste antes de anotar el dato.' where id = $1",
      [id],
    );
    expect(await statusOf(id)).toBe("borrador");
    await expectRefused(
      lucia.query("update public.windows set status = 'programado' where id = $1", [id]),
      /invalid_transition|approval_required/,
    );
  });
  it("only the section tutor or the delegated coordinator may approve", async () => {
    const seen = await hashOf(db.as.staff("lucia"), W("isabella", NOW));
    await expectRefused(approve(db.as.staff("diego"), W("isabella", NOW), "tutor", seen), DENIED);
    await expectRefused(approve(db.as.staff("andres"), W("isabella", NOW), "tutor", seen), DENIED);
    await expectRefused(approve(db.as.staff("teresa"), W("isabella", NOW), "tutor", seen), DENIED);
    await expectRefused(approve(db.as.staff("rosa"), W("isabella", NOW), "delegate", seen), DENIED);
  });
  it("the delegated coordinator approves in 3.º A as delegate, never as tutor", async () => {
    const { id } = await db.system((tx) =>
      tx.one<{ id: string }>(
        "select w.id from public.windows w join public.students s on s.id = w.student_id where s.section_id = $1 and w.week_id = $2 and w.status = 'listo' limit 1",
        [SEED.sections["3a"], SEED.week(NOW)],
      ),
    );
    const rosa = db.as.staff("rosa");
    await expectRefused(approve(rosa, id, "tutor"), DENIED);
    expect(await approve(rosa, id, "delegate")).toHaveLength(1);
  });
  it("nobody signs an approval in someone else's name", async () => {
    const lucia = db.as.staff("lucia");
    const id = W("luciana", NOW);
    await expectRefused(
      lucia.query(
        "insert into public.approvals (window_id, content_hash, approved_by, approved_as) values ($1, $2, $3, 'tutor')",
        [id, await hashOf(lucia, id), SEED.staff.diego],
      ),
      DENIED,
    );
  });
  it("approvals are append-only, even for the system", async () => {
    await expectRefused(db.as.staff("lucia").query("delete from public.approvals"), DENIED);
    await expectRefused(
      db.system((tx) => tx.query("update public.approvals set bulk = true")),
      /append_only/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.approvals")),
      /append_only/,
    );
  });
  it("delivered content is locked", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.windows set moment = 'Otro texto para la ventana.' where id = $1", [
          W("valentina", 12),
        ]),
      /window_content_locked/,
    );
  });
  it("families cannot approve", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.approvals (window_id, content_hash, approved_by, approved_as) values ($1, $2, $3, 'tutor')",
          [W("valentina", NOW), "0".repeat(64), SEED.staff.lucia],
        ),
      DENIED,
    );
  });
});

describeTable("deliveries", () => {
  it("staff of the section read delivery status; families and other staff do not", async () => {
    expect(
      (
        await db.as
          .staff("lucia")
          .query("select id from public.deliveries where window_id = $1", [W("valentina", 12)])
      ).length,
    ).toBe(2);
    expect(
      await db.as
        .staff("diego")
        .query("select id from public.deliveries where window_id = $1", [W("valentina", 12)]),
    ).toEqual([]);
    expect(await db.as.guardian("rosa_torres").query("select id from public.deliveries")).toEqual(
      [],
    );
    expect(await db.as.staff("teresa").query("select id from public.deliveries")).toEqual([]);
  });
  it("only the delivery job writes deliveries", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.deliveries (window_id, guardian_id, channel) values ($1, $2, 'whatsapp')",
          [W("valentina", 12), SEED.guardians.rosa_torres],
        ),
      DENIED,
    );
  });
  it("an unapproved window cannot be delivered, not even by the system", async () => {
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "insert into public.deliveries (window_id, guardian_id, channel) values ($1, $2, 'whatsapp')",
          [W("valentina", NOW), SEED.guardians.rosa_torres],
        ),
      ),
      /delivery_not_scheduled/,
    );
  });

  // Bruno's hard week: tutor completes and approves it, then the job delivers to both households.
  it("delivery respects verification and the WhatsApp consent of each guardian", async () => {
    const id = W("bruno", NOW);
    const lucia = db.as.staff("lucia");
    await lucia.query(
      "update public.windows set moment = 'Esta semana le costó concentrarse en clase.', question = '¿Qué fue lo más difícil de esta semana?' where id = $1",
      [id],
    );
    await approve(lucia, id, "tutor");
    await lucia.query("update public.windows set status = 'aprobado' where id = $1", [id]);
    await db.system((tx) =>
      tx.query(
        "update public.windows set status = 'programado', scheduled_for = now() where id = $1",
        [id],
      ),
    );

    const deliver = (guardian: string, channel: string) =>
      db.system((tx) =>
        tx.query(
          "insert into public.deliveries (window_id, guardian_id, channel) values ($1, $2, $3) returning approval_id",
          [id, SEED.guardians[guardian], channel],
        ),
      );

    // Luis withheld WhatsApp: only e-mail.
    await expectRefused(deliver("luis_mendoza", "whatsapp"), /consent_required: whatsapp/);
    const [byEmail] = await deliver("luis_mendoza", "email");
    expect(byEmail!.approval_id).toBeTruthy();
    expect(await deliver("carmen_paredes", "whatsapp")).toHaveLength(1);
    // Pedro is not linked to Bruno (and is not verified for Camila).
    await expectRefused(deliver("pedro_ramos", "email"), /guardian_not_verified/);
  });
  it("a delivery's identity never changes and it is never deleted", async () => {
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.deliveries set guardian_id = $1 where window_id = $2", [
          SEED.guardians.jorge_quispe,
          W("valentina", 12),
        ]),
      ),
      /delivery_identity_immutable/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.deliveries")),
      /append_only/,
    );
  });
});
