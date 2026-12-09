import { z } from "zod";

import { withActor, type Actor, type Tx } from "@/lib/db";
import { CONSENT_KINDS, type ConsentKind, type Stage } from "@/lib/domain/enums";
import { limaDateKey } from "@/lib/format";

import {
  consentMatrix,
  pendingCells,
  type ConsentCell,
  type DecisionRow,
  type GrantRow,
} from "./state";

/**
 * Consent capture and history (E1-07). Everything runs under the guardian's own
 * withActor: row-level security limits it to their verified children and their own rows,
 * and the consents trigger writes the history (consent_decisions) for grants and
 * withdrawals. Declines are written here.
 */

export type GuardianActor = Extract<Actor, { kind: "guardian" }>;

export interface ConsentText {
  kind: ConsentKind;
  version: string;
  title: string;
  summary: string | null;
  body: string;
  effectiveFrom: string;
  legalStatus: "pendiente_revision_legal" | "aprobado_legal";
}

export interface ChildRef {
  id: string;
  firstName: string;
  lastName: string;
  sectionName: string;
  stage: Stage;
}

export interface ConsentOverview {
  children: ChildRef[];
  texts: Partial<Record<ConsentKind, ConsentText>>;
  cells: ConsentCell[];
  pending: ConsentCell[];
  history: (DecisionRow & { childFirstName: string })[];
}

async function loadTexts(
  tx: Tx,
  today: string,
): Promise<Partial<Record<ConsentKind, ConsentText>>> {
  const rows = await tx.query<{
    kind: ConsentKind;
    version: string;
    title: string;
    summary: string | null;
    body: string;
    effective_from: string;
    legal_status: ConsentText["legalStatus"];
  }>(
    `select d.kind, d.version, d.title, d.summary, d.body, d.effective_from, d.legal_status
       from public.consent_documents d
      where d.version = app.current_consent_version(d.kind, $1::date)`,
    [today],
  );
  const texts: Partial<Record<ConsentKind, ConsentText>> = {};
  for (const r of rows) {
    texts[r.kind] = {
      kind: r.kind,
      version: r.version,
      title: r.title,
      summary: r.summary,
      body: r.body,
      effectiveFrom: r.effective_from,
      legalStatus: r.legal_status,
    };
  }
  return texts;
}

async function loadOverview(tx: Tx, actor: GuardianActor, today: string): Promise<ConsentOverview> {
  const children = (
    await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      name: string;
      stage: Stage;
    }>(
      `select st.id, st.first_name, st.last_name, s.name, s.stage
         from public.students st join public.sections s on s.id = st.section_id
        where st.id in (select app.my_student_ids())
        order by st.birth_date nulls last, st.first_name`,
    )
  ).map((r) => ({
    id: r.id,
    firstName: r.first_name,
    lastName: r.last_name,
    sectionName: r.name,
    stage: r.stage,
  }));
  const texts = await loadTexts(tx, today);
  const grants = await tx.query<GrantRow & Record<string, unknown>>(
    "select student_id, kind, version, granted_at, revoked_at from public.consents where guardian_id = $1",
    [actor.id],
  );
  const decisions = await tx.query<DecisionRow & Record<string, unknown>>(
    `select student_id, kind, version, decision, decided_at from public.consent_decisions
      where guardian_id = $1 order by decided_at desc, (decision = 'otorgado') desc`,
    [actor.id],
  );
  const contact = await tx.maybeOne<{ phone_e164: string | null }>(
    "select phone_e164 from public.guardian_contacts where guardian_id = $1",
    [actor.id],
  );
  const ids = new Set(children.map((c) => c.id));
  const cells = consentMatrix({
    studentIds: children.map((c) => c.id),
    currentVersions: Object.fromEntries(
      CONSENT_KINDS.map((k) => [k, texts[k]?.version ?? null]),
    ) as Record<ConsentKind, string | null>,
    grants,
    decisions,
    notApplicable: contact?.phone_e164 ? [] : ["whatsapp"],
  });
  const names = new Map(children.map((c) => [c.id, c.firstName]));
  return {
    children,
    texts,
    cells,
    pending: pendingCells(cells),
    history: decisions
      .filter((d) => ids.has(d.student_id))
      .map((d) => ({ ...d, childFirstName: names.get(d.student_id) ?? "" })),
  };
}

