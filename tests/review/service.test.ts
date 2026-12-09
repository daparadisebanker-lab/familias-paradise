import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CURRENT_WEEK } from "@/seed";
import { bulkEligible, loadReview } from "@/lib/review/load";
import {
  acceptSuggestion,
  approveBulk,
  approveOne,
  delegateWeek,
  discardWindow,
  editWindow,
  markHardWeek,
  requestRerecord,
  revokeDelegation,
  saveHardWeek,
  startHardWeek,
} from "@/lib/review/service";
import type { Actor } from "@/lib/db";

import { expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const W = SEED.window;
const NOW = CURRENT_WEEK;
// Friday of week 13, 2:40 p. m. in Lima: before the 4:00 p. m. send.
const FRIDAY = new Date("2027-05-28T14:40:00-05:00");
const SEND = new Date("2027-05-28T16:00:00-05:00");
type Staff = Actor & { kind: "staff" };
const staff = (key: string) => db.actors.staff(key) as Staff;

const hashOf = async (id: string) =>
  (
    await db.system((tx) =>
      tx.one<{ h: string }>(
        "select app.window_content_hash(w) as h from public.windows w where id = $1",
        [id],
      ),
    )
  ).h;
const windowOf = (id: string) =>
  db.system((tx) =>
    tx.one<{
      status: string;
      scheduled_for: Date | null;
      stage_variant: string;
      moment: string | null;
    }>("select status, scheduled_for, stage_variant, moment from public.windows where id = $1", [
      id,
    ]),
  );
const approvalsOf = (id: string) =>
  db.system((tx) =>
    tx.query<{ bulk: boolean; approved_as: string; approved_by: string; content_hash: string }>(
      "select bulk, approved_as, approved_by, content_hash from public.approvals where window_id = $1",
      [id],
    ),
  );

describe("review list (E4-01)", () => {
  it("the tutor sees her section's week with checks, states and counts as in V08", async () => {
    const data = await loadReview(staff("lucia"), { now: FRIDAY });
    expect(data?.section?.name).toBe("4.º B");
    expect(data?.week.number).toBe(NOW);
    expect(data?.enrolled).toBe(18);
    const row = (k: string) => data!.rows.find((r) => r.studentId === SEED.students[k]);
    expect(row("valentina")?.state).toBe("lista");
    expect(row("samuel")?.state).toBe("por_revisar");
    expect(row("samuel")?.checks.hecho_concreto).toBe("fail");
    expect(row("camila")?.flags[0]?.check).toBe("otro_estudiante");
    expect(row("bruno")?.state).toBe("la_escribe_usted");
    expect(row("joaquin")?.state).toBe("aprobada");
    expect(row("antonella")?.state).toBe("ausente");
    expect(row("renata")?.state).toBe("sin_momento");
    expect(data?.counts.flagged).toBe(2);
    expect(data?.counts.hard).toBe(1);
    // Nobody else's names, and never another section's students.
    expect(data!.rows.every((r) => r.sectionName === "4.º B")).toBe(true);
  });
  it("another tutor never sees this section; a teacher has nothing to review", async () => {
    const diego = await loadReview(staff("diego"), { now: FRIDAY });
    expect(diego?.section?.name).toBe("3.º A");
    expect(diego!.rows.some((r) => r.studentId === SEED.students.valentina)).toBe(false);
    const other = await loadReview(staff("diego"), { now: FRIDAY, sectionId: SEED.sections["4b"] });
    expect(other?.section?.name).toBe("3.º A");
    const andres = await loadReview(staff("andres"), { now: FRIDAY });
    expect(andres?.section).toBeNull();
  });
});

describe("bulk approval (E4-03)", () => {
  it("never approves a flagged window, even when the request names it", async () => {
    const lucia = staff("lucia");
    const flagged = [W("samuel", NOW), W("camila", NOW)];
    const items = await Promise.all(
      [...flagged, W("valentina", NOW), W("bruno", NOW)].map(async (id) => ({
        windowId: id,
        seenHash: await hashOf(id),
      })),
    );
    const result = await approveBulk(lucia, { items }, FRIDAY);
    expect(result.approved).toEqual([W("valentina", NOW)]);
    expect(result.skipped.map((s) => s.windowId).sort()).toEqual(
      [...flagged, W("bruno", NOW)].sort(),
    );
    for (const id of flagged) {
      expect((await windowOf(id)).status).toBe("marcado");
      expect(await approvalsOf(id)).toEqual([]);
    }
    expect(await approvalsOf(W("bruno", NOW))).toEqual([]); // a hard week is never bulk
    const v = await windowOf(W("valentina", NOW));
    expect(v.status).toBe("programado");
    expect(new Date(v.scheduled_for!)).toEqual(SEND);
    const [a] = await approvalsOf(W("valentina", NOW));
    expect(a).toMatchObject({ bulk: true, approved_as: "tutor", approved_by: SEED.staff.lucia });
  });
  it("the database refuses a bulk approval of a window with a flag nobody looked at", async () => {
    const id = W("emilia", NOW);
    await db.system((tx) =>
      tx.query(
        `insert into public.window_flags (window_id, "check", message, resolved_at) values ($1, 'pregunta_abierta', 'Resuelta sola.', now())`,
        [id],
      ),
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.approvals (window_id, content_hash, approved_by, approved_as, bulk) values ($1, $2, $3, 'tutor', true)",
          [id, await hashOf(id), SEED.staff.lucia],
        ),
      /bulk_not_allowed/,
    );
    const r = await approveBulk(
      staff("lucia"),
      { items: [{ windowId: id, seenHash: await hashOf(id) }] },
      FRIDAY,
    );
    expect(r.approved).toEqual([]);
    // One by one, after looking at it, it can be approved.
    const one = await approveOne(
      staff("lucia"),
      { windowId: id, seenHash: await hashOf(id) },
      FRIDAY,
    );
    expect(one.approved).toEqual([id]);
  });
  it("a stale hash (the window changed after it was shown) is skipped", async () => {
    const id = W("ariana", NOW);
    const seen = await hashOf(id);
    await db.system((tx) =>
      tx.query("update public.windows set question = '¿Qué objeción escuchaste?' where id = $1", [
        id,
      ]),
    );
    const r = await approveBulk(
      staff("lucia"),
      { items: [{ windowId: id, seenHash: seen }] },
      FRIDAY,
    );
    expect(r.skipped).toEqual([{ windowId: id, reason: "stale" }]);
  });
  it("another tutor cannot approve this section's windows", async () => {
    const id = W("gael", NOW);
    const r = await approveBulk(
      staff("diego"),
      { items: [{ windowId: id, seenHash: await hashOf(id) }] },
      FRIDAY,
    );
    expect(r.approved).toEqual([]);
    expect(await approvalsOf(id)).toEqual([]);
  });
  it("approved after 4:00 p. m., a window goes in the next delivery run (rolled to Monday)", async () => {
    const id = W("isabella", NOW);
    const monday = new Date("2027-05-31T08:00:00-05:00");
    const r = await approveOne(
      staff("lucia"),
      { windowId: id, seenHash: await hashOf(id) },
      monday,
    );
    expect(r.approved).toEqual([id]);
    expect(new Date((await windowOf(id)).scheduled_for!)).toEqual(monday);
  });
});

