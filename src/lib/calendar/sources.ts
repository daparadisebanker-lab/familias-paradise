import { z } from "zod";

import feriados from "../../../content/calendar/feriados-peru-2027.json";
import pei from "../../../content/calendar/pei-2026.json";
import planAnual from "../../../content/calendar/plan-anual-2026.json";
import reglamento from "../../../content/calendar/reglamento-interno.json";
import { STAGES } from "@/lib/domain/enums";

import { mergeSources } from "./events";
import {
  EVENT_KINDS,
  SOURCE_DOCUMENT_IDS,
  type CalendarEvent,
  type SourceDocumentId,
} from "./types";

/**
 * The school's dates as data: one file per source document in content/calendar/. A file is
 * `pendiente` until its document has been read, and then it may hold no entries (the schema
 * refuses any): nothing is invented while a source is missing. A `confirmado` file holds
 * entries, each with the page it was read on. National holidays cite their legal norm.
 */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM");
const stage = z.enum(STAGES);

export const audienceSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("all") }),
  z.object({ scope: z.literal("stage"), stages: z.array(stage).min(1) }),
  z.object({
    scope: z.literal("grade"),
    stage,
    grades: z.array(z.number().int().min(1).max(6)).min(1),
  }),
  z.object({ scope: z.literal("section"), sections: z.array(z.string().min(1)).min(1) }),
]);

const base = {
  id: z.string().regex(/^[a-z0-9-]+$/, "lowercase id"),
  date: day,
  end: day.optional(),
  time: clock.optional(),
  title: z.string().trim().min(3).max(120),
};

const documentEntry = z
  .object({
    ...base,
    kind: z.enum(EVENT_KINDS),
    audience: audienceSchema,
    page: z.number().int().min(1),
    quote: z.string().trim().min(3).max(300).optional(),
  })
  .refine((e) => !e.end || e.end > e.date, { message: "end must be after date", path: ["end"] });

const holidayEntry = z.object({
  ...base,
  norm: z.string().trim().min(3).max(120),
  article: z.string().trim().min(3).max(40).optional(),
});

const pendingNote = z.string().trim().min(20);

export const documentFileSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("pendiente"),
    header: z.object({
      document: z.enum(SOURCE_DOCUMENT_IDS as [string, ...string[]]),
      title: z.string(),
      file: z.string(),
      status: z.literal("pendiente"),
      note: pendingNote,
    }),
    events: z.array(documentEntry).max(0, "A pending source holds no dates."),
  }),
  z.object({
    status: z.literal("confirmado"),
    header: z.object({
      document: z.enum(SOURCE_DOCUMENT_IDS as [string, ...string[]]),
      title: z.string(),
      file: z.string(),
      status: z.literal("confirmado"),
      /** The day the document was read, "YYYY-MM-DD". */
      readOn: day,
      note: z.string().optional(),
    }),
    events: z.array(documentEntry).min(1),
  }),
]);

export const holidayFileSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("pendiente"),
    header: z.object({ title: z.string(), status: z.literal("pendiente"), note: pendingNote }),
    events: z.array(holidayEntry).max(0, "A pending source holds no dates."),
  }),
  z.object({
    status: z.literal("confirmado"),
    header: z.object({
      title: z.string(),
      status: z.literal("confirmado"),
      /** Where the list was checked (an official Peruvian source) and when. */
      verifiedAgainst: z.string().min(3),
      readOn: day,
      note: z.string().optional(),
    }),
    events: z.array(holidayEntry).min(1),
  }),
]);

/** The files lift `status` from the header so the schema can switch on it. */
const lift = (file: { header: { status: string } }) => ({ ...file, status: file.header.status });

/** Parse one document file into calendar events (throws on a malformed or invented file). */
export function documentEvents(raw: unknown): CalendarEvent[] {
  const file = documentFileSchema.parse(lift(raw as { header: { status: string } }));
  const document = file.header.document as SourceDocumentId;
  return file.events.map((e) => ({
    id: `${document}:${e.id}`,
    date: e.date,
    ...(e.end ? { end: e.end } : {}),
    ...(e.time ? { time: e.time } : {}),
    kind: e.kind,
    title: e.title,
    audience: e.audience,
    source: { kind: "document", document, page: e.page, ...(e.quote ? { quote: e.quote } : {}) },
  }));
}

/** Parse the national holidays file: every entry a «feriado» for everyone, citing its norm. */
export function holidayEvents(raw: unknown): CalendarEvent[] {
  const file = holidayFileSchema.parse(lift(raw as { header: { status: string } }));
  return file.events.map((e) => ({
    id: `feriado:${e.id}`,
    date: e.date,
    ...(e.end ? { end: e.end } : {}),
    kind: "feriado",
    title: e.title,
    audience: { scope: "all" },
    source: { kind: "norma", norm: e.norm, ...(e.article ? { article: e.article } : {}) },
  }));
}

/** The source files as they stand, for the pending notes a screen may show. */
export const CALENDAR_SOURCE_FILES = [
  { id: "plan-anual-2026", raw: planAnual, kind: "document" },
  { id: "pei-2026", raw: pei, kind: "document" },
  { id: "reglamento-interno", raw: reglamento, kind: "document" },
  { id: "feriados-peru-2027", raw: feriados, kind: "feriados" },
] as const;

/** Titles of the sources still pending («Plan Anual de Trabajo 2026», …). */
export function pendingSources(): string[] {
  return CALENDAR_SOURCE_FILES.filter((f) => f.raw.header.status === "pendiente").map(
    (f) => f.raw.header.title,
  );
}

/**
 * Every school date the documents and the legal holidays hold, validated and merged, in
 * reading order. Documents first (they are the authority), then holidays. Empty today: every
 * source is pending (docs/PENDING_SOURCES.md).
 */
export function schoolCalendar(): CalendarEvent[] {
  return mergeSources(
    ...CALENDAR_SOURCE_FILES.map((f) =>
      f.kind === "document" ? documentEvents(f.raw) : holidayEvents(f.raw),
    ),
  );
}
