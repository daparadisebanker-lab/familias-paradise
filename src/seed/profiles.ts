/**
 * The fictional students' profiles (SIEWEB_REGISTER SW-12 and SW-13, migration 1007).
 * Every document number starts with four zeros, every phone is from the seed's range and
 * every address names a street that does not exist.
 */
import type { Tx } from "@/lib/db";
import { limaInstant } from "@/lib/format";

import type { GuardianSeed, SectionSeed } from "./data";
import { seedId } from "./ids";

interface ProfileSeed {
  key: string;
  student: string;
  part: "identidad" | "hogar" | "emergencia" | "pago";
  household: number;
  data: Record<string, unknown>;
  status: "vigente" | "propuesto";
  source: "admision" | "familia";
  guardian?: string;
  day: string;
  /** Siblings given at once. */
  batch?: string;
}

const ADMISSION = "2026-12-14";
const person = (name: string, relationship: string, phone: string) => ({
  name,
  relationship,
  phone,
});
const QUISPE = ["valentina", "mateo", "thiago"];

export function planProfiles(
  sections: readonly SectionSeed[],
  guardians: readonly GuardianSeed[],
): ProfileSeed[] {
  const out: ProfileSeed[] = [];
  const add = (p: Omit<ProfileSeed, "key">) =>
    out.push({ ...p, key: `profile:${p.student}:${p.part}:${p.household}:${p.status}` });
  const named = new Set([...QUISPE, "camila", "bruno"]);
  const students = sections.flatMap((s) => s.students);
  students.forEach((st, i) => {
    add({
      student: st.key,
      part: "identidad",
      household: 0,
      data: {
        documentKind: "dni",
        documentNumber: String(101 + i).padStart(8, "0"),
        birthPlace: "Tacna",
      },
      status: "vigente",
      source: "admision",
      day: ADMISSION,
    });
    if (named.has(st.key)) return;
    // One in seven has nobody to call yet: the class list must show it.
    const g = guardians.find((x) => x.phone && x.children.some((c) => c.student === st.key));
    if (!g || i % 7 === 1) return;
    const link = g.children.find((c) => c.student === st.key)!;
    add({
      student: st.key,
      part: "emergencia",
      household: link.household,
      data: { people: [person(g.fullName, link.relationship, g.phone!)] },
      status: "vigente",
      source: "admision",
      day: ADMISSION,
    });
  });

  // Familia Quispe Torres: one home for three; Thiago has nobody to call yet.
  for (const student of QUISPE) {
    add({
      student,
      part: "hogar",
      household: 1,
      data: {
        address: "Calle Los Ejemplos 123, Tacna",
        reference: "Portón verde, frente al parque",
        phone: "+51900000101",
      },
      status: "vigente",
      source: "admision",
      day: ADMISSION,
      batch: "quispe:hogar",
    });
    add({
      student,
      part: "pago",
      household: 0,
      data: { guardianId: seedId("guardian:jorge_quispe") },
      status: "vigente",
      source: "admision",
      day: ADMISSION,
    });
    if (student !== "thiago")
      add({
        student,
        part: "emergencia",
        household: 1,
        data: {
          people: [
            person("Rosa Torres Mamani", "madre", "+51900000101"),
            person("Jorge Quispe Ramos", "padre", "+51900000102"),
            person("Elena Mamani Luna", "abuela", "+51900000103"),
          ],
        },
        status: "vigente",
        source: "admision",
        day: ADMISSION,
      });
  }
  add({
    student: "camila",
    part: "emergencia",
    household: 1,
    data: { people: [person("Milagros Huamán Ccori", "madre", "+51900000201")] },
    status: "vigente",
    source: "familia",
    guardian: "milagros_huaman",
    day: "2027-03-08",
  });
  // Bruno has two homes. His father's has just moved, and the office has not seen it yet.
  add({
    student: "bruno",
    part: "hogar",
    household: 1,
    data: { address: "Pasaje de la Muestra 45, Tacna", reference: null, phone: null },
    status: "vigente",
    source: "admision",
    day: ADMISSION,
  });
  add({
    student: "bruno",
    part: "emergencia",
    household: 1,
    data: { people: [person("Carmen Paredes Luna", "madre", "+51900000301")] },
    status: "vigente",
    source: "admision",
    day: ADMISSION,
  });
  for (const [status, address, day] of [
    ["vigente", "Avenida Ficticia 780, Tacna", ADMISSION],
    ["propuesto", "Calle Inventada 210, Tacna", "2027-05-26"],
  ] as const)
    add({
      student: "bruno",
      part: "hogar",
      household: 2,
      data: { address, reference: null, phone: null },
      status,
      source: status === "vigente" ? "admision" : "familia",
      guardian: status === "vigente" ? undefined : "luis_mendoza",
      day,
    });
  return out;
}

export async function seedProfiles(
  tx: Tx,
  plan: readonly ProfileSeed[],
  ids: { students: Record<string, string>; guardians: Record<string, string> },
): Promise<void> {
  for (const p of plan)
    await tx.query(
      `insert into public.profile_records
         (id, student_id, part, household, data, status, source, given_by_guardian, given_at, batch)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10)`,
      [
        seedId(p.key),
        ids.students[p.student],
        p.part,
        p.household,
        JSON.stringify(p.data),
        p.status,
        p.source,
        p.guardian ? ids.guardians[p.guardian] : null,
        limaInstant(p.day, 11),
        seedId(`profile:batch:${p.batch ?? p.key}`),
      ],
    );
}
