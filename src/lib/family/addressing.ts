/**
 * How family-facing copy refers to the child and to the tutor. Every gendered word comes
 * from data (students.family_pronoun, sections.tutor_title, migration 0600); with no data
 * the copy is neutral. Nothing here guesses from a name.
 */
export type Pronoun = "el" | "ella" | null;
export type TutorTitle = "tutora" | "tutor" | "maestra" | "maestro" | null;

export interface Addressing {
  firstName: string;
  pronoun: Pronoun;
  tutorTitle: TutorTitle;
}

const isFeminine = (t: TutorTitle) => t === "tutora" || t === "maestra";

/** "él" / "ella"; null when unknown (callers rephrase around the name). */
export function pronounWord(p: Pronoun): string | null {
  return p === "el" ? "él" : p === "ella" ? "ella" : null;
}

/** "su tutora", "su maestra"; neutral "su tutoría" when the title is unknown. */
export function tutorRoleLine(t: TutorTitle): string {
  return t ? `su ${t}` : "su tutoría";
}

/** "la tutora", "el maestro"; neutral "la tutoría". */
export function tutorWithArticle(t: TutorTitle): string {
  if (!t) return "la tutoría";
  return `${isFeminine(t) ? "la" : "el"} ${t}`;
}

/** "a su tutora" / "a su maestro" / neutral "a la tutoría" (after verbs like contarle). */
export function toTutor(t: TutorTitle): string {
  return t ? `a su ${t}` : "a la tutoría";
}

/** Signature under a moment: "Prof. Lucía M., su tutora". Without a title, the name alone. */
export function signature(displayName: string, t: TutorTitle, isSectionTutor: boolean): string {
  return isSectionTutor && t ? `${displayName}, su ${t}` : displayName;
}

/** V05 eyebrow: "Esta semana lo escribe él" / "… ella" / "… Mateo". */
export function writesThisWeek(a: Addressing): string {
  return `Esta semana lo escribe ${pronounWord(a.pronoun) ?? a.firstName}`;
}

/** V01 caption: "Valentina, 9 años · ella eligió compartirlo". */
export function choseToShare(a: Addressing, age: number | null): string {
  const who = age === null ? a.firstName : `${a.firstName}, ${age === 1 ? "1 año" : `${age} años`}`;
  const subject = pronounWord(a.pronoun);
  return `${who} · ${subject ? `${subject} eligió compartirlo` : "eligió compartirlo"}`;
}

/** Footer note (spec §8): who can see the page. Truthful per stage and variant. */
export function whoCanSee(
  a: Addressing,
  options: { studentSeesIt: boolean; hardWeek: boolean },
): string {
  const tutor = tutorRoleLine(a.tutorTitle);
  if (options.hardWeek) {
    return `Solo ustedes, ${tutor} y, si hace falta, Psicología del colegio ven esta página.`;
  }
  if (options.studentSeesIt) return `Solo ustedes, ${a.firstName} y ${tutor} ven esta página.`;
  return `Solo ustedes y ${tutor} ven esta página.`;
}

/** Hard-week primary action (V06): "Hablar con su tutora esta semana". */
export function talkToTutor(t: TutorTitle): string {
  return t ? `Hablar con su ${t} esta semana` : "Pedir una conversación esta semana";
}

/** V06 subtitle: "Este lo escribió su tutora, palabra por palabra." */
export function writtenByTutor(t: TutorTitle): string {
  return `No todo Momento es una celebración. Este lo escribió ${tutorRoleLine(t)}, palabra por palabra.`;
}

/** V04 note: who assembles an Early Years window. */
export function earlyYearsNote(a: Addressing): string {
  const child = a.pronoun === "el" ? "del niño" : a.pronoun === "ella" ? "de la niña" : null;
  const voice = child ? `la voz ${child}` : `la voz de ${a.firstName}`;
  return `En Early Years el Momento lo arma ${tutorRoleLine(a.tutorTitle)} con la foto, el dibujo y ${voice}.`;
}

/** V05 note: what stays between the student and the tutor. */
export function secondaryNote(a: Addressing, age: number | null): string {
  const between = pronounWord(a.pronoun) ?? a.firstName;
  const first = `Lo que ${a.firstName} no comparte queda entre ${between} y ${tutorRoleLine(a.tutorTitle)}.`;
  if (age === null) return first;
  const opens = pronounWord(a.pronoun) ?? a.firstName;
  return `${first} A los ${age}, el Momento lo escribe ${opens}.`;
}

/** Reply confirmation subject: "La Prof. Lucía M." (title before a name takes the article). */
export function tutorByName(displayName: string | null, t: TutorTitle): string {
  if (!displayName) return capitalise(tutorRoleLine(t));
  const article = /^(Prof\.|Ps\.)/.test(displayName)
    ? isFeminine(t)
      ? "La "
      : t
        ? "El "
        : ""
    : "";
  return `${article}${displayName}`;
}

export function capitalise(s: string): string {
  return s.charAt(0).toLocaleUpperCase("es-PE") + s.slice(1);
}
