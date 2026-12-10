import Link from "next/link";

import {
  cn,
  EmptyState,
  Eyebrow,
  NameBlock,
  PageFooter,
  Record,
  SignatureRow,
} from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";
import { LIMITS } from "@/lib/domain/schemas";
import {
  formatDateTime,
  formatSection,
  formatShortDate,
  formatWeekLabel,
  limaDateKey,
} from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { loadStudentHome, type Progress, type StudentHome } from "@/lib/student/submissions";

import { undoDeclineAction } from "./actions";
import { ActionForm } from "./ActionForm";
import { WritingSurface } from "./WritingSurface";

export const metadata = { title: "Esta semana" };

/**
 * E9-01: the Global Secondary student's week. They write in tutor time on Thursday (D-07),
 * send it to tutoría, and follow where it is. Their own text is set in the serif: here the
 * student is the author. Nothing on this page can reach a family: the tutor approves first.
 */
const STEPS: { key: string; label: string }[] = [
  { key: "escrito", label: "Escrito" },
  { key: "tutoria", label: "Con tutoría" },
  { key: "aprobado", label: "Aprobado" },
  { key: "entregado", label: "En casa" },
];

function stepIndex(progress: Progress): number {
  switch (progress) {
    case "con_tutor":
      return 1;
    case "aprobada":
      return 2;
    case "entregada":
      return 3;
    default:
      return 0;
  }
}

