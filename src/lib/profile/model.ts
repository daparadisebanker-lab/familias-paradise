import { z } from "zod";

/**
 * The student's profile (migration 1007): what the school keeps about a child, in parts.
 * Checked here with words a person can act on, and again by the database.
 */
export const PARTS = ["identidad", "hogar", "emergencia", "pago"] as const;
export type Part = (typeof PARTS)[number];
/** The parts a family gives and corrects. Who pays is agreed with the office. */
export const FAMILY_PARTS = ["identidad", "hogar", "emergencia"] as const;
export type FamilyPart = (typeof FAMILY_PARTS)[number];
export const isFamilyPart = (v: unknown): v is FamilyPart =>
  (FAMILY_PARTS as readonly unknown[]).includes(v);

export const PART_TITLE: Record<Part, string> = {
  identidad: "Identidad",
  hogar: "Su casa",
  emergencia: "A quién llamar",
  pago: "Quién paga",
};
/** Who reads each part, said to the family beside it. */
export const PART_READERS: Record<Part, string> = {
  identidad: "Lo leen usted y la oficina.",
  hogar: "Lo leen usted y la oficina. Ningún docente ve su dirección.",
  emergencia: "Lo leen usted, la oficina, la tutoría, coordinación y dirección.",
  pago: "Lo leen solo la persona que paga y la oficina.",
};

export const DOCUMENTS = {
  dni: "DNI",
  ce: "Carné de extranjería",
  pasaporte: "Pasaporte",
} as const;
export type DocumentKind = keyof typeof DOCUMENTS;

const trimmed = z.string().trim();
const optional = (max: number, min: number, message: string) =>
  trimmed
    .max(max, `Hasta ${max} letras.`)
    .refine((v) => v === "" || v.length >= min, message)
    .transform((v) => v || null)
    .nullish()
    .transform((v) => v ?? null);

