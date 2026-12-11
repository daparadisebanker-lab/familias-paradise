import Link from "next/link";
import type { ReactNode } from "react";

import { EmptyState, Eyebrow, PageFooter, Record, SignatureRow, StageTag } from "@/components/ui";
import { Figure, Steps, YearThread } from "@/components/viz";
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
import { loadStudentThread, studentKnots } from "@/lib/student/figures";
import { loadStudentHome, type Progress, type StudentHome } from "@/lib/student/submissions";
import { countNoun } from "@/lib/viz";

import { undoDeclineAction } from "./actions";
import { ActionForm } from "./ActionForm";
import { weekSteps } from "./progress";
import { WritingSurface } from "./WritingSurface";

export const metadata = { title: "Esta semana" };

/**
 * E9-01: the Global Secondary student's week. They write in tutor time on Thursday (D-07),
 * send it to tutoría, and follow where it is. Their own text is set in the serif: here the
 * student is the author. Nothing on this page can reach a family: the tutor approves first.
 */
function TheirWords({ home }: { home: StudentHome }) {
  const s = home.submission;
  if (!s?.moment) return null;
  return (
    <section className="flex flex-col gap-4">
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

/**
 * The page's frame at every width: the student's name; then the week (left from 1024 px)
 * beside «Mi hilo» in miniature and the way to talk to the tutor (right). On a phone the
 * mini thread comes first, above the week, as on the family's Inicio.
 */
function Frame({
  name,
  stageLine,
  eyebrow,
  thread,
  talk,
  footer,
  children,
}: {
  name: string;
  stageLine: string;
  eyebrow: string;
  thread: ReactNode;
  talk: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <div className="grid min-w-0 grid-cols-1 gap-y-12 pt-8 [grid-template-areas:'head'_'thread'_'week'_'talk'] tablet:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] tablet:gap-x-8 tablet:[grid-template-areas:'head_thread'_'week_week'_'talk_talk'] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-16 lg:pt-12 lg:[grid-template-areas:'head_head'_'week_thread'_'week_talk']">
        <div className="flex min-w-0 flex-col gap-2 [grid-area:head]">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em] break-words">
            {name}
          </h1>
          <div className="pt-1">
            <StageTag>{stageLine}</StageTag>
          </div>
        </div>
        <div className="min-w-0 [grid-area:thread] tablet:self-end lg:self-start">{thread}</div>
        <div className="flex min-w-0 flex-col gap-8 [grid-area:week]">{children}</div>
        <div className="min-w-0 [grid-area:talk]">{talk}</div>
      </div>
      {footer}
    </main>
  );
}

/** The week's state as a short block: eyebrow, serif title, one paragraph, actions. */
function StateText({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <Eyebrow as="h2">Esta semana</Eyebrow>
      <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
        {title}
      </p>
      {children}
    </section>
  );
}

export default async function StudentHomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  const [home, thread] = await Promise.all([
    loadStudentHome(actor, now),
    loadStudentThread(actor, now),
  ]);
  const editing = (await searchParams).editar === "1";
  const { week, submission, progress, open } = home;
  const stageLine = `${formatSection(home.student.sectionName)} · Global Secondary`;
  const tutorName = home.tutor?.displayName ?? null;
  const name = home.student.firstName;
  const delivered = thread.windows.length;

  const mini = (
    <Figure
      eyebrow="Mi hilo"
      caption={
        delivered === 0
          ? "Aquí aparecerá cada ventana que llegue a su familia, en su semana."
          : `${countNoun(delivered, "ventana llegó", "ventanas llegaron")} a su familia este año. No es una calificación.`
      }
    >
      <YearThread
        size="mini"
        weeks={thread.weeks}
        knots={studentKnots(thread.windows)}
        today={thread.today}
        href="/estudiante/ventanas"
        label="Ver mi hilo"
        casa={false}
      />
    </Figure>
  );

  const talk = (
    <div className="flex flex-col gap-1 border-t border-line pt-4">
      <Link
        href="/estudiante/hablar"
        className="flex min-h-[48px] items-center self-start text-[15px] font-medium underline underline-offset-4"
      >
        {tutorName ? `Hablar con ${tutorName}` : "Hablar con mi tutoría"}
      </Link>
      <p className="m-0 text-14 text-muted">
        {home.talkRequested
          ? "Ya pidió hablar. Le buscarán pronto."
          : "De cualquier tema, también de algo que no quiere escribir aquí."}
      </p>
      <Link
        href="/estudiante/ascend"
        className="mt-3 flex min-h-[48px] items-center self-start text-[15px] font-medium underline underline-offset-4"
      >
        Mi camino en Paradise Ascend
      </Link>
      <p className="m-0 text-14 text-muted">Qué estudiar, dónde y cómo postular, a su ritmo.</p>
    </div>
  );

  const footer = (
    <div className="[&>footer]:px-0">
      <PageFooter
        record={
          week
            ? `${formatWeekLabel(week)} · Cierra ${formatDateTime(week.capture_closes_at)}`
            : null
        }
        note="Lo que escribe lo lee solo su tutoría hasta que lo aprueba. Nadie más de su clase lo ve."
      />
    </div>
  );

  const frame = { name, stageLine, thread: mini, talk };

  if (!week) {
    return (
      <Frame {...frame} eyebrow="Esta semana">
        <div className="[&>section]:px-0 [&>section]:py-0">
          <EmptyState title="No hay semana de clases en curso.">
            Cuando empiece la próxima semana de clases, aquí podrá escribir su momento.
          </EmptyState>
        </div>
      </Frame>
    );
  }

  if (week.is_holiday) {
    return (
      <Frame {...frame} eyebrow={formatWeekLabel(week)}>
        <div className="[&>section]:px-0 [&>section]:py-0">
          <EmptyState title="Esta semana no hay ventana.">
            Es una semana sin clases. Vuelva la próxima semana.
          </EmptyState>
        </div>
      </Frame>
    );
  }

  const writing =
    open &&
    (progress === "sin_empezar" ||
      progress === "borrador" ||
      (editing && (progress === "con_tutor" || progress === "aprobada")));

  return (
    <Frame
      {...frame}
      eyebrow={`${formatWeekLabel(week)} · Esta semana la escribe usted`}
      footer={footer}
    >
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
        <StateText title="Decidió no compartir esta semana.">
          <p className="m-0">
            {submission?.tutor_may_send_line
              ? `${tutorName ?? "Su tutoría"} puede enviar a su familia solo su propia línea de la semana, con su conocimiento. Su familia no recibe nada escrito por usted.`
              : "Su familia no recibe una ventana suya esta semana. Su tutoría lo sabe."}
          </p>
          {open ? (
            <div className="tablet:max-w-[360px]">
              <ActionForm
                action={undoDeclineAction}
                label="Prefiero escribir"
                variant="secondary"
              />
            </div>
          ) : null}
        </StateText>
      ) : progress === "retirada" ? (
        <StateText title="Retiró su texto.">
          <p className="m-0">
            Su tutoría ya no lo enviará. Si quiere hablar de ello, puede hacerlo en la próxima
            tutoría.
          </p>
        </StateText>
      ) : !open && (progress === "sin_empezar" || progress === "borrador") ? (
        <div className="[&>section]:px-0 [&>section]:py-0">
          <EmptyState title="La escritura de esta semana cerró.">
            {progress === "borrador"
              ? "Su borrador no se envió, así que su familia no lo recibe. La próxima semana podrá escribir de nuevo."
              : "Cerró el viernes a las 3:00 p. m. La próxima semana podrá escribir de nuevo."}
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="flex flex-col gap-6">
            <Eyebrow as="h2">Dónde está</Eyebrow>
            <Steps steps={weekSteps(progress)} tone="stage" label="Dónde está su texto" />
            <div className="flex flex-col gap-4">
              <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                {STATUS_COPY[progress]?.title ?? "Lo tiene su tutoría."}
              </p>
              <p className="m-0 max-w-[60ch]">{STATUS_COPY[progress]?.body(home)}</p>
            </div>
          </section>
          <TheirWords home={home} />
          {open && (progress === "con_tutor" || progress === "aprobada") ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center tablet:gap-8">
                <Link
                  href="/estudiante?editar=1"
                  className="flex min-h-[48px] items-center justify-center rounded-sm border border-night px-6 text-[15px] font-medium no-underline transition-state hover:bg-paper"
                >
                  Cambiar mi texto
                </Link>
                <Link
                  href="/estudiante/retirar"
                  className="flex min-h-[48px] items-center text-[15px] font-medium underline underline-offset-4"
                >
                  Retirar mi texto
                </Link>
              </div>
              <Record>Puede cambiarlo o retirarlo hasta el viernes a las 3:00 p. m.</Record>
            </div>
          ) : null}
        </>
      )}
    </Frame>
  );
}
