import { z } from "zod";

import { withActor } from "@/lib/db";
import { CONSENT_KINDS, type ConsentKind } from "@/lib/domain/enums";

import type { StaffActor } from "./actor";

/**
 * Consent text versions (E1-07, L-02). Texts are never edited: a change is a new version,
 * and guardians are asked again on their next visit (the first-access step compares the
 * version they answered with the version in force). Until counsel approves a text, it is a
 * placeholder marked "pendiente de revisión legal" here and in the family step.
 */

export interface TextVersion {
  kind: ConsentKind;
  version: string;
  title: string;
  summary: string | null;
  body: string;
  effectiveFrom: string | null;
  legalStatus: "pendiente_revision_legal" | "aprobado_legal";
  createdAt: Date;
  publishedBy: string | null;
  /** Guardians with an active grant on this version. */
  activeGrants: number;
}

export async function listTextVersions(actor: StaffActor): Promise<TextVersion[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{
        kind: ConsentKind;
        version: string;
        title: string;
        summary: string | null;
        body: string;
        effective_from: string | null;
        legal_status: TextVersion["legalStatus"];
        created_at: Date;
        published_by: string | null;
        active: number;
      }>(
        `select d.kind, d.version, d.title, d.summary, d.body, d.effective_from, d.legal_status, d.created_at,
                (select s.display_name from public.staff s where s.id = d.published_by) as published_by,
                (select count(*)::int from public.consents c
                  where c.kind = d.kind and c.version = d.version and c.revoked_at is null) as active
           from public.consent_documents d
          order by d.kind, d.effective_from desc nulls first, d.created_at desc`,
      )
    ).map((r) => ({
      kind: r.kind,
      version: r.version,
      title: r.title,
      summary: r.summary,
      body: r.body,
      effectiveFrom: r.effective_from,
      legalStatus: r.legal_status,
      createdAt: r.created_at,
      publishedBy: r.published_by,
      activeGrants: r.active,
    })),
  );
}

export const newVersionSchema = z.object({
  kind: z.enum(CONSENT_KINDS),
  version: z.string().regex(/^\d{1,3}\.\d{1,3}$/, "Use el formato 1.1."),
  title: z.string().trim().min(3).max(120),
  summary: z.string().trim().max(240).optional(),
  body: z.string().trim().min(20, "El texto es demasiado corto.").max(20_000),
  /** Empty: saved as a draft that cannot be granted yet. */
  effectiveFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  legalApproved: z.boolean().default(false),
});

export class TextError extends Error {
  constructor(readonly code: "version_exists" | "version_not_newer") {
    super(`${code}: consent text refused`);
    this.name = "TextError";
  }
}

const cmp = (a: string, b: string) => {
  const [a1, a2] = a.split(".").map(Number) as [number, number];
  const [b1, b2] = b.split(".").map(Number) as [number, number];
  return a1 - b1 || a2 - b2;
};

export async function publishTextVersion(
  actor: StaffActor,
  input: z.input<typeof newVersionSchema>,
) {
  const v = newVersionSchema.parse(input);
  await withActor(actor, async (tx) => {
    const versions = await tx.query<{ version: string }>(
      "select version from public.consent_documents where kind = $1",
      [v.kind],
    );
    if (versions.some((x) => x.version === v.version)) throw new TextError("version_exists");
    if (versions.some((x) => cmp(x.version, v.version) >= 0))
      throw new TextError("version_not_newer");
    await tx.query(
      `insert into public.consent_documents (kind, version, title, summary, body, effective_from, legal_status, published_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        v.kind,
        v.version,
        v.title,
        v.summary || null,
        v.body,
        v.effectiveFrom || null,
        v.legalApproved ? "aprobado_legal" : "pendiente_revision_legal",
        actor.id,
      ],
    );
  });
}
