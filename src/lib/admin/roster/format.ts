import { STAFF_ROLES, type StaffRole } from "@/lib/db";
import { STAGES, type Stage } from "@/lib/domain/enums";

import type { CsvTable } from "../csv";

export type TutorTitle = "tutora" | "tutor" | "maestra" | "maestro";
export type Pronoun = "el" | "ella";
export const TUTOR_TITLES: readonly TutorTitle[] = ["tutora", "tutor", "maestra", "maestro"];
/** Accepted spellings in the CSV → the stored value (students.family_pronoun). */
const PRONOUNS: Record<string, Pronoun> = { él: "el", el: "el", ella: "ella" };

/**
 * Roster import format (E1-03). Six CSV files, each optional, one row per record. The
 * columns are documented here and rendered on /admin/importar; docs/ROSTER_IMPORT.md has
 * the same table. Keys make re-imports idempotent: sections by (year, name), staff by
 * school e-mail, students and guardians by the school's own code ("codigo"), links by the
 * pair of codes, assignments by (e-mail, section).
 */

export const ROSTER_FILES = [
  "secciones",
  "personal",
  "estudiantes",
  "apoderados",
  "vinculos",
  "asignaciones",
] as const;
export type RosterFile = (typeof ROSTER_FILES)[number];

export interface ColumnSpec {
  name: string;
  required: boolean;
  help: string;
  example: string;
}

export const ROSTER_COLUMNS: Record<RosterFile, { label: string; columns: ColumnSpec[] }> = {
  secciones: {
    label: "Secciones",
    columns: [
      {
        name: "seccion",
        required: true,
        help: "Nombre como lo leen las familias.",
        example: "4.º B",
      },
      {
        name: "etapa",
        required: true,
        help: "early_years, global_primary o global_secondary.",
        example: "global_primary",
      },
      {
        name: "grado",
        required: true,
        help: "Grado para los borradores.",
        example: "4.º de primaria",
      },
      {
        name: "tutor_correo",
        required: false,
        help: "Correo del colegio del tutor.",
        example: "tutor.ficticio@docentes.example.com",
      },
      {
        name: "tutor_titulo",
        required: false,
        help: "Cómo lo nombran las familias: tutora, tutor, maestra o maestro. Vacío conserva el actual; sin dato, el texto es neutro.",
        example: "tutora",
      },
    ],
  },
  personal: {
    label: "Personal",
    columns: [
      {
        name: "correo",
        required: true,
        help: "Correo del colegio. Es la clave.",
        example: "tutor.ficticio@docentes.example.com",
      },
      {
        name: "nombre_completo",
        required: true,
        help: "Solo lo ve la oficina.",
        example: "Nombre Ficticio Apellido",
      },
      {
        name: "nombre_visible",
        required: true,
        help: "Como lo ven las familias.",
        example: "Prof. Nombre F.",
      },
      {
        name: "rol",
        required: true,
        help: "teacher, tutor, coordinator, psychology, leadership o admin.",
        example: "tutor",
      },
      { name: "telefono", required: false, help: "Formato +51…", example: "+51900000999" },
      { name: "activo", required: false, help: "si o no. Vacío es si.", example: "si" },
    ],
  },
  estudiantes: {
    label: "Estudiantes",
    columns: [
      {
        name: "codigo",
        required: true,
        help: "Código del colegio (o de SIEWEB). Es la clave.",
        example: "EST-0001",
      },
      { name: "nombres", required: true, help: "", example: "Nombre" },
      { name: "apellidos", required: true, help: "", example: "Apellido Ficticio" },
      { name: "fecha_nacimiento", required: false, help: "AAAA-MM-DD.", example: "2017-05-14" },
      {
        name: "seccion",
        required: true,
        help: "Una sección de este año (en el archivo o ya registrada).",
        example: "4.º B",
      },
      {
        name: "pronombre",
        required: false,
        help: "él o ella, para los textos a la familia. Vacío conserva el actual; sin dato, el texto es neutro.",
        example: "ella",
      },
    ],
  },
  apoderados: {
    label: "Apoderados",
    columns: [
      {
        name: "codigo",
        required: true,
        help: "Código del colegio. Es la clave.",
        example: "APO-0001",
      },
      { name: "nombre_completo", required: true, help: "", example: "Nombre Ficticio Apellido" },
      { name: "nombre_preferido", required: false, help: "Cómo le llamamos.", example: "Nombre" },
      {
        name: "telefono",
        required: false,
        help: "Formato +51…; teléfono o correo, al menos uno.",
        example: "+51900000998",
      },
      {
        name: "correo",
        required: false,
        help: "",
        example: "apoderado.ficticio@familias.example.com",
      },
    ],
  },
  vinculos: {
    label: "Vínculos",
    columns: [
      { name: "codigo_apoderado", required: true, help: "", example: "APO-0001" },
      { name: "codigo_estudiante", required: true, help: "", example: "EST-0001" },
      {
        name: "relacion",
        required: true,
        help: "madre, padre, abuela, tutor legal…",
        example: "madre",
      },
      {
        name: "hogar",
        required: false,
        help: "1 a 9. Dos hogares del mismo estudiante usan números distintos.",
        example: "1",
      },
    ],
  },
  asignaciones: {
    label: "Asignaciones",
    columns: [
      {
        name: "correo",
        required: true,
        help: "Correo del docente.",
        example: "docente.ficticio@docentes.example.com",
      },
      { name: "seccion", required: true, help: "", example: "4.º B" },
      { name: "area", required: false, help: "Área que enseña.", example: "Inglés" },
    ],
  },
};

