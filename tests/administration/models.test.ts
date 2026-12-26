// The plain rules of the administration modules (docs/SIEWEB_REGISTER.md, batch 1): what an
// announcement accepts, whose turn a conversation is, and what a timetable says at an hour.
import { describe, expect, it } from "vitest";

import { announcementInput } from "@/lib/announcements/model";
import { byMonth, passed } from "@/lib/calendar/chronicle";
import { sameDay } from "@/lib/calendar/same-day";
import type { CalendarEvent } from "@/lib/calendar/types";
import {
  familyWaitingWords,
  noteInput,
  orderForStaff,
  waitingWords,
  type ConversationHead,
} from "@/lib/conversations/model";
import { dayLine, hoursPerCourse, hoursWords, periodAt, type Block } from "@/lib/timetable/model";

const ID = "5d0ebb5b-4864-47a8-a1f5-e1bfcb5b08e0";
const now = new Date("2027-05-27T10:00:00-05:00");

describe("announcements", () => {
  const ok = {
    kind: "comunicado",
    title: "La puerta abre a las 7:30",
    body: "Desde el lunes, la puerta principal abre a las 7:30 a. m.",
    to: "todos",
    from: "2027-05-27",
    until: "2027-06-03",
    link: "",
  };
  it("takes a whole one and refuses an end before its start", () => {
    expect(announcementInput.safeParse(ok).success).toBe(true);
    expect(announcementInput.safeParse({ ...ok, until: "2027-05-01" }).success).toBe(false);
    expect(announcementInput.safeParse({ ...ok, title: "" }).success).toBe(false);
  });
});

describe("conversations: the 24-hour promise", () => {
  const head = (over: Partial<ConversationHead>): ConversationHead => ({
    id: ID,
    studentId: ID,
    student: "Valentina Q.",
    firstName: "Valentina",
    section: "4.º B",
    guardian: "Rosa",
    topic: "aprendizaje",
    subject: "La lectura en casa",
    open: true,
    waitingOn: "colegio",
    waitingSince: new Date("2027-05-27T08:00:00-05:00"),
    lastAt: now,
    ...over,
  });
  it("says whose turn it is, and when the promise is late", () => {
    expect(waitingWords(head({}), now)).toEqual({ words: "Espera respuesta", late: false });
    const old = head({ waitingSince: new Date("2027-05-26T08:00:00-05:00") });
    expect(waitingWords(old, now)).toEqual({ words: "Pasó las 24 horas", late: true });
    expect(waitingWords(head({ waitingOn: "familia" }), now).words).toBe("Le toca a la familia");
    expect(familyWaitingWords(head({}))).toMatch(/^El colegio le responde antes del vie\s28\smay/);
  });
  it("puts a review first, then the oldest wait, then the rest, closed last", () => {
    const list = [
      { ...head({ id: "cerrada", open: false }), review: false },
      { ...head({ id: "familia", waitingOn: "familia" }), review: false },
      { ...head({ id: "nueva" }), review: false },
      {
        ...head({ id: "vieja", waitingSince: new Date("2027-05-25T08:00:00-05:00") }),
        review: false,
      },
      { ...head({ id: "revision", waitingOn: "familia" }), review: true },
    ];
    expect(orderForStaff(list).map((c) => c.id)).toEqual([
      "revision",
      "vieja",
      "nueva",
      "familia",
      "cerrada",
    ]);
  });
  it("a note names its readers explicitly; an unknown reader is refused, never widened", () => {
    const base = { id: ID, body: "Una nota.", answers: null };
    for (const to of ["equipo", `solo:${ID}`, `revision:${ID}`])
      expect(noteInput.safeParse({ ...base, to }).success).toBe(true);
    for (const to of ["", "familia", "solo:", "solo:todos", undefined])
      expect(noteInput.safeParse({ ...base, to }).success).toBe(false);
  });
});

