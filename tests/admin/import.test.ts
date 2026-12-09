import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { StaffActor } from "@/lib/admin/actor";
import { parseCsv, CsvError } from "@/lib/admin/csv";
import { normalisePhone, readRosterFiles } from "@/lib/admin/roster/format";
import { applyImport, dryRunImport, getImport, ImportError } from "@/lib/admin/roster/import";
import { SAMPLE_ROSTER } from "@/lib/admin/roster/sample";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const admin = () => db.actors.staff("karen") as StaffActor;
const now = () => db.clock.now();

describe("CSV reader", () => {
  it("reads quoted fields, escaped quotes, CRLF, BOM and semicolons", () => {
    const t = parseCsv('﻿a;b\r\n"x; y";"he said ""hi"""\r\n');
    expect(t.header).toEqual(["a", "b"]);
    expect(t.rows[0]).toEqual({ line: 2, values: { a: "x; y", b: 'he said "hi"' } });
  });
  it("refuses empty files, open quotes and extra columns", () => {
    expect(() => parseCsv("  ")).toThrow(CsvError);
    expect(() => parseCsv('a,b\n"x,y\n')).toThrow(/unterminated/);
    expect(() => parseCsv("a,b\n1,2,3\n")).toThrow(/column_count/);
  });
});

describe("roster validation", () => {
  it("normalises phones to E.164 and refuses the rest", () => {
    expect(normalisePhone("+51 900-000-911")).toBe("+51900000911");
    expect(normalisePhone("900000911")).toBeNull();
    expect(normalisePhone("+0123")).toBeNull();
  });
  it("flags missing columns, bad phones, e-mails, dates, stages, roles and in-file duplicates", () => {
    const { payload, issues } = readRosterFiles(
      {
        apoderados: parseCsv(
          "codigo,nombre_completo,telefono,correo\nA1,Nombre Uno,999,\nA2,Nombre Dos,,correo-malo\nA1,Repetido,+51900000001,\nA3,Sin Contacto,,\n",
        ),
        estudiantes: parseCsv(
          "codigo,nombres,apellidos,fecha_nacimiento,seccion\nE 1,Ana,Uno,2017-02-30,4.º B\n",
        ),
        secciones: parseCsv("seccion,etapa,grado\n4.º Z,primaria,4.º\n"),
        personal: parseCsv(
          "correo,nombre_completo,nombre_visible,rol\nx@docentes.example.com,Nombre,Prof. N.,jefe\n",
        ),
        vinculos: parseCsv("codigo_apoderado,relacion\nA1,madre\n"),
      },
      2027,
    );
    const codes = issues.map((i) => `${i.file}:${i.line}:${i.code}`);
    expect(codes).toEqual(
      expect.arrayContaining([
        "apoderados:2:telefono_invalido",
        "apoderados:3:correo_invalido",
        "apoderados:4:duplicado_en_archivo",
        "apoderados:5:sin_contacto",
        "estudiantes:2:codigo_invalido",
        "estudiantes:2:fecha_invalida",
        "secciones:2:etapa_invalida",
        "personal:2:rol_invalido",
        "vinculos:1:columna_faltante",
      ]),
    );
    expect(payload.guardians).toEqual([]);
    expect(payload.students).toEqual([]);
  });
});

