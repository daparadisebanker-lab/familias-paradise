"use client";

import { useActionState, useState } from "react";

import { Button, TextLink } from "@/components/ui";
import { formatLongDate } from "@/lib/format";

import {
  exchangeLinkAction,
  reissueLinkAction,
  type PressState,
  type ReissueState,
} from "./actions";

const OFFLINE =
  "No hay conexión en este momento. Su enlace sigue sirviendo: vuelva a tocar el botón cuando tenga señal.";

function isRedirect(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

/** The press-to-enter step: the only thing that spends the link. */
export function PressToEnter({ token, label }: { token: string; label: string }) {
  const [offline, setOffline] = useState(false);
  const [state, dispatch, pending] = useActionState<PressState | "offline", FormData>(
    async (prev, form) => {
      if (!navigator.onLine) return "offline";
      try {
        return await exchangeLinkAction(prev === "offline" ? null : prev, form);
      } catch (error) {
        if (isRedirect(error)) throw error;
        return "offline";
      }
    },
    null,
  );
  const message =
    state === "offline" || offline
      ? OFFLINE
      : state?.error
        ? "No pudimos abrir el Momento. Intente de nuevo en unos minutos."
        : null;
  return (
    <form
      action={dispatch}
      onSubmit={() => setOffline(!navigator.onLine)}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending}>
        {pending ? "Abriendo" : label}
      </Button>
      <p role="status" aria-live="polite" className="m-0 min-h-[21px] text-14 text-danger">
        {message}
      </p>
    </form>
  );
}

/** E6-09: expired or used link → a new one to the channel on file, in one tap. */
export function Reissue({ token }: { token: string }) {
  const [state, dispatch, pending] = useActionState<ReissueState | { status: "offline" }, FormData>(
    async (prev, form) => {
      if (!navigator.onLine) return { status: "offline" };
      try {
        return await reissueLinkAction(
          prev?.status === "offline" ? null : (prev as ReissueState),
          form,
        );
      } catch {
        return { status: "offline" };
      }
    },
    null,
  );

  if (state?.status === "sent") {
    const where = state.channel === "whatsapp" ? "su WhatsApp" : "su correo";
    return (
      <div role="status" aria-live="polite" className="flex flex-col gap-4">
        <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          Le enviamos un enlace nuevo.
        </p>
        <p className="m-0 text-muted">
          Revise {where}:{" "}
          <span className="font-mono text-14 tracking-[0.06em] whitespace-nowrap">
            {state.hint}
          </span>
          . Vence el {formatLongDate(state.expiresAt)}. Ya puede cerrar esta página.
        </p>
      </div>
    );
  }

  const message: Record<string, string> = {
    rate_limited:
      "Hoy ya le enviamos varios enlaces. Revise su WhatsApp o su correo, o entre con un código.",
    no_channel:
      "No tenemos un WhatsApp ni un correo donde enviárselo. Avise a la oficina de la escuela.",
    still_valid: "Su enlace todavía sirve. Vuelva a abrirlo desde el mensaje.",
    invalid: "No podemos enviar un enlace nuevo desde este. Entre con un código.",
    generic: "No pudimos enviarlo. Intente de nuevo en unos minutos.",
    offline: "No hay conexión en este momento. Intente otra vez cuando tenga señal.",
  };
  const blocked = state?.status === "rate_limited" || state?.status === "no_channel";
  return (
    <form action={dispatch} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {blocked ? null : (
        <Button type="submit" disabled={pending}>
          {pending ? "Enviando" : "Enviarme un enlace nuevo"}
        </Button>
      )}
      <p role="status" aria-live="polite" className="m-0 min-h-[21px] text-14 text-danger">
        {state ? message[state.status] : null}
      </p>
      <TextLink href="/entrar" className="self-start text-[15px]">
        Entrar con un código
      </TextLink>
    </form>
  );
}
