import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  loadAscend,
  loadAscendCounts,
  loadTutorSections,
  tutorsStudent,
} from "@/lib/ascend/queries";
import { ascendErrorCopy, noteForMyself, recordForStudent } from "@/lib/ascend/write";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/** The Ascend reads and writes as each person, through RLS (migration 0010). */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const MATEO = SEED.students.mateo!;
const VALENTINA = SEED.students.valentina!; // Early Years
const NOW = new Date("2027-05-27T10:00:00-05:00");

describe("loadAscend", () => {
  it("the student, their guardian and their tutor read the same path", async () => {
    const mine = await loadAscend(db.actors.student("mateo"), MATEO);
    const family = await loadAscend(db.actors.guardian("rosa_torres"), MATEO);
    const tutor = await loadAscend(db.actors.staff("diego"), MATEO);
    expect(mine?.student.grade).toBe(3);
    expect(mine?.path.total).toBeGreaterThan(0);
    expect(family?.path.total).toBe(mine?.path.total);
    expect(tutor?.path.total).toBe(mine?.path.total);
  });
  it("nothing about Ascend for a child outside Global Secondary", async () => {
    expect(await loadAscend(db.actors.guardian("rosa_torres"), VALENTINA)).toBeNull();
  });
  it("another family reads nothing; staff who do not tutor the section read no records", async () => {
    expect(await loadAscend(db.actors.guardian("familia_5b_naomi"), MATEO)).toBeNull();
    for (const key of ["teresa", "rosa", "andres"]) {
      const v = await loadAscend(db.actors.staff(key), MATEO);
      expect(v?.path.total ?? 0).toBe(0);
    }
    expect(await tutorsStudent(db.actors.staff("diego"), MATEO)).toBe(true);
    expect(await tutorsStudent(db.actors.staff("lucia"), MATEO)).toBe(false);
  });
});

describe("loadTutorSections", () => {
  it("a Global Secondary tutor gets their section, students by name", async () => {
    const [s, ...rest] = await loadTutorSections(db.actors.staff("julia"));
    expect(rest).toEqual([]);
    expect(s?.name).toBe("4.º A");
    const names = s!.students.map((x) => x.student.firstName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "es")));
  });
  it("an Early Years tutor gets nothing", async () => {
    expect(await loadTutorSections(db.actors.staff("lucia"))).toEqual([]);
  });
});

describe("loadAscendCounts", () => {
  it("leadership reads whole numbers for the school; tutors read no counts", async () => {
    const c = await loadAscendCounts(db.actors.staff("teresa"));
    expect(c!.total).toBeGreaterThan(0);
    expect(c!.undecided).toBeLessThanOrEqual(c!.total);
    expect(Object.keys(c!.byStep)).toHaveLength(11);
    expect(await loadAscendCounts(db.actors.staff("diego"))).toBeNull();
  });
});

describe("writes", () => {
  it("the student notes a question; the tutor records a conversation; both appear", async () => {
    const before = (await loadAscend(db.actors.student("mateo"), MATEO))!.path.total;
    await noteForMyself(db.actors.student("mateo"), NOW, {
      step: "cv",
      kind: "pregunta",
      route: "",
      note: "¿Qué pongo en el CV si todavía no he trabajado?",
    });
    await recordForStudent(db.actors.staff("diego"), NOW, {
      studentId: MATEO,
      step: "cv",
      kind: "conversacion",
      note: "Conversamos sobre qué poner en su primer CV.",
      occurredOn: "2030-01-01", // the future becomes today
    });
    const after = (await loadAscend(db.actors.guardian("rosa_torres"), MATEO))!;
    expect(after.path.total).toBe(before + 2);
    const cv = after.path.columns.find((c) => c.step.key === "cv")!;
    expect(cv.records.map((r) => r.on)).toEqual(["2027-05-27", "2027-05-27"]);
  });
  it("refusals become words", async () => {
    const error = await recordForStudent(db.actors.staff("lucia"), NOW, {
      studentId: MATEO,
      step: "cv",
      kind: "evidencia",
      note: "x",
    }).catch((e: unknown) => e);
    expect(ascendErrorCopy(error)).toBe("No puede registrar esto para este estudiante.");
    const route = await noteForMyself(db.actors.student("mateo"), NOW, {
      step: "cv",
      kind: "decision",
      route: "tacna",
      note: "x",
    }).catch((e: unknown) => e);
    expect(ascendErrorCopy(route)).toBe("Este paso no compara rutas. Deje la ruta en blanco.");
  });
});