describe("roster import (E1-03)", () => {
  it("non-admin staff and guardians cannot run an import", async () => {
    await expect(
      dryRunImport(db.actors.staff("lucia") as StaffActor, SAMPLE_ROSTER, 2027, now()),
    ).rejects.toThrow(/row-level security|permission denied/);
  });

  it("the dry run writes nothing to the roster and reports creates", async () => {
    const before = await db.system((tx) =>
      tx.one<{ n: number }>("select count(*)::int as n from public.students"),
    );
    const dry = await dryRunImport(admin(), SAMPLE_ROSTER, 2027, now());
    expect(dry.plan.ok).toBe(true);
    expect(dry.plan.counts.estudiante.crear).toBe(3);
    expect(dry.plan.counts.apoderado.crear).toBe(4);
    expect(dry.plan.counts.vinculo.crear).toBe(4);
    expect(dry.plan.counts.seccion.crear).toBe(1);
    expect(dry.plan.counts.personal.crear).toBe(1);
    expect(dry.plan.counts.asignacion.crear).toBe(1);
    const after = await db.system((tx) =>
      tx.one<{ n: number }>("select count(*)::int as n from public.students"),
    );
    expect(after.n).toBe(before.n);
    // The stored report holds codes and counts, never names or contacts.
    const stored = await getImport(admin(), dry.importId);
    expect(JSON.stringify(stored!.report)).not.toMatch(/Ejemplo|example\.com|\+51/);
  });

  it("applies in one transaction; new links wait for the office; re-import is a no-op", async () => {
    const dry = await dryRunImport(admin(), SAMPLE_ROSTER, 2027, now());
    await applyImport(admin(), dry.importId, now());
    const links = await db.system((tx) =>
      tx.query<{ verified_at: Date | null }>(
        `select gs.verified_at from public.guardian_students gs join public.students st on st.id = gs.student_id
          where st.external_ref like 'EST-90%'`,
      ),
    );
    expect(links).toHaveLength(4);
    expect(links.every((l) => l.verified_at === null)).toBe(true);
    const phone = await db.system((tx) =>
      tx.one<{ phone_e164: string }>(
        "select c.phone_e164 from public.guardian_contacts c join public.guardians g on g.id = c.guardian_id where g.external_ref = 'APO-9001'",
      ),
    );
    expect(phone.phone_e164).toBe("+51900000911");
    // Applied: the payload is gone.
    const row = await db.system((tx) =>
      tx.one<{ payload: unknown; status: string }>(
        "select payload, status from public.roster_imports where id = $1",
        [dry.importId],
      ),
    );
    expect(row).toEqual({ payload: null, status: "aplicado" });
    // Every write was audited as the admin.
    const audited = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.audit_log where actor_role = 'admin' and action in ('students.insert', 'guardians.insert', 'guardian_students.insert')",
      ),
    );
    expect(audited.n).toBeGreaterThanOrEqual(11);

    const again = await dryRunImport(admin(), SAMPLE_ROSTER, 2027, now());
    expect(again.changes).toEqual([]);
    expect(again.plan.counts.estudiante.sin_cambios).toBe(3);
    await applyImport(admin(), again.importId, now());
    const count = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.students where external_ref like 'EST-90%'",
      ),
    );
    expect(count.n).toBe(3);
  });

  it("reports updates and conflicts against what is on file", async () => {
    const files = {
      estudiantes:
        "codigo,nombres,apellidos,fecha_nacimiento,seccion\nEST-9001,Inés María,Ejemplo Uno,2016-04-11,5.º A\nEST-9100,Nuevo,Sin Seccion,,9.º Z\n",
      apoderados: `codigo,nombre_completo,telefono\nAPO-9100,Otra Persona,+51900000101\n`,
      vinculos: "codigo_apoderado,codigo_estudiante,relacion\nAPO-0000,EST-9001,tia\n",
    };
    const dry = await dryRunImport(admin(), files, 2027, now());
    expect(dry.plan.ok).toBe(false);
    expect(dry.changes).toContainEqual({
      entity: "estudiante",
      action: "actualizar",
      key: "EST-9001",
      fields: ["nombres"],
    });
    expect(dry.plan.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(["seccion_desconocida", "contacto_en_uso", "apoderado_desconocido"]),
    );
    await expect(applyImport(admin(), dry.importId, now())).rejects.toBeInstanceOf(ImportError);
  });

  it("takes the family-facing pronoun and tutor title; an empty cell keeps what is on file", async () => {
    const files = {
      secciones: "seccion,etapa,grado,tutor_titulo\n5.º A,global_primary,5.º de primaria,maestra\n",
      estudiantes:
        "codigo,nombres,apellidos,seccion,pronombre\nEST-9001,Inés María,Ejemplo Uno,5.º A,Ella\n",
    };
    const dry = await dryRunImport(admin(), files, 2027, now());
    expect(dry.plan.ok).toBe(true);
    expect(dry.changes).toContainEqual(
      expect.objectContaining({
        entity: "estudiante",
        key: "EST-9001",
        fields: expect.arrayContaining(["pronombre"]),
      }),
    );
    await applyImport(admin(), dry.importId, now());
    const read = () =>
      db.system((tx) =>
        tx.one<{ family_pronoun: string | null; tutor_title: string | null }>(
          `select st.family_pronoun, s.tutor_title from public.students st
             join public.sections s on s.id = st.section_id where st.external_ref = 'EST-9001'`,
        ),
      );
    expect(await read()).toEqual({ family_pronoun: "ella", tutor_title: "maestra" });

    const empty = await dryRunImport(
      admin(),
      {
        secciones: "seccion,etapa,grado,tutor_titulo\n5.º A,global_primary,5.º de primaria,\n",
        estudiantes:
          "codigo,nombres,apellidos,seccion,pronombre\nEST-9001,Inés María,Ejemplo Uno,5.º A,\n",
      },
      2027,
      now(),
    );
    expect(empty.changes.filter((c) => c.key === "EST-9001" || c.key === "5.º A")).toEqual([]);
    await applyImport(admin(), empty.importId, now());
    expect(await read()).toEqual({ family_pronoun: "ella", tutor_title: "maestra" });

    const bad = readRosterFiles(
      {
        secciones: parseCsv("seccion,etapa,grado,tutor_titulo\n5.º A,global_primary,5.º,profe\n"),
        estudiantes: parseCsv(
          "codigo,nombres,apellidos,seccion,pronombre\nEST-9001,A,B,5.º A,elle\n",
        ),
      },
      2027,
    );
    expect(bad.issues.map((i) => `${i.file}:${i.code}`).sort()).toEqual([
      "estudiantes:pronombre_invalido",
      "secciones:titulo_invalido",
    ]);
  });

  it("refuses an apply when the roster changed after the dry run", async () => {
    const files = {
      estudiantes: "codigo,nombres,apellidos,seccion\nEST-9002,Tomás,Ejemplo Cambiado,5.º A\n",
    };
    const dry = await dryRunImport(admin(), files, 2027, now());
    await db.system((tx) =>
      tx.query(
        "update public.students set last_name = 'Ejemplo Cambiado' where external_ref = 'EST-9002'",
      ),
    );
    await expect(applyImport(admin(), dry.importId, now())).rejects.toThrow(/import_stale/);
  });

  it("a possible duplicate without a code is a conflict, not a second record", async () => {
    const files = {
      estudiantes:
        "codigo,nombres,apellidos,fecha_nacimiento,seccion\nEST-7777,Valentina,Quispe Torres,2017-09-12,4.º B\n",
    };
    const dry = await dryRunImport(admin(), files, 2027, now());
    expect(dry.plan.issues.map((i) => i.code)).toEqual(["posible_duplicado"]);
    expect(SEED.students.valentina).toBeTruthy();
  });
});
