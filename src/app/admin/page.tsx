import Link from "next/link";

import { ModuleGrid } from "@/components/shell/ModuleGrid";
import { Record as RecordText, cn } from "@/components/ui";
import { staffTitle } from "@/lib/brand";
import { listPendingLinks } from "@/lib/admin/links";
import { listRequests } from "@/lib/admin/requests";
import { getRetention } from "@/lib/admin/retention";
import { listImports } from "@/lib/admin/roster/import";
import { listTextVersions } from "@/lib/admin/texts";
import { teamStep } from "@/lib/admission/model";
import { loadInvitations } from "@/lib/admission/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { loadProposals } from "@/lib/profile/store";
import { recentDeliveryIssues } from "@/lib/delivery/issues";
import { limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { ADMIN_NAV } from "./nav";
import { AdminPage, Line } from "./ui";

export const metadata = { title: staffTitle("Administración") };

/** The office's first screen: what is waiting for a person, most urgent first. */
export default async function AdminHome() {
  const actor = await requireStaff(AREA_ROLES.admin);
  const now = (await requestClock()).now();
  const [links, proposals, requests, texts, imports, retention, issues, invitations] =
    await Promise.all([
      listPendingLinks(actor),
      loadProposals(actor),
      listRequests(actor, { open: true }),
      listTextVersions(actor),
      listImports(actor),
      getRetention(actor, now),
      recentDeliveryIssues(actor, now),
      loadInvitations(actor, now),
    ]);
  const deletions = requests.filter((r) => r.kind === "eliminacion");
  const pendingLegal = texts.filter((t) => t.legalStatus === "pendiente_revision_legal");
  const simulations = imports.filter((i) => i.status === "simulado");

  const today = limaDateKey(now);
  const admission = invitations.filter((i) => {
    const step = teamStep(i);
    if (step === "por_visitar") return limaDateKey(i.visitAt) <= today;
    return step === "por_escribir" && (!i.moment || i.moment.authorId === actor.id);
  });

  const items = [
    {
      href: "/admision",
      n: admission.length,
      what: ["familia de admisión por atender", "familias de admisión por atender"],
      help: "Vino de visita y falta escribirle, o falta registrar si vino.",
    },
    {
      href: "/admin/vinculos",
      n: links.length,
      what: ["vínculo por verificar", "vínculos por verificar"],
      help: "Un apoderado no ve a su hijo hasta que la oficina confirma el vínculo.",
    },
    {
      href: "/admin/datos",
      n: proposals.length,
      what: ["dato de una familia por revisar", "datos de familias por revisar"],
      help: "Una familia dio o corrigió la casa, el documento o a quién llamar. Lo de antes sigue en uso hasta que usted acepte.",
    },
    {
      href: "/admin/envios",
      n: issues.length,
      what: ["envío con problemas", "envíos con problemas"],
      help: "Un Momento aprobado no llegó a un apoderado: falta un dato, una autorización o falló el envío.",
    },
    {
      href: "/admin/solicitudes",
      n: deletions.length,
      what: ["pedido de borrado abierto", "pedidos de borrado abiertos"],
      help: "Cada pedido se revisa y se responde. Nada se borra sin esa revisión.",
    },
    {
      href: "/admin/importar",
      n: simulations.length,
      what: ["simulación de importación sin aplicar", "simulaciones de importación sin aplicar"],
      help: "Revise el informe y aplíquelo, o descártelo.",
    },
    {
      href: "/admin/textos",
      n: pendingLegal.length,
      what: [
        "texto de autorización pendiente de revisión legal",
        "textos de autorización pendientes de revisión legal",
      ],
      help: "Son textos provisionales. Deben revisarse antes de recibir datos reales.",
    },
  ];

  return (
    <AdminPage
      icon="controles"
      eyebrow="Pendientes"
      title="Lo que espera a la oficina."
      lead="La oficina gestiona la nómina, los vínculos y las autorizaciones. No lee los Momentos de los estudiantes ni las respuestas de sus familias."
    >
      <section aria-label="Pendientes" className="flex flex-col">
        <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 pb-8 lg:grid-cols-3">
          {items.map((i) => (
            <li key={i.href} className="flex min-w-0 last:odd:col-span-2 lg:last:odd:col-span-1">
              <Link
                href={i.href}
                className="flex w-full min-w-0 flex-col gap-2 rounded-panel surface-paper p-4 text-night no-underline underline-offset-4 tablet:p-6"
              >
                <span
                  className={cn(
                    "text-48 leading-none font-semibold lining-nums",
                    i.n === 0 && "text-muted",
                  )}
                >
                  {i.n}
                </span>
                <span className="leading-[1.3] font-semibold max-tablet:text-14">
                  {i.what[i.n === 1 ? 0 : 1]}
                </span>
                <span className="text-14 text-muted max-tablet:hidden">{i.help}</span>
                <span className="mt-auto pt-2 text-14 font-medium underline underline-offset-4">
                  {i.n > 0 ? "Revisar" : "Ver"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Line cols="md:grid-cols-[96px_1fr_auto]">
          <RecordText>
            {retention.settings.mode === "simulacion" ? "Simulación" : "Activo"}
          </RecordText>
          <span className="flex flex-col gap-1">
            <span className="font-semibold">
              Conservación del audio: {retention.settings.captureAudioDays} días
            </span>
            <span className="text-14 text-muted">
              {retention.settings.mode === "simulacion"
                ? `Hoy se borrarían ${retention.dueNow} ${retention.dueNow === 1 ? "audio" : "audios"} de captura. No se borra nada hasta que la asesoría legal confirme el plazo.`
                : retention.dueNow === 1
                  ? "Hoy vence 1 audio de captura; el proceso diario lo borra."
                  : `Hoy vencen ${retention.dueNow} audios de captura; el proceso diario los borra.`}
            </span>
          </span>
          <Link
            href="/admin/anio#conservacion"
            className="min-h-[44px] self-start py-3 font-medium underline underline-offset-4 md:self-center"
          >
            Ver
          </Link>
        </Line>
      </section>
      <ModuleGrid items={ADMIN_NAV.slice(1)} />
    </AdminPage>
  );
}
