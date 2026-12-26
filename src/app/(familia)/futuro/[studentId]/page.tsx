import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { SpaceFrame, SpaceSection } from "@/components/espacios";
import { SpaceFigure } from "@/components/espacios/SpaceFigures";
import { Record } from "@/components/ui";
import { ASCEND_STAGE_GRADES, ASCEND_STAGE_LABEL, ASCEND_STAGES } from "@/lib/ascend/model";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { loadSpaceChild, loadSpaceChildren } from "@/lib/family/spaces";
import { futuroLaterPanel } from "@/lib/family/spaces/futuro";
import { spaceHref } from "@/lib/family/spaces/types";
import { formatSection } from "@/lib/format";

export const metadata = { title: "Futuro" };

/**
 * Futuro (owner's brief §3). In Global Secondary it is Paradise Ascend, and this route
 * hands over to /ascend. Before Global Secondary it says so honestly («Llega en Global
 * Secondary»), not as an error: what Paradise Ascend is, when it starts for this child, and
 * what already prepares it (the Mapa Personal). Nothing here is a record yet.
 */
export default async function FuturoRoute({ params }: { params: Promise<{ studentId: string }> }) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const [child, siblings] = await Promise.all([
    loadSpaceChild(actor, id.data),
    loadSpaceChildren(actor),
  ]);
  if (!child) notFound();
  if (child.stage === "global_secondary") redirect(`/ascend/${child.id}`);
  const name = child.firstName;
  const panel = futuroLaterPanel(child);

  return (
    <SpaceFrame
      world
      space="futuro"
      child={child}
      siblings={siblings}
      hrefFor={(sid) => {
        const s = siblings.find((c) => c.id === sid);
        return s ? spaceHref("futuro", s.id, s.stage) : `/futuro/${sid}`;
      }}
      eyebrow={`Futuro · ${formatSection(child.sectionName)}`}
      title="Llega en Global Secondary"
      lede={<p className="m-0">{panel.sentence}</p>}
      records={[panel.source]}
      bar={`${child.schoolYear} · ${formatSection(child.sectionName)}`}
    >
      <SpaceSection
        id="ascend"
        icon={{ name: "ascend", stage: child.stage }}
        title="Qué es Paradise Ascend"
        lede={
          <p className="m-0">
            Es parte de Global Secondary y está incluido en la pensión. No empuja a estudiar fuera
            ni a quedarse: ayuda a cada estudiante a decidir.
          </p>
        }
      >
        <div className="rounded-panel surface-paper p-6 lg:p-8">
          <SpaceFigure figure={panel.figure} surface="paper" />
        </div>
        <ol className="m-0 flex list-none flex-col p-0" data-ascend-stages>
          {ASCEND_STAGES.map((s) => (
            <li
              key={s}
              className="flex flex-col gap-1 border-t border-line py-4 tablet:flex-row tablet:items-baseline tablet:gap-6"
            >
              <Record className="tablet:w-[176px] tablet:shrink-0">
                Global Secondary · {ASCEND_STAGE_GRADES[s]}
              </Record>
              <span className="font-voice text-24 leading-[1.2] font-semibold">
                {ASCEND_STAGE_LABEL[s]}
              </span>
            </li>
          ))}
        </ol>
        <p className="m-0 max-w-[56ch] text-muted">
          Al final, cada estudiante elige con su familia entre Tacna, otra ciudad del Perú o el
          extranjero. Ninguna opción vale más que otra.
        </p>
      </SpaceSection>

      <SpaceSection
        id="ahora"
        icon={{ name: "futuro", stage: child.stage }}
        title="Lo que ya lo prepara"
        lede={
          <p className="m-0">
            Antes de Global Secondary, {name} ya trabaja las cuatro preguntas de{" "}
            {child.stage === "early_years" ? "Mi camino" : "su Mapa Personal"}: Ser, Oficio,
            Carácter y Contribución.
          </p>
        }
      >
        <p className="m-0">Ahí están las metas que {name} decide compartir con ustedes.</p>
        <Link
          href={spaceHref("mapa", child.id, child.stage)}
          prefetch={false}
          className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4 transition-state hover:text-stage-deep"
        >
          Ver {child.stage === "early_years" ? "Mi camino" : "el Mapa Personal"} de {name}
        </Link>
      </SpaceSection>
    </SpaceFrame>
  );
}
