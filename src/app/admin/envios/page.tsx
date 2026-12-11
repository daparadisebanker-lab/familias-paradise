import Link from "next/link";

import { Record as RecordText } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { DELIVERY_ISSUE_COPY, recentDeliveryIssues } from "@/lib/delivery/issues";
import { requestClock } from "@/lib/request-clock";
import { NBSP, formatSection } from "@/lib/format";

import { AdminPage, CellLabel, Empty, Heads, Line, stamp } from "../ui";

export const metadata = { title: "Envíos con problemas" };

const COLS = "md:grid-cols-[2fr_2fr_3fr]";

/**
 * E5-08 for the office: what did not reach a family this week and last (app.delivery_issues,
 * the same list as the tutor panel). Student first name, section, guardian and the kind of
 * problem; never the window's content. The fix is the family's data: links to the roster.
 */
export default async function DeliveryIssuesPage() {
  const actor = await requireStaff(AREA_ROLES.admin);
  const now = (await requestClock()).now();
  const issues = await recentDeliveryIssues(actor, now);

  return (
    <AdminPage
      icon="envio"
      eyebrow="Envíos"
      title="Envíos con problemas."
      lead="Momentos aprobados que no llegaron a un apoderado esta semana o la anterior. La oficina corrige el teléfono, el correo o el vínculo con la familia."
    >
      <section aria-label="Envíos con problemas" className="flex flex-col">
        <Heads labels={["Estudiante", "Apoderado", "Qué pasa"]} cols={COLS} />
        {issues.length === 0 ? <Empty>Todos los Momentos aprobados llegaron.</Empty> : null}
        {issues.map((i) => (
          <Line key={`${i.windowId}:${i.guardianId}`} cols={COLS}>
            <span className="flex flex-col gap-1">
              <span className="font-semibold">{i.studentFirstName}</span>
              <RecordText>
                {formatSection(i.sectionName)} · semana{NBSP}
                {i.weekNumber}
              </RecordText>
            </span>
            <span>
              <CellLabel>Apoderado</CellLabel>
              {i.guardianName}
            </span>
            <span className="flex flex-col gap-1">
              <span>{DELIVERY_ISSUE_COPY[i.issue]}</span>
              {i.since ? <RecordText>Desde {stamp(i.since)}</RecordText> : null}
            </span>
          </Line>
        ))}
      </section>
      <p className="m-0 text-14 text-muted">
        Para corregir un dato de contacto, vaya a{" "}
        <Link href="/admin/nomina" className="underline underline-offset-4">
          Nómina
        </Link>
        .
      </p>
    </AdminPage>
  );
}
