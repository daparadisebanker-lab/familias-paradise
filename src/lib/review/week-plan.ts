import type { StageIconName } from "@/components/stage/icons/StageIcon";
import { bimesterName } from "@/lib/academics/bimesters";
import {
  formatLongDate,
  formatSection,
  formatTime,
  limaDateKey,
  limaParts,
  numberWord,
} from "@/lib/format";

import type { WeekHomeData } from "./week-home";

/**
 * The teacher's week as work (DESIGN_GUIDE «Portal docente», «La semana»): one item per job,
 * in the order the week happens, then sorted by what is most urgent at this day and hour
 * (the demo clock moves it). Pure: plain data in, plain data out; every number is a count
 * of rows the teacher may read, said as words where it is small. No scores, no ranks.
 *
 * Each item says where the family meets it (`meet`): the family space where the result of
 * this job appears, with that space's own icon.
 */

/** The same state vocabulary as the family's panels (shape + words, never colour). */
export type WorkStateKind = "pendiente" | "en_curso" | "al_dia" | "sin_registros" | "por_venir";

export type WorkKey =
  | "asistencia"
  | "captura"
  | "controles"
  | "revision"
  | "mensajes"
  | "respuestas"
  | "aprendizajes"
  | "avisos"
  | "telar"
  | "ascend"
  | "estudiantes";

export interface WorkItem {
  key: WorkKey;
  icon: StageIconName;
  title: string;
  /** One live line, from rows («Faltan 3 de 18 por aprobar»). */
  line: string;
  state: { kind: WorkStateKind; words: string };
  href: string;
  /** Where the family meets this job, with the icon the family sees for that space. */
  meet: { icon: StageIconName; words: string };
  /** Lower is more urgent. */
  priority: number;
  /** The week's whole count for this job, drawn as a meter («15 de 18 con momento»). */
  progress?: { done: number; of: number; label: string };
  /** The words of the button that does it, when it is the first job. */
  action: string;
  /** Short names the line speaks of (who is still missing), drawn as initials. */
  people?: string[];
}

/** The order the week happens: ties in urgency keep it. */
const WEEK_ORDER: WorkKey[] = [
  "asistencia",
  "captura",
  "controles",
  "revision",
  "mensajes",
  "respuestas",
  "aprendizajes",
  "avisos",
  "telar",
  "ascend",
  "estudiantes",
];