/** «952 000 111» or «+51 952 000 111» → «+51952000111». A Peruvian number needs no prefix. */
export function toE164(raw: string): string | null {
  const v = raw.replace(/[\s().-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(v)) return v;
  if (/^9\d{8}$/.test(v)) return `+51${v}`;
  // A landline in Tacna: 052 and six digits.
  if (/^0\d{8}$/.test(v)) return `+51${v.slice(1)}`;
  return null;
}
/** «+51952000111» → «952 000 111». */
export function phoneWords(e164: string): string {
  const pe = /^\+51(9\d{2})(\d{3})(\d{3})$/.exec(e164);
  return pe ? `${pe[1]} ${pe[2]} ${pe[3]}` : e164;
}
const PHONE_HELP = "Escriba un celular de nueve cifras, o el número con su prefijo.";
const phone = trimmed.transform((v, ctx) => {
  const e = toE164(v);
  if (!e) {
    ctx.addIssue({ code: "custom", message: PHONE_HELP });
    return z.NEVER;
  }
  return e;
});

export const identidadInput = z
  .object({
    documentKind: z.enum(["dni", "ce", "pasaporte"], "Elija el documento."),
    documentNumber: trimmed.transform((v) => v.replace(/[\s.-]/g, "").toUpperCase()),
    birthPlace: optional(80, 2, "Escriba el lugar completo."),
  })
  .superRefine((d, ctx) => {
    const ok = {
      dni: /^\d{8}$/,
      ce: /^[A-Z0-9]{8,12}$/,
      pasaporte: /^[A-Z0-9]{6,12}$/,
    }[d.documentKind].test(d.documentNumber);
    if (!ok)
      ctx.addIssue({
        code: "custom",
        path: ["documentNumber"],
        message:
          d.documentKind === "dni"
            ? "El DNI tiene ocho cifras."
            : "Revise el número del documento.",
      });
  });
export const hogarInput = z.object({
  address: trimmed.min(5, "Escriba la dirección completa.").max(160, "Hasta 160 letras."),
  reference: optional(160, 3, "Escriba una referencia más clara."),
  phone: trimmed
    .nullish()
    .transform((v) => v || null)
    .pipe(z.union([z.null(), phone])),
});
export const personInput = z.object({
  name: trimmed.min(3, "Escriba el nombre de la persona.").max(80, "El nombre: hasta 80 letras."),
  relationship: trimmed.min(2, "Diga quién es para su hijo.").max(40, "Hasta 40 letras."),
  phone,
});
export const MAX_PEOPLE = 4;
export const emergenciaInput = z.object({
  people: z
    .array(personInput)
    .min(1, "Hace falta al menos una persona a quien llamar.")
    .max(MAX_PEOPLE, "Hasta cuatro personas."),
});
export const pagoInput = z.object({ guardianId: z.uuid("Elija a la persona.") });

export const PART_INPUT = {
  identidad: identidadInput,
  hogar: hogarInput,
  emergencia: emergenciaInput,
  pago: pagoInput,
};
export type PartData = {
  identidad: z.infer<typeof identidadInput>;
  hogar: z.infer<typeof hogarInput>;
  emergencia: z.infer<typeof emergenciaInput>;
  pago: z.infer<typeof pagoInput>;
};

export type Source = "admision" | "familia" | "oficina";
export interface ProfileRecord<P extends Part = Part> {
  id: string;
  studentId: string;
  part: P;
  household: number;
  data: PartData[P];
  status: "propuesto" | "vigente" | "reemplazado" | "devuelto" | "retirado";
  source: Source;
  givenByGuardian: string | null;
  /** The name, for whoever may read it (the office). */
  givenBy: string | null;
  givenAt: Date;
  note: string | null;
  batch: string;
  /** «Sigue igual» this school year. */
  confirmedAt: Date | null;
}

/** The parts of a form, read into the shape its part expects. Empty people are left out. */
export function readPart(part: Part, form: FormData): Record<string, unknown> {
  const text = (k: string) => String(form.get(k) ?? "");
  if (part === "identidad")
    return {
      documentKind: text("documentKind"),
      documentNumber: text("documentNumber"),
      birthPlace: text("birthPlace"),
    };
  if (part === "hogar")
    return { address: text("address"), reference: text("reference"), phone: text("phone") };
  if (part === "pago") return { guardianId: text("guardianId") };
  const people = Array.from({ length: MAX_PEOPLE }, (_, i) => ({
    name: text(`name-${i}`),
    relationship: text(`relationship-${i}`),
    phone: text(`phone-${i}`),
  })).filter((p) => p.name.trim() || p.relationship.trim() || p.phone.trim());
  return { people };
}

export type PartState = "falta" | "por_aceptar" | "devuelto" | "por_confirmar" | "al_dia";
/**
 * Where a part stands this school year. A value given or accepted this year needs no
 * «Sigue igual». Lists come newest first.
 */
export function partState(records: readonly ProfileRecord[], schoolYear: number): PartState {
  if (records.some((r) => r.status === "propuesto")) return "por_aceptar";
  const last = records[0];
  const now = records.find((r) => r.status === "vigente");
  // Returned, until the family corrects it or says that the value before it still holds.
  if (last?.status === "devuelto" && !(now?.confirmedAt && now.confirmedAt > last.givenAt))
    return "devuelto";
  if (!now) return "falta";
  const givenThisYear = now.givenAt.getUTCFullYear() >= schoolYear;
  return now.confirmedAt || givenThisYear ? "al_dia" : "por_confirmar";
}
export const PART_STATE_WORDS: Record<PartState, string> = {
  falta: "Falta",
  por_aceptar: "La oficina lo está revisando",
  devuelto: "La oficina lo devolvió",
  por_confirmar: "Por confirmar este año",
  al_dia: "Al día",
};

export const SOURCE_WORDS: Record<Source, string> = {
  admision: "De la admisión",
  familia: "Lo dio la familia",
  oficina: "Lo registró la oficina",
};

/** A part's value as plain lines, for «Descargar mis datos». */
export function partLines(part: Part, data: ProfileRecord["data"]): string[] {
  if (part === "identidad") {
    const d = data as PartData["identidad"];
    return [
      `${DOCUMENTS[d.documentKind]}: ${d.documentNumber}`,
      ...(d.birthPlace ? [`Nació en ${d.birthPlace}`] : []),
    ];
  }
  if (part === "hogar") {
    const d = data as PartData["hogar"];
    return [d.address, d.reference, d.phone ? phoneWords(d.phone) : null].filter((x): x is string =>
      Boolean(x),
    );
  }
  if (part === "emergencia")
    return (data as PartData["emergencia"]).people.map(
      (p) => `${p.name} (${p.relationship}): ${phoneWords(p.phone)}`,
    );
  return ["Usted es la persona responsable del pago."];
}
