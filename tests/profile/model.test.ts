import { describe, expect, it } from "vitest";

import {
  emergenciaInput,
  hogarInput,
  identidadInput,
  partLines,
  partState,
  phoneWords,
  readPart,
  toE164,
  type ProfileRecord,
} from "@/lib/profile/model";

const rec = (r: Partial<ProfileRecord>): ProfileRecord => ({
  id: "r",
  studentId: "s",
  part: "hogar",
  household: 1,
  data: { address: "Calle de Prueba 1", reference: null, phone: null },
  status: "vigente",
  source: "admision",
  givenByGuardian: null,
  givenBy: null,
  givenAt: new Date("2026-12-14T16:00:00Z"),
  note: null,
  batch: "b",
  confirmedAt: null,
  ...r,
});

describe("phones", () => {
  it("reads a number as people write it", () => {
    expect(toE164("900 000 101")).toBe("+51900000101");
    expect(toE164("+51 900-000-101")).toBe("+51900000101");
    expect(toE164("052 000000")).toBe("+5152000000");
    expect(toE164("+56 9 0000 0000")).toBe("+56900000000");
    for (const bad of ["", "12345", "nueve", "800000101"]) expect(toE164(bad), bad).toBeNull();
    expect(phoneWords("+51900000101")).toBe("900 000 101");
    expect(phoneWords("+56900000000")).toBe("+56900000000");
  });
});

describe("what a form may say", () => {
  it("checks each document by its own rule", () => {
    const doc = (documentKind: string, documentNumber: string) =>
      identidadInput.safeParse({ documentKind, documentNumber, birthPlace: "" });
    expect(doc("dni", "0000 0101").data).toEqual({
      documentKind: "dni",
      documentNumber: "00000101",
      birthPlace: null,
    });
    expect(doc("dni", "101").error?.issues[0]?.message).toBe("El DNI tiene ocho cifras.");
    expect(doc("ce", "000000101").success).toBe(true);
    expect(doc("otro", "00000101").success).toBe(false);
  });
  it("a home needs an address; the rest is optional", () => {
    expect(
      hogarInput.safeParse({ address: "Calle de Prueba 1", reference: "", phone: "" }).data,
    ).toEqual({ address: "Calle de Prueba 1", reference: null, phone: null });
    expect(hogarInput.safeParse({ address: " ", reference: "", phone: "" }).success).toBe(false);
    expect(
      hogarInput.safeParse({ address: "Calle de Prueba 1", reference: "", phone: "12" }).success,
    ).toBe(false);
  });
  it("leaves out the empty people and refuses a person without a phone", () => {
    const form = new FormData();
    form.set("name-1", "Ana Prueba");
    form.set("relationship-1", "tía");
    form.set("phone-1", "900000999");
    expect(emergenciaInput.parse(readPart("emergencia", form)).people).toEqual([
      { name: "Ana Prueba", relationship: "tía", phone: "+51900000999" },
    ]);
    form.set("name-2", "Eva Prueba");
    expect(emergenciaInput.safeParse(readPart("emergencia", form)).success).toBe(false);
    expect(emergenciaInput.safeParse({ people: [] }).success).toBe(false);
  });
});

describe("where a part stands", () => {
  const late = new Date("2027-05-26T16:00:00Z");
  it("asks again each school year, unless it was given or confirmed this year", () => {
    expect(partState([], 2027)).toBe("falta");
    expect(partState([rec({})], 2027)).toBe("por_confirmar");
    expect(partState([rec({ confirmedAt: late })], 2027)).toBe("al_dia");
    expect(partState([rec({ givenAt: late })], 2027)).toBe("al_dia");
    expect(partState([rec({ status: "propuesto", givenAt: late }), rec({})], 2027)).toBe(
      "por_aceptar",
    );
  });
  it("a returned change asks until it is corrected or the old value is confirmed", () => {
    const back = rec({ status: "devuelto", givenAt: late, note: "Falta el número" });
    expect(partState([back, rec({})], 2027)).toBe("devuelto");
    const after = new Date("2027-05-27T16:00:00Z");
    expect(partState([back, rec({ confirmedAt: after })], 2027)).toBe("al_dia");
  });
});

it("never writes who pays by id in the family's download", () => {
  expect(partLines("pago", { guardianId: "00000000-0000-0000-0000-000000000000" })).toEqual([
    "Usted es la persona responsable del pago.",
  ]);
});