export function planWeek(d: WeekHomeData): WorkItem[] {
  const now = new Date(d.now);
  const items: Omit<WorkItem, "action">[] = [];
  const section = d.section;
  const q = section ? `?seccion=${section.id}` : "";
  const tutor = section?.role === "tutor" || section?.role === "delegate";
  const p = limaParts(now);
  const friday = p.weekday === 5;
  const weekend = p.weekday === 0 || p.weekday === 6;
  const week = d.week;
  const closes = week ? new Date(week.captureClosesAt) : null;
  const sendAt = week ? new Date(week.sendAt) : null;
  const hoursToClose = closes ? (closes.getTime() - now.getTime()) / 3_600_000 : Infinity;
  const sendWords = sendAt
    ? `${limaDateKey(sendAt) === d.today ? "hoy" : `el ${formatLongDate(sendAt).split(" ")[0]}`} a las ${formatTime(sendAt)}`
    : "el viernes a las 4:00 p. m.";

  // ── Attendance: the first job of a school day ──────────────────────────────────────
  if (section) {
    const a = d.attendance;
    const meet = { icon: "bienestar" as const, words: "La familia lo ve en Bienestar" };
    if (!a || a.kind !== "clase") {
      items.push({
        key: "asistencia",
        icon: "asistencia",
        title: "Asistencia de hoy",
        line: a?.kind === "feriado" ? "Hoy es feriado: no se registra." : "Hoy no hay clases.",
        state: { kind: "sin_registros", words: "Sin clases hoy" },
        href: `/docente/asistencia${q}`,
        meet,
        priority: 96,
      });
    } else if (a.recorded === 0) {
      items.push({
        key: "asistencia",
        icon: "asistencia",
        title: "Asistencia de hoy",
        line: `Sin registrar todavía. ${a.total === 1 ? "Su estudiante empieza" : `Los ${numberWord(a.total)} empiezan`} como presentes.`,
        state: { kind: "pendiente", words: "Sin registrar" },
        href: `/docente/asistencia${q}`,
        meet,
        priority: p.hour < 12 ? 3 : 22,
        progress: { done: 0, of: a.total, label: "registrados" },
      });
    } else {
      const notes = [
        a.absent ? `${a.absent === 1 ? "una falta" : `${numberWord(a.absent)} faltas`}` : null,
        a.late ? `${a.late === 1 ? "una tardanza" : `${numberWord(a.late)} tardanzas`}` : null,
      ].filter(Boolean);
      items.push({
        key: "asistencia",
        icon: "asistencia",
        title: "Asistencia de hoy",
        line: `Registrada${a.lastAt ? ` a las ${formatTime(a.lastAt)}` : ""}: ${notes.length ? notes.join(" y ") : "todos presentes"}.`,
        state: { kind: "al_dia", words: "Registrada" },
        href: `/docente/asistencia${q}`,
        meet,
        priority: 80,
        progress: { done: Math.min(a.recorded, a.total), of: a.total, label: "registrados" },
      });
    }
  }

  // ── Capture: a moment for each student before the close ────────────────────────────
  if (section && week && d.states) {
    const meet = {
      icon: "momento" as const,
      words: "Se vuelve el Momento del viernes, solo con su aprobación",
    };
    const missing = d.missing.length;
    const off = week.isHoliday || d.sectionOff;
    if (off) {
      items.push({
        key: "captura",
        icon: "captura",
        title: "Capturar un momento",
        line: week.isHoliday
          ? "Esta semana no hay Momentos."
          : "Esta semana la sección no tiene clases.",
        state: { kind: "sin_registros", words: "Sin captura esta semana" },
        href: `/docente/captura${q}`,
        meet,
        priority: 94,
      });
    } else if (!week.captureOpen) {
      items.push({
        key: "captura",
        icon: "captura",
        title: "Capturar un momento",
        line: `La captura cerró${closes ? ` el ${formatLongDate(closes)}, ${formatTime(closes)}` : "."} La próxima abre el lunes.`,
        state: { kind: "por_venir", words: "Abre el lunes" },
        href: `/docente/captura${q}`,
        meet,
        priority: 90,
      });
    } else if (missing > 0) {
      const names = d.missing
        .slice(0, 3)
        .map((s) => s.name)
        .join(", ");
      items.push({
        key: "captura",
        icon: "captura",
        title: "Capturar un momento",
        line: `${missing === 1 ? "Falta el momento de" : `Faltan ${numberWord(missing)}:`} ${names}${missing > 3 ? " y más" : ""}${names.endsWith(".") && missing <= 3 ? "" : "."} La captura cierra el ${closes ? `${formatLongDate(closes)}, ${formatTime(closes)}` : "viernes"}`,
        state: {
          kind: "pendiente",
          words: missing === 1 ? "Falta uno" : `Faltan ${numberWord(missing)}`,
        },
        href: `/docente/captura${q}`,
        meet,
        priority: hoursToClose <= 30 ? 14 : 40,
        progress: {
          done: Math.max(d.enrolled - d.absent - missing, 0),
          of: Math.max(d.enrolled - d.absent, 0),
          label: "con momento",
        },
        people: d.missing.map((s) => s.name),
      });
    } else {
      items.push({
        key: "captura",
        icon: "captura",
        title: "Capturar un momento",
        line: `${d.enrolled - d.absent === 1 ? "Su estudiante tiene" : `Los ${d.enrolled - d.absent} estudiantes presentes tienen`} un momento esta semana.`,
        state: { kind: "al_dia", words: "Todos con momento" },
        href: `/docente/captura${q}`,
        meet,
        priority: 82,
        progress: {
          done: Math.max(d.enrolled - d.absent, 0),
          of: Math.max(d.enrolled - d.absent, 0),
          label: "con momento",
        },
      });
    }
  }

  // ── Drafts and the three checks (tutor) ─────────────────────────────────────────────
  if (section && tutor && week && d.states && !week.isHoliday && !d.sectionOff) {
    const s = d.states;
    const drafts = s.borrador + s.por_revisar;
    const meet = {
      icon: "momento" as const,
      words: "La familia no ve nada hasta que usted aprueba",
    };
    items.push({
      key: "controles",
      icon: "controles",
      title: "Borradores y los tres controles",
      line:
        drafts === 0 && s.capturado === 0
          ? "Todavía no hay borradores esta semana."
          : s.por_revisar > 0
            ? `${s.por_revisar === 1 ? "Un borrador tiene" : `${numberWord(s.por_revisar, true)} borradores tienen`} una observación de los controles. ${s.borrador === 1 ? "Uno pasa" : `${numberWord(s.borrador, true)} pasan`}.`
            : `${drafts === 1 ? "Un borrador pasa" : `${numberWord(drafts, true)} borradores pasan`} los tres controles${s.capturado ? `; ${s.capturado === 1 ? "uno se prepara" : `${numberWord(s.capturado)} se preparan`}` : ""}.`,
      state:
        s.por_revisar > 0
          ? {
              kind: "pendiente",
              words:
                s.por_revisar === 1
                  ? "Uno por revisar"
                  : `${numberWord(s.por_revisar, true)} por revisar`,
            }
          : drafts > 0
            ? { kind: "en_curso", words: "Pasan los controles" }
            : { kind: "sin_registros", words: "Sin borradores" },
      href: `/docente/revision${q}`,
      meet,
      priority: s.por_revisar > 0 ? (friday ? 12 : 36) : 62,
    });
  }

  // ── Friday's review and approval (tutor) ────────────────────────────────────────────
  if (section && tutor && week && d.states && !week.isHoliday && !d.sectionOff) {
    const s = d.states;
    const withMoment = d.enrolled - s.sin_momento;
    const toApprove = withMoment - s.aprobado;
    const meet = {
      icon: "momento" as const,
      words: `La familia recibe el Momento el viernes a las ${sendAt ? formatTime(sendAt) : "4:00 p. m."}`,
    };
    const base = {
      key: "revision" as const,
      icon: "revision" as const,
      title: "Revisión del viernes",
      href: `/docente/revision${q}`,
      meet,
    };
    if (withMoment === 0) {
      items.push({
        ...base,
        line: "Todavía no hay Momentos que aprobar esta semana.",
        state: { kind: "por_venir", words: "El viernes" },
        priority: 70,
      });
    } else if (toApprove > 0) {
      const closed = !week.captureOpen;
      items.push({
        ...base,
        line: `Faltan ${toApprove} de ${withMoment} por aprobar. ${week.pastSend ? "Lo que apruebe ahora sale el lunes." : `Se envían ${sendWords}`}`,
        state: week.pastSend
          ? { kind: "pendiente", words: "Salen el lunes" }
          : closed || friday
            ? { kind: "pendiente", words: "Para hoy" }
            : { kind: "por_venir", words: "El viernes" },
        priority: week.pastSend ? 28 : closed ? 4 : friday ? 16 : 52,
        progress: { done: s.aprobado, of: withMoment, label: "aprobados" },
      });
    } else {
      items.push({
        ...base,
        line: `Los ${withMoment} Momentos con texto están aprobados. ${week.pastSend ? "Ya salieron." : `Salen ${sendWords}`}`,
        state: { kind: "al_dia", words: "Todo aprobado" },
        priority: 84,
        progress: { done: withMoment, of: withMoment, label: "aprobados" },
      });
    }
  }

  // ── Conversations: the 24-hour promise, and a review a colleague asked for ─────────
  {
    const m = d.messages;
    const n = m.waiting + m.reviews;
    items.push({
      key: "mensajes",
      icon: "comunicacion",
      title: "Mensajes",
      line:
        n === 0
          ? "Nadie espera su respuesta."
          : `${[
              m.waiting > 0
                ? `${m.waiting === 1 ? "una familia espera" : `${numberWord(m.waiting)} familias esperan`} su respuesta`
                : null,
              m.reviews > 0
                ? `${m.reviews === 1 ? "le piden una revisión" : `le piden ${numberWord(m.reviews)} revisiones`}`
                : null,
            ]
              .filter(Boolean)
              .join("; ")
              .replace(/^./, (c) => c.toUpperCase())}.`,
      state:
        n === 0
          ? { kind: "al_dia", words: "Al día" }
          : m.overdue > 0
            ? { kind: "pendiente", words: "Pasó las 24 horas" }
            : { kind: "pendiente", words: m.dueSoon > 0 ? "Vence hoy" : "Por responder" },
      href: "/docente/mensajes",
      meet: { icon: "comunicacion", words: "La familia lo lee en Comunicación" },
      priority: n === 0 ? 85 : m.overdue > 0 ? 5 : m.dueSoon > 0 ? 17 : 40,
    });
  }

  // ── The families' replies ───────────────────────────────────────────────────────────
  {
    const r = d.replies;
    const waiting = r.waiting + r.talks;
    items.push({
      key: "respuestas",
      icon: "respuestas",
      title: "Respuestas de las familias",
      line:
        waiting === 0
          ? "Ninguna respuesta espera su lectura."
          : [
              r.waiting > 0
                ? `${r.waiting === 1 ? "Una respuesta" : `${numberWord(r.waiting, true)} respuestas`} sin leer`
                : null,
              r.talks > 0
                ? `${r.talks === 1 ? "una familia pide" : `${numberWord(r.talks)} familias piden`} conversar`
                : null,
            ]
              .filter(Boolean)
              .join("; ")
              .replace(/^./, (c) => c.toUpperCase()) +
            (r.overdue > 0
              ? `. ${r.overdue === 1 ? "Una pasó" : `${numberWord(r.overdue, true)} pasaron`} las 24 horas.`
              : "."),
      state:
        waiting === 0
          ? { kind: "al_dia", words: "Al día" }
          : r.overdue > 0
            ? { kind: "pendiente", words: "Pasó las 24 horas" }
            : { kind: "pendiente", words: r.dueSoon > 0 ? "Vence hoy" : "Por leer" },
      href: "/docente/respuestas",
      meet: { icon: "comunicacion", words: "La familia ve en Comunicación que usted la leyó" },
      priority:
        waiting === 0
          ? 86
          : r.overdue > 0
            ? 6
            : r.dueSoon > 0
              ? 18
              : week?.pastSend || weekend
                ? 11
                : 44,
    });
  }

  if (section) {
    // ── Evidence and the bimester's results ───────────────────────────────────────────
    const l = d.learning;
    items.push({
      key: "aprendizajes",
      icon: "evidencia",
      title: "Evidencias y resultados",
      line: !l
        ? "Elija un estudiante y un curso para registrar."
        : l.evidence === 0
          ? `Todavía sin evidencias en el ${bimesterName(l.bimester)}.`
          : `${l.evidence === 1 ? "Una evidencia" : `${numberWord(l.evidence, true)} evidencias`} en el ${bimesterName(l.bimester)}${l.lastEvidenceOn ? `, la última del ${formatLongDate(l.lastEvidenceOn)}` : ""}. ${l.withResult === 0 ? "Todavía sin resultados del bimestre." : `Con resultado del bimestre: ${l.withResult} de ${d.enrolled}.`}`,
      state:
        !l || l.evidence === 0
          ? { kind: "sin_registros", words: "Sin evidencias" }
          : { kind: "en_curso", words: l ? bimesterName(l.bimester) : "" },
      href: `/docente/aprendizajes${q}`,
      meet: {
        icon: "aprendizajes",
        words: "La familia lo lee en Aprendizajes, con fecha y su nombre",
      },
      priority: 66,
    });

    // ── Dates and notices ─────────────────────────────────────────────────────────────
    const next = d.next;
    const soon = next
      ? (new Date(`${next.date}T12:00:00-05:00`).getTime() - now.getTime()) / 86_400_000 <= 2
      : false;
    items.push({
      key: "avisos",
      icon: "aviso",
      title: "Avisos y fechas",
      line: next
        ? `Lo próximo, el ${formatLongDate(next.date)}: ${next.title}${/[.!?]$/.test(next.title) ? "" : "."}`
        : "Todavía no hay fechas ni avisos desde hoy.",
      state: next
        ? {
            kind: soon ? "pendiente" : "en_curso",
            words: soon
              ? "En dos días o menos"
              : `${d.upcoming === 1 ? "Una fecha" : `${numberWord(d.upcoming, true)} fechas`} por venir`,
          }
        : { kind: "sin_registros", words: "Sin fechas" },
      href: `/docente/avisos${q}`,
      meet: { icon: "calendario", words: "Llega al Calendario de las familias de la sección" },
      priority: soon ? 56 : 76,
    });

    // ── The section: the telar ────────────────────────────────────────────────────────
    const gap = d.gaps[0];
    items.push({
      key: "telar",
      icon: "telar",
      title: `El telar de ${formatSection(section.name)}`,
      line:
        d.delivered === 0
          ? "Todavía no llegó ningún Momento este año."
          : `${d.delivered === 1 ? "Un Momento llegó" : `${numberWord(d.delivered, true)} Momentos llegaron`} a casa este año${gap ? `. ${gap.name} lleva ${gap.weeksWithout === 1 ? "una semana" : `${numberWord(gap.weeksWithout)} semanas`} sin Momento` : ""}.`,
      state: gap
        ? {
            kind: "en_curso",
            words:
              d.gaps.length === 1 ? "Uno a mirar" : `${numberWord(d.gaps.length, true)} a mirar`,
          }
        : { kind: "al_dia", words: "Todos con Momentos" },
      href: `/docente/panel${q}`,
      meet: { icon: "hilo", words: "Cada nudo es un Momento en el hilo de una familia" },
      priority: gap ? 60 : 78,
    });

    if (section.stage === "global_secondary" && section.role === "tutor") {
      items.push({
        key: "ascend",
        icon: "ascend",
        title: "Paradise Ascend en la sección",
        line: `El camino de cada estudiante de ${formatSection(section.name)} hacia lo que viene después del colegio, paso a paso.`,
        state: { kind: "en_curso", words: "Su tutoría" },
        href: `/docente/ascend${q}`,
        meet: { icon: "futuro", words: "La familia lo ve en Futuro" },
        priority: 88,
      });
      items.push({
        key: "estudiantes",
        icon: "estudiante",
        title: "Estudiantes que escriben",
        line: "En la tutoría del jueves escriben su Momento con un código que usted les da.",
        state: { kind: "en_curso", words: "Lo escriben ellos" },
        href: "/docente/estudiantes",
        meet: {
          icon: "momento",
          words: "Lo que escriben llega a casa como su Momento, solo con su aprobación",
        },
        priority: 89,
      });
    }
  }

  return items
    .sort(
      (a, b) => a.priority - b.priority || WEEK_ORDER.indexOf(a.key) - WEEK_ORDER.indexOf(b.key),
    )
    .map((i) => ({ ...i, action: ACTION[i.key] }));
}