describe("edits re-open the checks (E4-02)", () => {
  it("editing an approved window invalidates the approval and re-runs the checks", async () => {
    const lucia = staff("lucia");
    const id = W("joaquin", NOW); // approved in the seed
    expect((await windowOf(id)).status).toBe("aprobado");
    const r = await editWindow(
      lucia,
      {
        windowId: id,
        seenHash: await hashOf(id),
        moment: "Midió cuatro veces la sombra del poste antes de anotar el dato.",
        question: "¿Por qué mediste cuatro veces?",
        behind: [{ position: 1, text: "Ciencia y Tecnología: medir y registrar con precisión." }],
      },
      FRIDAY,
    );
    expect(r).toMatchObject({ status: "listo", approvalInvalidated: true, failures: [] });
    const data = await loadReview(lucia, { now: FRIDAY });
    expect(data!.rows.find((x) => x.windowId === id)?.state).toBe("aprobar_de_nuevo");
    expect(bulkEligible(data!.rows).some((x) => x.windowId === id)).toBe(false);
    const recheck = await db.system((tx) =>
      tx.query(
        "select kind from public.review_requests where window_id = $1 and resolved_at is null",
        [id],
      ),
    );
    expect(recheck).toEqual([{ kind: "revisar" }]);
  });
  it("an edit that names another student comes back flagged", async () => {
    const id = W("luciana", NOW);
    const r = await editWindow(
      staff("lucia"),
      {
        windowId: id,
        seenHash: await hashOf(id),
        moment: "Esperó a que Samuel terminara de hablar antes de dar su idea.",
        question: "¿Qué idea diste en la asamblea?",
      },
      FRIDAY,
    );
    expect(r.status).toBe("marcado");
    expect(r.failures.map((f) => f.check)).toEqual(["otro_estudiante"]);
  });
  it("a stale edit and an over-long moment are refused", async () => {
    const id = W("adrian", NOW);
    await expect(
      editWindow(
        staff("lucia"),
        { windowId: id, seenHash: "0".repeat(64), moment: "x".repeat(10), question: "¿Cómo?" },
        FRIDAY,
      ),
    ).rejects.toThrow(/stale/);
    await expect(
      editWindow(
        staff("lucia"),
        { windowId: id, seenHash: await hashOf(id), moment: "x".repeat(221), question: "¿Cómo?" },
        FRIDAY,
      ),
    ).rejects.toThrow();
  });
  it("accepting the suggestion fixes Camila's window and resolves the flag in the tutor's name", async () => {
    const id = W("camila", NOW);
    const flag = await db.system((tx) =>
      tx.one<{ id: string }>(
        "select id from public.window_flags where window_id = $1 and resolved_at is null",
        [id],
      ),
    );
    const r = await acceptSuggestion(
      staff("lucia"),
      { windowId: id, flagId: flag.id, seenHash: await hashOf(id) },
      FRIDAY,
    );
    expect(r.status).toBe("listo");
    expect((await windowOf(id)).moment).toBe(
      "Ayudó a un compañero a terminar su maqueta cuando se atrasó.",
    );
    const resolved = await db.system((tx) =>
      tx.one<{ resolved_by: string }>("select resolved_by from public.window_flags where id = $1", [
        flag.id,
      ]),
    );
    expect(resolved.resolved_by).toBe(SEED.staff.lucia);
  });
  it("re-record writes one request for Capture, idempotently", async () => {
    const id = W("samuel", NOW);
    await requestRerecord(staff("lucia"), { windowId: id, check: "hecho_concreto" }, FRIDAY);
    await requestRerecord(staff("lucia"), { windowId: id, check: "hecho_concreto" }, FRIDAY);
    const rows = await db.system((tx) =>
      tx.query('select kind, "check" from public.review_requests where window_id = $1', [id]),
    );
    expect(rows).toEqual([{ kind: "regrabar", check: "hecho_concreto" }]);
    await expect(requestRerecord(staff("diego"), { windowId: id }, FRIDAY)).rejects.toThrow(
      /not_found/,
    );
  });
  it("discard needs a reason and is final", async () => {
    const id = W("santiago", NOW);
    await expect(discardWindow(staff("lucia"), { windowId: id, reason: "" })).rejects.toThrow();
    await discardWindow(staff("lucia"), {
      windowId: id,
      reason: "Se repite con la semana pasada.",
    });
    expect((await windowOf(id)).status).toBe("descartado");
  });
});