function Steps({ progress }: { progress: Progress }) {
  const at = stepIndex(progress);
  return (
    <ol className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-3 p-0 min-[400px]:grid-cols-4">
      {STEPS.map((s, i) => (
        <li
          key={s.key}
          aria-current={i === at ? "step" : undefined}
          className="flex items-center gap-2"
        >
          <span
            aria-hidden="true"
            className={cn(
              "block size-3 shrink-0 rounded-sm",
              // Done: night fill; now: stage fill with a night edge (the fill alone is
              // under 3:1 on ground); not yet: outline.
              i < at
                ? "bg-night"
                : i === at
                  ? "border border-night bg-stage"
                  : "border border-night",
            )}
          />
          <span
            className={cn(
              "font-mono text-11 tracking-[0.06em] uppercase",
              i === at ? "font-medium text-night" : "text-muted",
            )}
          >
            {s.label}
            <span className="sr-only">{i < at ? ": hecho" : i === at ? ": ahora" : ""}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function TheirWords({ home }: { home: StudentHome }) {
  const s = home.submission;
  if (!s?.moment) return null;
  return (
    <section className="flex flex-col gap-4 px-6 pt-8">
      <Eyebrow as="h2">Lo que escribió</Eyebrow>
      <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
        {s.moment}
      </p>
      {s.question ? (
        <p className="m-0 font-voice text-20 leading-[1.3] font-semibold">
          <span className="sr-only">Pregunta para su familia: </span>
          {s.question}
        </p>
      ) : null}
      <SignatureRow
        who={`${home.student.firstName}, ${formatSection(home.student.sectionName)}`}
        when={s.observed_on ? formatShortDate(s.observed_on) : formatShortDate(s.updated_at)}
      />
    </section>
  );
}

const STATUS_COPY: Partial<Record<Progress, { title: string; body: (h: StudentHome) => string }>> =
  {
    con_tutor: {
      title: "Lo tiene su tutoría.",
      body: (h) =>
        `${h.tutor?.displayName ?? "Su tutoría"} lo lee antes del viernes. Puede añadir una línea suya. Si lo aprueba, llega a su familia el ${h.week ? formatDateTime(h.week.send_at) : "viernes a las 4:00 p. m."}`,
    },
    aprobada: {
      title: "Está aprobado.",
      body: (h) =>
        `Llega a su familia el ${h.week ? formatDateTime(h.week.send_at) : "viernes a las 4:00 p. m."} Si lo cambia ahora, vuelve a tutoría para una nueva aprobación.`,
    },
    entregada: {
      title: "Ya está en casa.",
      body: () =>
        "Su familia recibió su ventana. Ya no se puede cambiar. La encontrará en «Mis ventanas».",
    },
    no_enviada: {
      title: "Esta semana no se envió.",
      body: () =>
        "Su tutoría decidió no enviar esta ventana. Si quiere saber por qué, pregúntele en la próxima tutoría.",
    },
  };

export default async function StudentHomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  const home = await loadStudentHome(actor, now);
  const editing = (await searchParams).editar === "1";
  const { week, submission, progress, open } = home;
  const stageLine = `${formatSection(home.student.sectionName)} · Global Secondary`;
  const tutorName = home.tutor?.displayName ?? null;

  const talk = (
    <div className="px-6 pt-12">
      <div className="flex flex-col gap-1 border-t border-line pt-4">
        <Link
          href="/estudiante/hablar"
          className="flex min-h-[48px] items-center text-[15px] font-medium underline underline-offset-4"
        >
          {tutorName ? `Hablar con ${tutorName}` : "Hablar con mi tutoría"}
        </Link>
        <p className="m-0 text-14 text-muted">
          {home.talkRequested
            ? "Ya pidió hablar. Le buscarán pronto."
            : "De cualquier tema, también de algo que no quiere escribir aquí."}
        </p>
      </div>
    </div>
  );

  const footer = (
    <PageFooter
      record={
        week ? `${formatWeekLabel(week)} · Cierra ${formatDateTime(week.capture_closes_at)}` : null
      }
      note="Lo que escribe lo lee solo su tutoría hasta que lo aprueba. Nadie más de su clase lo ve."
    />
  );

  if (!week) {
    return (
      <main className="flex flex-1 flex-col">
        <NameBlock name={home.student.firstName} stageLabel={stageLine} eyebrow="Esta semana" />
        <EmptyState title="No hay semana de clases en curso.">
          Cuando empiece la próxima semana de clases, aquí podrá escribir su momento.
        </EmptyState>
        {talk}
      </main>
    );
  }

  if (week.is_holiday) {
    return (
      <main className="flex flex-1 flex-col">
        <NameBlock
          name={home.student.firstName}
          stageLabel={stageLine}
          eyebrow={formatWeekLabel(week)}
        />
        <EmptyState title="Esta semana no hay ventana.">
          Es una semana sin clases. Vuelva la próxima semana.
        </EmptyState>
        {talk}
      </main>
    );
  }

  const writing =
    open &&
    (progress === "sin_empezar" ||
      progress === "borrador" ||
      (editing && (progress === "con_tutor" || progress === "aprobada")));

  return (
    <main className="flex flex-1 flex-col">
      <NameBlock
        name={home.student.firstName}
        stageLabel={stageLine}
        eyebrow={`${formatWeekLabel(week)} · Esta semana la escribe usted`}
      />

      {writing ? (
        <WritingSurface
          initial={{
            moment: submission?.moment ?? "",
            question: submission?.question ?? "",
            observedOn: submission?.observed_on ?? "",
          }}
          days={home.days
            .filter((d) => d <= limaDateKey(now)) // a moment that already happened
            .map((d) => ({
              value: d,
              label: formatShortDate(`${d}T12:00:00-05:00`),
            }))}
          limits={{ moment: LIMITS.moment, question: LIMITS.question }}
          autosave={progress === "sin_empezar" || progress === "borrador"}
          sent={progress === "con_tutor" || progress === "aprobada"}
          tutorName={tutorName}
        />
      ) : progress === "no_compartida" ? (
        <section className="flex flex-col gap-4 px-6 pt-8">
          <Eyebrow as="h2">Esta semana</Eyebrow>
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
            Decidió no compartir esta semana.
          </p>
          <p className="m-0">
            {submission?.tutor_may_send_line
              ? `${tutorName ?? "Su tutoría"} puede enviar a su familia solo su propia línea de la semana, con su conocimiento. Su familia no recibe nada escrito por usted.`
              : "Su familia no recibe una ventana suya esta semana. Su tutoría lo sabe."}
          </p>
          {open ? (
            <ActionForm action={undoDeclineAction} label="Prefiero escribir" variant="secondary" />
          ) : null}
        </section>
      ) : progress === "retirada" ? (
        <section className="flex flex-col gap-4 px-6 pt-8">
          <Eyebrow as="h2">Esta semana</Eyebrow>
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
            Retiró su texto.
          </p>
          <p className="m-0">
            Su tutoría ya no lo enviará. Si quiere hablar de ello, puede hacerlo en la próxima
            tutoría.
          </p>
        </section>
      ) : !open && (progress === "sin_empezar" || progress === "borrador") ? (
        <EmptyState title="La escritura de esta semana cerró.">
          {progress === "borrador"
            ? "Su borrador no se envió, así que su familia no lo recibe. La próxima semana podrá escribir de nuevo."
            : "Cerró el viernes a las 3:00 p. m. La próxima semana podrá escribir de nuevo."}
        </EmptyState>
      ) : (
        <>
          <section className="flex flex-col gap-4 px-6 pt-8">
            <Eyebrow as="h2">Dónde está</Eyebrow>
            <Steps progress={progress} />
            <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
              {STATUS_COPY[progress]?.title ?? "Lo tiene su tutoría."}
            </p>
            <p className="m-0">{STATUS_COPY[progress]?.body(home)}</p>
          </section>
          <TheirWords home={home} />
          {open && (progress === "con_tutor" || progress === "aprobada") ? (
            <div className="flex flex-col gap-3 px-6 pt-8">
              <Link
                href="/estudiante?editar=1"
                className="flex min-h-[48px] items-center justify-center rounded-sm border border-night px-6 text-[15px] font-medium"
              >
                Cambiar mi texto
              </Link>
              <Link
                href="/estudiante/retirar"
                className="flex min-h-[48px] items-center text-[15px] font-medium underline underline-offset-4"
              >
                Retirar mi texto
              </Link>
              <Record>Puede cambiarlo o retirarlo hasta el viernes a las 3:00 p. m.</Record>
            </div>
          ) : null}
        </>
      )}

      {talk}
      {footer}
    </main>
  );
}
