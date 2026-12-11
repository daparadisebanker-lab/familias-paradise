import type { Stage } from "@/lib/domain/enums";

/**
 * The calendar's event model (owner's brief §4). Every date a family reads comes with where
 * it comes from: a page of a school document, the app itself (the weekly Momento, or a date
 * the school registered), a legal norm (national holidays), or a demo fixture that says so.
 * Pure types: safe in client components.
 */

/** What kind of date this is. The order is the order of the legend and of a day's marks. */
export const EVENT_KINDS = [
  "momento",
  "revision_bimestre",
  "informe",
  "conferencia",
  "evaluacion",
  "feriado",
  "actividad",
  "aviso",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** Spanish names of the kinds, as the legend and the accessible names say them. */
export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  momento: "Momento de la semana",
  revision_bimestre: "Revisión de bimestre",
  informe: "Informe",
  conferencia: "Conferencia dirigida por estudiantes",
  evaluacion: "Evaluación",
  feriado: "Feriado",
  actividad: "Actividad del colegio",
  aviso: "Aviso",
};

/** One word for a kind, where a day has no room for more (the wide month grid). */
export const EVENT_KIND_SHORT: Record<EventKind, string> = {
  momento: "Momento",
  revision_bimestre: "Revisión",
  informe: "Informe",
  conferencia: "Conferencia",
  evaluacion: "Evaluación",
  feriado: "Feriado",
  actividad: "Actividad",
  aviso: "Aviso",
};

/** Who the date is for. Grades are numbers within a stage (Global Primary 4 = «4.º»; Early Years 4 = «4 años»). */
export type Audience =
  | { scope: "all" }
  | { scope: "stage"; stages: Stage[] }
  | { scope: "grade"; stage: Stage; grades: number[] }
  /** Sections by id or by name as families read it («4.º B»). */
  | { scope: "section"; sections: string[] };

/** The school documents the brief names as the only source of school dates. */
export const SOURCE_DOCUMENTS = {
  "plan-anual-2026": {
    title: "Plan Anual de Trabajo 2026",
    file: "Paradise/PLAN_ANUAL_DE_TRABAJO_2026.pdf",
  },
  "pei-2026": {
    title: "Proyecto Educativo Institucional 2026",
    file: "Paradise/PEI_2026.pdf",
  },
  "reglamento-interno": {
    title: "Reglamento Interno",
    file: "Paradise/REGLAMENTO_INTERNO_PARADISE.pdf",
  },
} as const;
export type SourceDocumentId = keyof typeof SOURCE_DOCUMENTS;
export const SOURCE_DOCUMENT_IDS = Object.keys(SOURCE_DOCUMENTS) as SourceDocumentId[];

/**
 * Who reads a source line (owner's decision 2, 11 Dec 2026). `familia`: a generic line, never
 * the name of an internal document («Fuente: calendario del colegio 2026»). `personal`: staff,
 * who may see the document and its page. The document and page stay in the data either way.
 */
export type SourceAudience = "familia" | "personal";

/** What a family reads under a date taken from a school document. */
export const FAMILY_DOCUMENT_SOURCE = "Fuente: calendario del colegio 2026";

/** What a family reads under a date from a school document the app knows only by name. */
export const FAMILY_SCHOOL_SOURCE = "Fuente: calendario del colegio";

/** Where a date comes from. Rendered under every date by `sourceLine`. */
export type EventSource =
  /** A page of a school document: «Fuente: Plan Anual de Trabajo 2026, p. 12». */
  | { kind: "document"; document: SourceDocumentId; page: number; quote?: string }
  /** A legal norm (national holidays): «Fuente: Decreto Legislativo N.° 713, art. 6». */
  | { kind: "norma"; norm: string; article?: string }
  /**
   * The app itself. `semanas`: the weekly calendar (a Momento every Friday, 4:00 p. m.).
   * `registro`: a date someone at school entered («Registrado por la tutoría el vie 21 may»).
   */
  | { kind: "app"; origin?: "semanas" | "registro"; recordedBy?: string; recordedAt?: string }
  /**
   * A date or notice someone at school entered in the app (public.school_events): the line
   * stored with it, written when it was registered («Registrado por Prof. Lucía M. · Jue 27
   * may»). The same for families and staff.
   */
  | { kind: "registro"; line: string }
  /**
   * A school document the app knows only by name (a school_events row loaded from a
   * document that is not one of SOURCE_DOCUMENTS). Families read the generic line; staff the
   * document and its page.
   */
  | { kind: "colegio"; document: string; page?: string }
  /** A gallery or demo fixture. Always shown as «Fecha de ejemplo». */
  | { kind: "demo" };

/** One date on the calendar. */
export interface CalendarEvent {
  /** Stable id, unique across sources ("plan-anual-2026:bim1-revision", "momento:2027-05-28"). */
  id: string;
  /** Lima calendar day, "YYYY-MM-DD"; the first day of a range. */
  date: string;
  /** Last day of a range, inclusive ("YYYY-MM-DD"). Omit for a single day. */
  end?: string;
  /** Lima wall-clock time, "HH:MM", when the date has one (a Momento: "16:00"). */
  time?: string;
  kind: EventKind;
  /** What the family reads, in Spanish ("Entrega del informe del primer bimestre"). */
  title: string;
  /** A notice's text, when it has one (what a teacher wrote under the title). */
  body?: string;
  audience: Audience;
  source: EventSource;
  /**
   * A demo entry from a real source (a seeded notice «registered» by a fictional tutor): the
   * source line adds «Fecha de ejemplo». A `demo` source says it on its own.
   */
  example?: boolean;
}

/** The child (or section) a family calendar is filtered for. */
export interface CalendarViewer {
  stage: Stage;
  /** Grade within the stage; see `gradeOfSection`. */
  grade?: number | null;
  sectionId?: string | null;
  sectionName?: string | null;
}