export function getConsentOverview(actor: GuardianActor, now: Date): Promise<ConsentOverview> {
  return withActor(actor, (tx) => loadOverview(tx, actor, limaDateKey(now)));
}

export const consentAnswerSchema = z.object({
  studentId: z.uuid(),
  kind: z.enum(CONSENT_KINDS),
  grant: z.boolean(),
});
export type ConsentAnswer = z.infer<typeof consentAnswerSchema>;

export class ConsentError extends Error {
  constructor(readonly code: "child_not_found" | "no_text" | "required_missing") {
    super(`${code}: consent refused`);
    this.name = "ConsentError";
  }
}

/**
 * Record answers on the texts in force today, in one transaction. A grant on an older
 * version is renewed (the old row is revoked, a new one granted). A "no" withdraws an
 * active grant or records a decline. Revocation takes effect at once: every invariant and
 * seam reads the active rows.
 */
export async function recordConsentAnswers(
  actor: GuardianActor,
  answers: readonly ConsentAnswer[],
  now: Date,
): Promise<void> {
  const parsed = z.array(consentAnswerSchema).max(64).parse(answers);
  await withActor(actor, async (tx) => {
    const overview = await loadOverview(tx, actor, limaDateKey(now));
    const childIds = new Set(overview.children.map((c) => c.id));
    for (const a of parsed) {
      if (!childIds.has(a.studentId)) throw new ConsentError("child_not_found");
      const text = overview.texts[a.kind];
      if (!text) throw new ConsentError("no_text");
      const active = await tx.maybeOne<{ id: string; version: string }>(
        `select id, version from public.consents
          where guardian_id = $1 and student_id = $2 and kind = $3 and revoked_at is null`,
        [actor.id, a.studentId, a.kind],
      );
      if (a.grant) {
        if (active?.version === text.version) continue;
        if (active) {
          await tx.query("update public.consents set revoked_at = $2 where id = $1", [
            active.id,
            now,
          ]);
        }
        await tx.query(
          `insert into public.consents (guardian_id, student_id, kind, version, granted_at)
           values ($1, $2, $3, $4, $5)`,
          [actor.id, a.studentId, a.kind, text.version, now],
        );
      } else if (active) {
        await tx.query("update public.consents set revoked_at = $2 where id = $1", [
          active.id,
          now,
        ]);
        // A "no" to a renewed text is recorded against that text, so it is not asked again.
        if (active.version !== text.version)
          await tx.query(
            `insert into public.consent_decisions (guardian_id, student_id, kind, version, decision, decided_at)
             values ($1, $2, $3, $4, 'denegado', $5)`,
            [actor.id, a.studentId, a.kind, text.version, now],
          );
      } else {
        const cell = overview.cells.find((c) => c.studentId === a.studentId && c.kind === a.kind);
        if (cell?.state === "denegado") continue;
        await tx.query(
          `insert into public.consent_decisions (guardian_id, student_id, kind, version, decision, decided_at)
           values ($1, $2, $3, $4, 'denegado', $5)`,
          [actor.id, a.studentId, a.kind, text.version, now],
        );
      }
    }
  });
}

/** Withdraw one consent now (the account screen). */
export async function revokeConsent(
  actor: GuardianActor,
  studentId: string,
  kind: ConsentKind,
  now: Date,
): Promise<void> {
  await recordConsentAnswers(actor, [{ studentId, kind, grant: false }], now);
}

/** True when the guardian has nothing left to answer (the first-access gate). */
export async function hasCompletedConsent(actor: GuardianActor, now: Date): Promise<boolean> {
  const overview = await getConsentOverview(actor, now);
  return overview.children.length > 0 && overview.pending.length === 0;
}