export type IssueCode =
  | "columna_faltante"
  | "campo_requerido"
  | "telefono_invalido"
  | "correo_invalido"
  | "fecha_invalida"
  | "etapa_invalida"
  | "titulo_invalido"
  | "pronombre_invalido"
  | "rol_invalido"
  | "codigo_invalido"
  | "hogar_invalido"
  | "texto_largo"
  | "duplicado_en_archivo"
  | "seccion_desconocida"
  | "personal_desconocido"
  | "apoderado_desconocido"
  | "estudiante_desconocido"
  | "contacto_en_uso"
  | "correo_en_uso"
  | "posible_duplicado"
  | "vinculo_revocado"
  | "sin_contacto";

export const ISSUE_COPY: Record<IssueCode, string> = {
  columna_faltante: "Falta una columna obligatoria.",
  campo_requerido: "Falta un dato obligatorio.",
  telefono_invalido: "El teléfono debe tener el formato +51 seguido del número.",
  correo_invalido: "El correo no tiene un formato válido.",
  fecha_invalida: "La fecha debe ir como AAAA-MM-DD.",
  etapa_invalida: "La etapa debe ser early_years, global_primary o global_secondary.",
  titulo_invalido: "El título debe ser tutora, tutor, maestra o maestro.",
  pronombre_invalido: "El pronombre debe ser él o ella.",
  rol_invalido: "El rol no existe.",
  codigo_invalido: "El código solo admite letras, números, punto, guion y guion bajo.",
  hogar_invalido: "El hogar debe ser un número del 1 al 9.",
  texto_largo: "El texto es más largo de lo permitido.",
  duplicado_en_archivo: "Este registro aparece dos veces en el archivo.",
  seccion_desconocida: "La sección no existe este año ni está en el archivo de secciones.",
  personal_desconocido: "Ese correo no es de nadie del personal.",
  apoderado_desconocido: "Ese código de apoderado no existe.",
  estudiante_desconocido: "Ese código de estudiante no existe.",
  contacto_en_uso: "Ese teléfono o correo ya es de otro apoderado.",
  correo_en_uso: "Ese correo ya es de otra persona del personal.",
  posible_duplicado:
    "Ya hay un estudiante con el mismo nombre y fecha, sin código. Asígnele el código a mano antes de importar.",
  vinculo_revocado:
    "Este vínculo fue retirado por la oficina. Revíselo en Vínculos antes de importar.",
  sin_contacto: "Cada apoderado necesita un teléfono o un correo.",
};

export interface Issue {
  file: RosterFile;
  line: number;
  field?: string;
  code: IssueCode;
  /** error: the row is wrong. conflict: the row is fine but clashes with what is on file. */
  level: "error" | "conflict";
}