describe("hard week (E4-04)", () => {
  const hard = {
    moment: "Se frustró con las fracciones y el jueves no quiso seguir.",
    contextLine: "No es grave y no es nuevo.",
    aula: "Paramos, respiró y el viernes retomó con material concreto.",
    propuesta: "Cuatro martes de refuerzo conmigo, de 3:10 a 3:50 p. m.",
    goal: {
      label: "Su Mapa Personal · Ser",
      text: "Su meta es «decir cómo me siento». La usó.",
      goalId: null,
    },
    question: "¿Qué fue lo más difícil de esta semana?",
    guidance: "Escuche.",
  };
  it("marking a drafted window as hard clears the automatic draft", async () => {
    const id = W("lucas", NOW);
    await markHardWeek(staff("lucia"), { windowId: id }, FRIDAY);
    const w = await windowOf(id);
    expect(w).toMatchObject({ status: "dificil", stage_variant: "dificil", moment: null });
    const behind = await db.system((tx) =>
      tx.query("select 1 from public.window_behind where window_id = $1", [id]),
    );
    expect(behind).toEqual([]);
  });
  it("the tutor writes every field, Psicología is informed, and it is approved one by one", async () => {
    const id = W("bruno", NOW);
    const saved = await saveHardWeek(
      staff("lucia"),
      { windowId: id, seenHash: await hashOf(id), ...hard },
      FRIDAY,
    );
    expect(saved.referred).toBe(true);
    const behind = await db.system((tx) =>
      tx.query<{ kind: string }>(
        "select kind from public.window_behind where window_id = $1 order by position",
        [id],
      ),
    );
    expect(behind.map((b) => b.kind)).toEqual(["aula", "propuesta", "mapa"]);
    const r = await approveOne(staff("lucia"), { windowId: id, seenHash: saved.hash }, FRIDAY);
    expect(r.approved).toEqual([id]);
    expect((await windowOf(id)).status).toBe("programado");
    // Still one referral (the seed already had one for this hard week).
    const refs = await db.system((tx) =>
      tx.query("select 1 from public.psychology_referrals where window_id = $1", [id]),
    );
    expect(refs).toHaveLength(1);
  });
  it("a hard week can start for a student with no window; the referral is created", async () => {
    // Renata has a sin_momento row: mark it.
    await markHardWeek(staff("lucia"), { windowId: W("renata", NOW) }, FRIDAY);
    const id = W("renata", NOW);
    await saveHardWeek(
      staff("lucia"),
      { windowId: id, seenHash: await hashOf(id), ...hard, goal: null },
      FRIDAY,
    );
    const refs = await db.system((tx) =>
      tx.query<{ referred_by: string }>(
        "select referred_by from public.psychology_referrals where window_id = $1",
        [id],
      ),
    );
    expect(refs).toEqual([{ referred_by: SEED.staff.lucia }]);
    const again = await startHardWeek(staff("lucia"), {
      studentId: SEED.students.renata,
      weekId: SEED.week(NOW),
    });
    expect(again).toEqual({ windowId: id, existed: true });
  });
  it("another tutor cannot write a hard week in this section", async () => {
    await expect(
      saveHardWeek(
        staff("diego"),
        { windowId: W("bruno", NOW), seenHash: "0".repeat(64), ...hard },
        FRIDAY,
      ),
    ).rejects.toThrow(/not_found/);
  });
  it("a hard week that names a classmate is not saved, and is not approved if written around the editor", async () => {
    const id = W("lucas", NOW);
    await expect(
      saveHardWeek(
        staff("lucia"),
        {
          windowId: id,
          seenHash: await hashOf(id),
          ...hard,
          aula: "Discutió con Samuel en el recreo y hablamos los tres.",
          goal: null,
        },
        FRIDAY,
      ),
    ).rejects.toThrow(/names_student/);
    expect((await windowOf(id)).moment).toBeNull();
    // Written straight into the table (not through the editor): approval still refuses it.
    await saveHardWeek(
      staff("lucia"),
      { windowId: id, seenHash: await hashOf(id), ...hard, goal: null },
      FRIDAY,
    );
    await db.as
      .staff("lucia")
      .query("update public.windows set moment = $2 where id = $1", [
        id,
        "Se frustró y Camila lo ayudó con las fracciones el jueves.",
      ]);
    const r = await approveOne(
      staff("lucia"),
      { windowId: id, seenHash: await hashOf(id) },
      FRIDAY,
    );
    expect(r.approved).toEqual([]);
    expect(r.skipped[0]?.reason).toBe("names_student");
  });
});

