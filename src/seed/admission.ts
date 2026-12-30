/**
 * Admission in the demo (migration 1008): five invented families, one at each step, so the
 * whole path can be shown from /dev. None of them has a child in the school.
 */
import type { Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { limaInstant } from "@/lib/format";

import { seedId } from "./ids";

interface Visit {
  key: string;
  family: string;
  child: string;
  stage: Stage;
  level: number;
  visit: [day: string, hour: number];
  host: string;
  /** The family's answer, when it already gave one. */
  words?: string;
  consent?: true;
  visited?: true;
  moment?: {
    author: string;
    moment: string;
    childWords: string | null;
    behind: string;
    question: string;
    approvedBy?: string;
  };
}

export const ADMISSION_VISITS: Visit[] = [
  {
    key: "olivia",
    family: "Linares",
    child: "Olivia",
    stage: "early_years",
    level: 4,
    visit: ["2027-05-31", 10],
    host: "karen",
  },
  {
    key: "julian",
    family: "Zegarra",
    child: "Julián",
    stage: "global_secondary",
    level: 1,
    visit: ["2027-05-28", 9],
    host: "rosa",
    words: "Arma y desarma todo lo que tiene motor. El último fue el ventilador de su abuela.",
    consent: true,
  },
  {
    key: "noa",
    family: "Cárdenas",
    child: "Noa",
    stage: "global_primary",
    level: 1,
    visit: ["2027-05-26", 11],
    host: "karen",
    words: "Pregunta por qué a todo, y no se conforma con la primera respuesta.",
    consent: true,
    visited: true,
  },
  {
    key: "simon",
    family: "Alarcón",
    child: "Simón",
    stage: "global_primary",
    level: 5,
    visit: ["2027-05-26", 9],
    host: "karen",
    words: "Dibuja mapas de lugares que inventa.",
    consent: true,
    visited: true,
    moment: {
      author: "karen",
      moment:
        "En el patio, Simón contó los pasos de una esquina a la otra y los anotó en la palma de su mano. Al volver, dibujó el colegio desde arriba.",
      childWords: "Si camino igual, los pasos sirven de regla.",
      behind: "Buscó su propia manera de medir y la usó para contar lo que vio.",
      question: "¿Qué lugar de la casa te gustaría dibujar visto desde arriba?",
    },
  },
  {
    key: "maia",
    family: "Bustamante",
    child: "Maia",
    stage: "global_primary",
    level: 3,
    visit: ["2027-05-25", 10],
    host: "rosa",
    words: "Le gustan los animales pequeños, los que nadie mira.",
    consent: true,
    visited: true,
    moment: {
      author: "rosa",
      moment:
        "Junto a la glorieta, Maia se agachó a mirar una fila de hormigas. Puso una hoja en el camino y esperó, sin tocarla, hasta que la primera encontró por dónde rodearla.",
      childWords: "No se perdieron. Se avisaron.",
      behind:
        "Hizo lo que hace quien investiga: cambió una sola cosa y esperó a ver qué pasaba antes de explicarlo.",
      question: "¿Cómo crees que se avisaron las hormigas?",
      approvedBy: "teresa",
    },
  },
];

export const admissionId = (key: string) => seedId(`admission:${key}`);

export async function seedAdmission(tx: Tx, ids: { staff: Record<string, string> }) {
  for (const v of ADMISSION_VISITS) {
    const id = admissionId(v.key);
    const visit = limaInstant(...v.visit);
    const hours = (n: number) => new Date(visit.getTime() + n * 3_600_000).toISOString();
    const answered = v.words ? limaInstant("2027-05-24", 19).toISOString() : null;
    await tx.query(
      `insert into public.admission_invitations
         (id, family_name, child_name, stage, level, entry_year, visit_at, host_id, created_by,
          created_at, expires_at, opened_at, confirmed_at, family_words, consent_at,
          consent_version, visited_at)
       values ($1, $2, $3, $4, $5, 2028, $6, $7, $8, $9, $10, $11, $11, $12, $13, $14, $15)`,
      [
        id,
        v.family,
        v.child,
        v.stage,
        v.level,
        visit.toISOString(),
        ids.staff[v.host],
        ids.staff.karen,
        limaInstant("2027-05-24", 11).toISOString(),
        hours(90 * 24),
        answered,
        v.words ?? null,
        v.consent ? answered : null,
        v.consent ? "admision-2026-12-30-provisional" : null,
        v.visited ? hours(1) : null,
      ],
    );
    const m = v.moment;
    if (!m) continue;
    await tx.query(
      `insert into public.admission_moments
         (invitation_id, author_id, moment, child_words, behind, question, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, ids.staff[m.author], m.moment, m.childWords, m.behind, m.question, hours(4)],
    );
    await tx.query(
      "update public.admission_moments set status = 'en_revision' where invitation_id = $1",
      [id],
    );
    if (m.approvedBy)
      await tx.query(
        `update public.admission_moments set status = 'aprobado', approved_by = $2, approved_at = $3
          where invitation_id = $1`,
        [id, ids.staff[m.approvedBy], hours(6)],
      );
  }
}
