import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  ButtonLink,
  FamilyScreen,
  OPENED_WINDOWS_COOKIE,
  PageFooter,
  TopBar,
  wasOpenedThisSession,
} from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { capitalise, tutorRoleLine } from "@/lib/family/addressing";
import { loadFamilyYear } from "@/lib/family/figures";
import { loadWindow, loadWindowNote } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import { formatWeekLabel } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { StateScreen } from "../../_components/StateScreen";
import { WindowScreen } from "../../_components/WindowScreen";

export const metadata = { title: "Ventana de la semana" };

/**
 * V01/V04/V05/V06. Row-level security decides visibility: another family's id and an id
 * that does not exist give the same not-found screen. The guardian's own child's window
 * that was withdrawn or is not delivered yet gets a plain state (E6-09), never content.
 */
export default async function WindowPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pedido?: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const now = (await requestClock()).now();
  const view = await loadWindow(actor, id.data, now, { markOpened: true });
  if (view) {
    // The shutters open only for the child's newest window, once per browser session.
    // Older windows in the thread are an archive: they render open (DESIGN_GUIDE §4).
    const opened =
      !view.isLatest ||
      wasOpenedThisSession((await cookies()).get(OPENED_WINDOWS_COOKIE)?.value, view.id);
    // Where this week sits in the year (not on a hard week: that page keeps to the week).
    const year =
      view.variant === "dificil" ? null : await loadFamilyYear(actor, view.student.id, now);
    return (
      <WindowScreen
        view={view}
        year={year}
        now={now}
        initiallyOpen={opened}
        requestFailed={(await searchParams).pedido === "error"}
      />
    );
  }

  const note = await loadWindowNote(actor, id.data, now);
  if (!note) notFound();
  const name = note.student.firstName;
  const tutor = capitalise(tutorRoleLine(note.student.tutorTitle));
  const arrival = note.nextArrival ? formatArrival(note.nextArrival, now) : null;
  return (
    <FamilyScreen stage={STAGE_ATTR[note.student.stage]}>
      <TopBar home="/" right={formatWeekLabel(note.week)} />
      <main className="flex flex-1 flex-col">
        {note.state === "retirada" ? (
          <StateScreen
            eyebrow="Ventana retirada"
            title="Esta ventana ya no está disponible."
            action={<ButtonLink href="/">Volver al inicio</ButtonLink>}
          >
            {tutor} la retiró después de enviarla. Si quiere saber por qué, puede preguntarle.
          </StateScreen>
        ) : (
          <StateScreen
            eyebrow="Todavía no llega"
            title={`La ventana de ${name} todavía no ha llegado.`}
            action={<ButtonLink href="/">Volver al inicio</ButtonLink>}
          >
            {arrival
              ? `Las ventanas llegan ${arrival}, después de que ${tutorRoleLine(note.student.tutorTitle)} las revisa. Le enviaremos el enlace, como cada semana.`
              : "Le enviaremos el enlace cuando esté lista."}
          </StateScreen>
        )}
        <PageFooter
          note={`Solo ustedes y ${tutorRoleLine(note.student.tutorTitle)} ven esta página.`}
        />
      </main>
    </FamilyScreen>
  );
}