const ACTION: Record<WorkKey, string> = {
  asistencia: "Registrar la asistencia",
  captura: "Capturar un momento",
  controles: "Ver los borradores",
  revision: "Revisar y aprobar",
  mensajes: "Responder los mensajes",
  respuestas: "Leer las respuestas",
  aprendizajes: "Registrar una evidencia",
  avisos: "Ver las fechas",
  telar: "Mirar el telar",
  ascend: "Abrir Paradise Ascend",
  estudiantes: "Ver el código de la clase",
};

/** What asks for something now (a panel each), and the rest of the week in one line each. */
export function splitWork(items: readonly WorkItem[]): { active: WorkItem[]; rest: WorkItem[] } {
  return {
    active: items.filter((i) => i.state.kind === "pendiente"),
    rest: items.filter((i) => i.state.kind !== "pendiente"),
  };
}

/** The page's headline: the first job, said plainly («Lo primero hoy: la asistencia.»). */
export function headline(items: readonly WorkItem[]): string {
  const first = items[0];
  if (!first || first.state.kind === "al_dia" || first.state.kind === "sin_registros")
    return "Su semana está al día.";
  const what: Record<WorkKey, string> = {
    asistencia: "la asistencia de hoy",
    captura: "los momentos que faltan",
    controles: "los borradores por revisar",
    revision: "revisar y aprobar",
    respuestas: "las respuestas de las familias",
    aprendizajes: "las evidencias",
    avisos: "el próximo aviso",
    mensajes: "responder los mensajes",
    telar: "mirar el telar",
    ascend: "Paradise Ascend",
    estudiantes: "los estudiantes que escriben",
  };
  return `Lo primero ahora: ${what[first.key]}.`;
}
