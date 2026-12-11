import Link from "next/link";

import { Record as RecordText } from "@/components/ui";
import { listPendingLinks } from "@/lib/admin/links";
import { listRequests } from "@/lib/admin/requests";
import { getRetention } from "@/lib/admin/retention";
import { listImports } from "@/lib/admin/roster/import";
import { listTextVersions } from "@/lib/admin/texts";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { recentDeliveryIssues } from "@/lib/delivery/issues";
import { requestClock } from "@/lib/request-clock";

import { AdminPage, Line } from "./ui";

export const metadata = { title: "Administración" };

/** The office's first screen: what is waiting for a person, most urgent first. */
export default async function AdminHome() {
  const actor = await requireStaff(AREA_ROLES.admin);
  const now = (await requestClock()).now();
  const [links, requests, texts, imports, retention, issues] = await Promise.all([
    listPendingLinks(actor),
    listRequests(actor, { open: true }),
    listTextVersions(actor),
    listImports(actor),
    getRetention(actor, now),
    recentDeliveryIssues(actor, now),
  ]);
  const deletions = requests.filter((r) => r.kind === "eliminacion");
  const pendingLegal = texts.filter((t) => t.legalStatus === "pendiente_revision_legal");
  const simulations = imports.filter((i) => i.status === "simulado");

  const items = [
    {
      href: "/admin/vinculos",
      n: links.length,
      what: ["vínculo por verificar", "vínculos por verificar"],
      help: "Un apoderado no ve a su hijo hasta que la oficina confirma el vínculo.",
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
      lead="La oficina gestiona la nómina, los vínculos y las autorizaciones. No lee los Momentos ni las respuestas de las familias."
    >
      <section aria-label="Pendientes" className="flex flex-col">
        {items.map((i) => (
          <Line key={i.href} cols="md:grid-cols-[96px_1fr_auto]">
            <span
              className={
                i.n > 0
                  ? "font-voice text-48 leading-none font-semibold [font-variant-numeric:lining-nums]"
                  : "font-voice text-48 leading-none font-semibold text-muted [font-variant-numeric:lining-nums]"
              }
            >
              {i.n}
            </span>
            <span className="flex flex-col gap-1">
              <span className="font-semibold">{i.what[i.n === 1 ? 0 : 1]}</span>
              <span className="text-14 text-muted">{i.help}</span>
            </span>
            <Link
              href={i.href}
              className="min-h-[44px] self-start py-3 font-medium underline underline-offset-4 md:self-center"
            >
              {i.n > 0 ? "Revisar" : "Ver"}
            </Link>
          </Line>
        ))}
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
    </AdminPage>
  );
}