describe("delegation (E4-07)", () => {
  it("the delegated coordinator reviews and approves 3.º A as delegate", async () => {
    const rosa = staff("rosa");
    const data = await loadReview(rosa, { now: FRIDAY });
    expect(data?.section?.name).toBe("3.º A");
    expect(data?.section?.capacity).toBe("delegate");
    const ready = bulkEligible(data!.rows);
    expect(ready.length).toBeGreaterThan(0);
    const r = await approveBulk(
      rosa,
      { items: ready.map((x) => ({ windowId: x.windowId, seenHash: x.hash })) },
      FRIDAY,
    );
    expect(r.approved.length).toBe(ready.length);
    const [a] = await approvalsOf(r.approved[0]!);
    expect(a?.approved_as).toBe("delegate");
  });
  it("a tutor delegates her section for a week and can revoke it", async () => {
    const lucia = staff("lucia");
    const next = SEED.week(NOW + 1);
    const { id } = await delegateWeek(
      lucia,
      { sectionId: SEED.sections["4b"], weekId: next, delegateId: SEED.staff.rosa },
      FRIDAY,
    );
    const again = await delegateWeek(
      lucia,
      { sectionId: SEED.sections["4b"], weekId: next, delegateId: SEED.staff.rosa },
      FRIDAY,
    );
    expect(again.id).toBe(id);
    await expect(
      delegateWeek(
        staff("diego"),
        { sectionId: SEED.sections["4b"], weekId: next, delegateId: SEED.staff.rosa },
        FRIDAY,
      ),
    ).rejects.toThrow(/row-level security|permission/);
    await expect(revokeDelegation(staff("diego"), { delegationId: id }, FRIDAY)).rejects.toThrow(
      /not_found/,
    );
    await revokeDelegation(lucia, { delegationId: id }, FRIDAY);
  });
});