describe("timetables", () => {
  const block = (weekday: number, position: number, title: string): Block => ({
    weekday,
    position,
    subjectId: title,
    title,
    teacherId: null,
    teacher: null,
    room: null,
  });
  const t = {
    periods: [
      { position: 1, kind: "clase" as const, label: "1.ª hora", start: "07:45", end: "08:30" },
      { position: 2, kind: "recreo" as const, label: "Recreo", start: "08:30", end: "08:50" },
      { position: 3, kind: "clase" as const, label: "2.ª hora", start: "08:50", end: "09:35" },
    ],
    blocks: [block(4, 1, "Inglés"), block(4, 3, "Matemática"), block(1, 1, "Ciencia")],
  };
  it("knows the running hour; an hour belongs to the period that starts it", () => {
    expect(periodAt(t.periods, "08:30")?.label).toBe("Recreo");
    expect(periodAt(t.periods, "09:35")).toBeNull();
  });
  it("says now and next, then how the next school day starts", () => {
    expect(dayLine(t, "2027-05-27", "08:00")).toEqual({
      when: "ahora",
      running: "Inglés",
      next: { title: "Recreo", start: "08:30" },
    });
    expect(dayLine(t, "2027-05-27", "07:00")).toMatchObject({ running: null });
    expect(dayLine(t, "2027-05-28", "18:00")).toEqual({
      when: "luego",
      day: "2027-05-31",
      first: { title: "Ciencia", start: "07:45" },
    });
  });
  it("a day without classes is not a day of breaks, and a holiday is skipped", () => {
    expect(dayLine(t, "2027-05-28", "07:00")).toMatchObject({ when: "luego", day: "2027-05-31" });
    expect(dayLine(t, "2027-05-28", "18:00", (d) => d === "2027-05-31")).toMatchObject({
      day: "2027-06-03",
    });
    expect(dayLine({ periods: t.periods, blocks: [] }, "2027-05-27", "08:00")).toBeNull();
  });
  it("counts hours against the curriculum, where it says them", () => {
    const [ing, art] = hoursPerCourse(
      [
        { id: "Inglés", name: "Inglés", hours: 2 },
        { id: "Arte", name: "Arte", hours: null },
      ],
      t.blocks,
    );
    expect(ing).toMatchObject({ placed: 1, off: true });
    expect(hoursWords(ing!)).toBe("Faltan 1 de 2 horas");
    expect(art!.off).toBe(false);
  });
});

describe("the agenda: what passed and what coincides", () => {
  const e = (id: string, date: string, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
    id,
    date,
    kind: "actividad",
    title: id,
    audience: { scope: "all" },
    source: { kind: "demo" },
    ...over,
  });
  it("a date is in «Lo que pasó» only once «Lo que viene» lets it go", () => {
    const list = [
      e("ayer", "2027-05-26"),
      e("hoy-temprano", "2027-05-27", { time: "08:00" }),
      e("hoy-tarde", "2027-05-27", { time: "16:00" }),
      e("en-curso", "2027-05-25", { end: "2027-05-28" }),
    ];
    expect(passed(list, now).map((x) => x.id)).toEqual(["ayer", "hoy-temprano"]);
  });
  it("groups by month, the newest first", () => {
    const m = byMonth([
      { id: "a", date: "2027-04-02", kind: "", title: "" },
      { id: "b", date: "2027-05-02", kind: "", title: "" },
      { id: "c", date: "2027-05-20", kind: "", title: "" },
    ]);
    expect(m.map((x) => [x.month, x.entries.map((y) => y.id)])).toEqual([
      ["2027-05", ["c", "b"]],
      ["2027-04", ["a"]],
    ]);
  });
  it("names a day only when two things meet; the weekly Momento never counts", () => {
    const days = sameDay([
      e("feria", "2027-06-07", { end: "2027-06-09" }),
      e("reunion", "2027-06-08"),
      e("momento", "2027-06-04", { kind: "momento" }),
      e("sola", "2027-06-04"),
    ]);
    expect(days.map((d) => d.date)).toEqual(["2027-06-08"]);
  });
});
