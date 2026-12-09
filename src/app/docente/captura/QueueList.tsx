"use client";

import { useState } from "react";

import { Eyebrow, Record } from "@/components/ui";
import type { QueuedCapture } from "@/lib/capture/queue";

/**
 * "Por enviar" (E2-02): what is still on this phone and why. Waiting for signal, sending,
 * or refused with the reason in plain words. A refused item can be retried or discarded
 * (discard asks twice: a recording cannot be recovered).
 */
export function QueueList({
  items,
  others,
  online,
  onRetry,
  onDiscard,
  timeOf,
  copyFor,
}: {
  items: QueuedCapture[];
  others: number;
  online: boolean;
  onRetry(id: string): void | Promise<void>;
  onDiscard(id: string): void | Promise<void>;
  timeOf(iso: string): string;
  copyFor(code: string): string;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  if (items.length === 0 && others === 0 && online) return null;

  return (
    <section aria-labelledby="queue-label" className="flex flex-col gap-3 px-6 pt-8">
      <Eyebrow as="h2" tone="on-night">
        <span id="queue-label">
          {items.length === 0 ? "Conexión" : `Por enviar · ${items.length}`}
        </span>
      </Eyebrow>
      {!online ? (
        <p className="m-0 text-14 text-gs-tint" data-testid="sin-senal">
          Sin señal. Lo que grabe queda en este teléfono y se envía solo al volver la conexión.
        </p>
      ) : null}
      {items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((item) => {
            const status =
              item.state === "fallido"
                ? copyFor(item.lastCode ?? "upload_failed")
                : item.state === "enviando"
                  ? "Enviando"
                  : online
                    ? item.attempts > 0
                      ? "No se pudo enviar. Lo intentaremos de nuevo solo."
                      : "En cola"
                    : "Esperando señal";
            return (
              <li
                key={item.clientId}
                data-testid="queue-item"
                data-state={item.state}
                className="flex flex-col gap-1 border-t border-night-soft py-3"
              >
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">{item.studentName}</span>
                  <Record tone="on-night">Grabado {timeOf(item.recordedAt)}</Record>
                </div>
                <p
                  className={
                    item.state === "fallido"
                      ? "m-0 text-14 text-gs-tint"
                      : "m-0 text-14 text-on-night-muted"
                  }
                >
                  {status}
                </p>
                {item.state === "fallido" ? (
                  <div className="flex flex-wrap gap-x-6">
                    <button
                      type="button"
                      onClick={() => void onRetry(item.clientId)}
                      className="min-h-[44px] text-14 font-medium underline underline-offset-4"
                    >
                      Reintentar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirming === item.clientId) {
                          setConfirming(null);
                          void onDiscard(item.clientId);
                        } else setConfirming(item.clientId);
                      }}
                      className="min-h-[44px] text-14 font-medium underline underline-offset-4"
                    >
                      {confirming === item.clientId
                        ? "Toque de nuevo para descartarla"
                        : "Descartar"}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {others > 0 ? (
        <p className="m-0 text-14 text-on-night-muted">
          {others === 1
            ? "Una grabación de otra cuenta espera en este teléfono. Se envía cuando esa persona entre."
            : `${others} grabaciones de otras cuentas esperan en este teléfono. Se envían cuando esas personas entren.`}
        </p>
      ) : null}
    </section>
  );
}