export interface SectionIn {
  line: number;
  name: string;
  stage: Stage;
  grade: string;
  tutorEmail: string | null;
  /** null: the column was empty; keep what is on file. */
  tutorTitle: TutorTitle | null;
}
export interface StaffIn {
  line: number;
  email: string;
  fullName: string;
  displayName: string;
  role: StaffRole;
  phone: string | null;
  active: boolean;
}
export interface StudentIn {
  line: number;
  ref: string;
  first: string;
  last: string;
  birth: string | null;
  section: string;
  /** null: the column was empty; keep what is on file. */
  pronoun: Pronoun | null;
}
export interface GuardianIn {
  line: number;
  ref: string;
  fullName: string;
  preferredName: string | null;
  phone: string | null;
  email: string | null;
}
export interface LinkIn {
  line: number;
  guardianRef: string;
  studentRef: string;
  relationship: string;
  household: number;
}
export interface AssignmentIn {
  line: number;
  email: string;
  section: string;
  area: string | null;
}

export interface RosterPayload {
  schoolYear: number;
  sections: SectionIn[];
  staff: StaffIn[];
  students: StudentIn[];
  guardians: GuardianIn[];
  links: LinkIn[];
  assignments: AssignmentIn[];
}

const E164 = /^\+[1-9][0-9]{7,14}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const REF = /^[A-Za-z0-9._-]{1,40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Phones: spaces, dots, hyphens and brackets are removed; the result must be E.164. */
export function normalisePhone(raw: string): string | null {
  const v = raw.replace(/[\s.()-]/g, "");
  return E164.test(v) ? v : null;
}

const ROLE_ALIASES: Record<string, StaffRole> = {
  docente: "teacher",
  profesor: "teacher",
  tutora: "tutor",
  coordinacion: "coordinator",
  coordinadora: "coordinator",
  coordinador: "coordinator",
  psicologia: "psychology",
  direccion: "leadership",
  oficina: "admin",
  honest: "honest_manager",
  cocina: "kitchen",
  distribucion: "distribution",
};

function validDate(v: string): boolean {
  if (!DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Validate and normalise the uploaded files. Rows with errors are left out of the payload. */
export function readRosterFiles(
  tables: Partial<Record<RosterFile, CsvTable>>,
  schoolYear: number,
): { payload: RosterPayload; issues: Issue[] } {
  const issues: Issue[] = [];
  const payload: RosterPayload = {
    schoolYear,
    sections: [],
    staff: [],
    students: [],
    guardians: [],
    links: [],
    assignments: [],
  };

  for (const file of ROSTER_FILES) {
    const table = tables[file];
    if (!table) continue;
    const missing = ROSTER_COLUMNS[file].columns.filter(
      (c) => c.required && !table.header.includes(c.name),
    );
    if (missing.length) {
      for (const c of missing)
        issues.push({ file, line: 1, field: c.name, code: "columna_faltante", level: "error" });
      continue;
    }
    const seen = new Set<string>();
    for (const { line, values } of table.rows) {
      const rowIssues: Issue[] = [];
      const flag = (field: string, code: IssueCode) =>
        rowIssues.push({ file, line, field, code, level: "error" });
      const get = (name: string, max = 120): string => {
        const v = values[name] ?? "";
        if (v.length > max) flag(name, "texto_largo");
        return v;
      };
      for (const c of ROSTER_COLUMNS[file].columns) {
        if (c.required && !(values[c.name] ?? "").trim()) flag(c.name, "campo_requerido");
      }
      const optionalPhone = (name: string) => {
        const raw = get(name, 30);
        if (!raw) return null;
        const p = normalisePhone(raw);
        if (!p) flag(name, "telefono_invalido");
        return p;
      };
      const optionalEmail = (name: string) => {
        const raw = get(name, 200).toLowerCase();
        if (!raw) return null;
        if (!EMAIL.test(raw)) flag(name, "correo_invalido");
        return raw;
      };
      const ref = (name: string) => {
        const v = get(name, 40);
        if (v && !REF.test(v)) flag(name, "codigo_invalido");
        return v;
      };
      let key = "";
      switch (file) {
        case "secciones": {
          const name = get("seccion", 40);
          const stage = get("etapa").toLowerCase().replace(/\s+/g, "_");
          if (stage && !STAGES.includes(stage as Stage)) flag("etapa", "etapa_invalida");
          const grade = get("grado", 40);
          const tutorEmail = optionalEmail("tutor_correo");
          const title = get("tutor_titulo").toLowerCase();
          if (title && !TUTOR_TITLES.includes(title as TutorTitle))
            flag("tutor_titulo", "titulo_invalido");
          key = name.toLowerCase();
          if (!rowIssues.length)
            payload.sections.push({
              line,
              name,
              stage: stage as Stage,
              grade,
              tutorEmail,
              tutorTitle: title ? (title as TutorTitle) : null,
            });
          break;
        }
        case "personal": {
          const email = optionalEmail("correo") ?? "";
          const rawRole = get("rol").toLowerCase();
          const role = (STAFF_ROLES as readonly string[]).includes(rawRole)
            ? (rawRole as StaffRole)
            : ROLE_ALIASES[rawRole];
          if (rawRole && !role) flag("rol", "rol_invalido");
          const display = get("nombre_visible", 40);
          const activeRaw = get("activo").toLowerCase();
          key = email;
          if (!rowIssues.length)
            payload.staff.push({
              line,
              email,
              fullName: get("nombre_completo"),
              displayName: display,
              role: role!,
              phone: optionalPhone("telefono"),
              active: !["no", "false", "0", "inactivo"].includes(activeRaw),
            });
          break;
        }
        case "estudiantes": {
          const code = ref("codigo");
          const birth = get("fecha_nacimiento");
          if (birth && !validDate(birth)) flag("fecha_nacimiento", "fecha_invalida");
          const rawPronoun = get("pronombre").toLowerCase();
          const pronoun = PRONOUNS[rawPronoun];
          if (rawPronoun && !pronoun) flag("pronombre", "pronombre_invalido");
          key = code.toLowerCase();
          if (!rowIssues.length)
            payload.students.push({
              line,
              ref: code,
              first: get("nombres", 60),
              last: get("apellidos", 80),
              birth: birth || null,
              section: get("seccion", 40),
              pronoun: pronoun ?? null,
            });
          break;
        }
        case "apoderados": {
          const code = ref("codigo");
          const phone = optionalPhone("telefono");
          const email = optionalEmail("correo");
          if (!values.telefono && !values.correo) flag("telefono", "sin_contacto");
          key = code.toLowerCase();
          if (!rowIssues.length)
            payload.guardians.push({
              line,
              ref: code,
              fullName: get("nombre_completo"),
              preferredName: get("nombre_preferido", 60) || null,
              phone,
              email,
            });
          break;
        }
        case "vinculos": {
          const g = ref("codigo_apoderado");
          const s = ref("codigo_estudiante");
          const hogarRaw = get("hogar") || "1";
          const household = Number(hogarRaw);
          if (!/^[1-9]$/.test(hogarRaw)) flag("hogar", "hogar_invalido");
          const relationship = get("relacion", 40).toLowerCase();
          key = `${g.toLowerCase()}|${s.toLowerCase()}`;
          if (!rowIssues.length)
            payload.links.push({ line, guardianRef: g, studentRef: s, relationship, household });
          break;
        }
        case "asignaciones": {
          const email = optionalEmail("correo") ?? "";
          const section = get("seccion", 40);
          key = `${email}|${section.toLowerCase()}`;
          if (!rowIssues.length)
            payload.assignments.push({ line, email, section, area: get("area", 60) || null });
          break;
        }
      }
      if (key && seen.has(key)) {
        rowIssues.push({ file, line, code: "duplicado_en_archivo", level: "error" });
        // Remove the duplicate that may have been pushed.
        const list = {
          secciones: payload.sections,
          personal: payload.staff,
          estudiantes: payload.students,
          apoderados: payload.guardians,
          vinculos: payload.links,
          asignaciones: payload.assignments,
        }[file] as { line: number }[];
        const idx = list.findIndex((r) => r.line === line);
        if (idx >= 0) list.splice(idx, 1);
      }
      if (key) seen.add(key);
      issues.push(...rowIssues);
    }
  }
  return { payload, issues };
}
