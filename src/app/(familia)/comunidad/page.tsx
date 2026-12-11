import { notFound } from "next/navigation";

import { ActivityList } from "@/components/calendar/Activities";
import { Agenda } from "@/components/calendar/Agenda";
import { SpaceFrame, SpaceSection } from "@/components/espacios";
import { Record } from "@/components/ui";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import { PHOTOS } from "@/content/photos";
import { SOCIAL_CLUB } from "@/content/social-club";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { loadSpaceChildren } from "@/lib/family/spaces";
import { loadComunidad } from "@/lib/family/spaces/comunidad";
import { formatSection } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Comunidad" };

/**
 * Comunidad (owner's brief §3): what the school does together, as far as the records and
 * the school's own content go. The dates that reach the child's section (notices with who
 * registered them), the school's activities of the year for the child's stage (the 2027
 * list, undated), and the Paradise Social Club as the website states it. A campus photo
 * shows a place, never a named child; no total number of students anywhere.
 */
export default async function ComunidadRoute({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const now = (await requestClock()).now();
  const hijo = (await searchParams).hijo;
  const [all, siblings] = await Promise.all([loadComunidad(actor, now), loadSpaceChildren(actor)]);
  const c = all.find((x) => x.child.id === hijo) ?? all[0];
  if (!c) notFound();
  const { child } = c;
  const name = child.firstName;

  return (
    <SpaceFrame
      space="comunidad"
      child={child}
      siblings={siblings}
      hrefFor={(sid) => `/comunidad?hijo=${sid}`}
      eyebrow={`Comunidad · ${STAGE_LABEL[child.stage]}`}
      title="Lo que hacemos juntos"
      lede={
        <p className="m-0">
          Las fechas que llegan a la sección de {name}, las actividades del colegio para{" "}
          {STAGE_LABEL[child.stage]} y el {SOCIAL_CLUB.name}.
        </p>
      }
      records={["Datos de ejemplo: estudiantes y registros ficticios"]}
      bar={`${child.schoolYear} · ${formatSection(child.sectionName)}`}
      live={["evento"]}
      offsetMs={clockOffsetMs(now)}
    >
      <SpaceSection
        id="fechas"
        title="Próximas fechas"
        liveKinds="evento"
        lede={<p className="m-0">Avisos de la sección y del colegio, con quién los registró.</p>}
      >
        <Agenda
          events={c.next}
          audience="familia"
          now={now}
          limit={6}
          heading="Lo que viene"
          headingLevel={3}
          empty={<p className="m-0 text-muted">No hay fechas registradas todavía.</p>}
        />
      </SpaceSection>

      <SpaceSection
        id="actividades"
        title="Actividades del colegio"
        lede={
          <p className="m-0">
            Las del año para {STAGE_LABEL[child.stage]}. Todavía sin fecha: cuando el colegio las
            fije, aparecerán en el calendario.
          </p>
        }
      >
        <ActivityList
          groups={[{ stage: child.stage, activities: c.activities }]}
          audience="familia"
          headingLevel={3}
        />
      </SpaceSection>

      <SpaceSection
        id="social-club"
        title={SOCIAL_CLUB.name}
        lede={<p className="m-0">{SOCIAL_CLUB.intro}</p>}
      >
        <ul className="m-0 flex list-none flex-col p-0" data-social-club>
          {SOCIAL_CLUB.items.map((i) => (
            <li key={i.name} className="flex flex-col gap-1 border-t border-line py-4">
              <span className="font-voice text-24 leading-[1.2] font-semibold">{i.name}*</span>
              {i.detail ? <span className="text-muted">{i.detail}</span> : null}
            </li>
          ))}
        </ul>
        <p className="m-0 text-14">{SOCIAL_CLUB.note}</p>
        <p className="m-0 max-w-[56ch] text-muted">
          Horarios e inscripciones: pregunte a la tutoría de {formatSection(child.sectionName)} o
          escríbanos por WhatsApp al 905 474 148.
        </p>
        <Record>
          {SOCIAL_CLUB.source} · Oferta {SOCIAL_CLUB.year}
        </Record>
      </SpaceSection>

      <SchoolPhoto
        photo={PHOTOS["campus-03-glorieta"]}
        sizes="(min-width: 1248px) 1200px, (min-width: 1024px) calc(100vw - 96px), (min-width: 600px) calc(100vw - 64px), 100vw"
        ratio="16/9"
        className="-mx-6 tablet:mx-0"
      />
    </SpaceFrame>
  );
}
