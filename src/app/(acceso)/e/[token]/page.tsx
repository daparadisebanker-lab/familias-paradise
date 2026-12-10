import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { ButtonLink, Eyebrow, FamilyScreen, Imagotype, PageFooter, TopBar } from "@/components/ui";
import { getActor, homeFor } from "@/lib/auth/guards";
import { inspectAccessLink } from "@/lib/delivery/access";
import { formatLongDate, tieShortWords } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { PressToEnter, Reissue } from "./LinkForm";

/**
 * E5-04 landing and E6-09 link states. Not designed in the reference: built to the guide.
 *
 * The GET never spends the link: WhatsApp, e-mail and chat apps fetch URLs to build a
 * preview, and would otherwise burn it. Nothing personal is on this page before the press
 * (no names, no child), so a preview shows only the product. The guardian's press (a POST)
 * spends it. Kept light: server-rendered, one small client island, no images.
 */
export const metadata: Metadata = {
  title: "Su enlace",
  description: "Enlace personal de Familias Paradise.",
  robots: { index: false, follow: false, nocache: true },
  openGraph: null,
  twitter: null,
};

export default async function AccessLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const now = (await requestClock()).now();
  const [actor, state] = await Promise.all([getActor(), inspectAccessLink(token, now)]);

  // Already signed in on this device as the link's guardian: go straight in, nothing spent.
  if (actor.kind === "guardian" && "guardianId" in state && state.guardianId === actor.id) {
    redirect(state.windowId ? `/ventana/${state.windowId}` : "/");
  }
  // Signed in as someone else: a link never switches person on a device.
  if (actor.kind !== "anonymous" && state.kind !== "invalid") {
    return (
      <Screen
        eyebrow="Enlace de otra persona"
        title="Este enlace no es para esta cuenta."
        body="En este equipo ya entró otra persona. Cada apoderado recibe su propio enlace, en su propio mensaje."
        footer="Para usar este enlace, primero salga de la otra cuenta desde «Mi cuenta»."
      >
        <ButtonLink href={homeFor(actor)}>Ir a mi inicio</ButtonLink>
      </Screen>
    );
  }

  switch (state.kind) {
    case "valid": {
      const several = state.windowId === null;
      return (
        <Screen
          eyebrow="Ventana de la semana"
          title={several ? "Sus ventanas están listas." : "Su ventana está lista."}
          body={
            several
              ? "Toque el botón para abrirlas. Hay una para cada uno. Este enlace es solo para usted."
              : "Toque el botón para abrirla. Este enlace es solo para usted."
          }
          record={`Enlace personal · vence el ${formatLongDate(state.expiresAt)}`}
          footer="Si usted no esperaba este mensaje, puede cerrar esta página."
          window
        >
          <PressToEnter token={token} label={several ? "Abrir las ventanas" : "Abrir la ventana"} />
        </Screen>
      );
    }
    case "expired":
      return (
        <Screen
          eyebrow="Enlace vencido"
          title="Este enlace venció."
          body="Los enlaces duran siete días. Le enviamos uno nuevo al WhatsApp o al correo que la escuela tiene registrado."
          footer="El enlace nuevo llega solo a usted, nunca a otro número."
        >
          <Reissue token={token} />
        </Screen>
      );
    case "used":
      return (
        <Screen
          eyebrow="Enlace usado"
          title="Este enlace ya se abrió."
          body="Cada enlace abre una sola vez. Si lo abrió en otro equipo, allí ya tiene su sesión. Para entrar en este, pida un enlace nuevo."
          footer="Si usted no lo abrió, avise a la oficina de la escuela."
        >
          <Reissue token={token} />
        </Screen>
      );
    case "not_verified":
      return (
        <Screen
          eyebrow="Falta un paso"
          title="La oficina aún no confirma su vínculo."
          body="Antes de abrir la primera ventana, la oficina de la escuela confirma que usted es apoderado del estudiante. Cuando lo confirme, este enlace le dejará entrar."
          footer="Si cree que ya debería poder entrar, avise a la oficina de la escuela."
        />
      );
    case "invalid":
      return (
        <Screen
          eyebrow="Enlace no válido"
          title="Este enlace no funciona."
          body="Puede que se haya copiado incompleto. Ábralo otra vez desde el mensaje, o entre con un código."
          footer="Por seguridad, no mostramos nada más sobre este enlace."
        >
          <ButtonLink href="/entrar">Entrar con un código</ButtonLink>
        </Screen>
      );
  }
}

/**
 * The page: the closed window (the product's signature, opened by the press), one serif
 * sentence, one line of help, one action, and the record in mono at the foot.
 */
function Screen({
  eyebrow,
  title,
  body,
  record,
  footer,
  window = false,
  children,
}: {
  eyebrow: string;
  title: string;
  body: string;
  record?: string;
  footer: string;
  window?: boolean;
  children?: ReactNode;
}) {
  return (
    <FamilyScreen>
      <TopBar left={<Imagotype />} right="Familias" />
      <main className="flex flex-col gap-8 px-6 pt-8">
        {window ? <ClosedWindow /> : null}
        <div className="flex flex-col gap-4">
          <Eyebrow as="h1">{eyebrow}</Eyebrow>
          <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance">
            {tieShortWords(title)}
          </p>
          <p className="m-0 text-muted">{tieShortWords(body)}</p>
        </div>
        {children}
      </main>
      <PageFooter record={record} note={footer} />
    </FamilyScreen>
  );
}

/** Two night shutters, closed, with the cream mullion cross. Static: it opens on the window page. */
function ClosedWindow() {
  return (
    <div aria-hidden="true" className="relative h-[192px] w-full bg-night">
      <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-ground" />
      <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-ground" />
    </div>
  );
}
