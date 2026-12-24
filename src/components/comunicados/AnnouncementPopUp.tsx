"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { buttonClassName } from "@/components/ui/button-styles";
import type { Announcement } from "@/lib/announcements/model";

import { AnnouncementCard } from "./AnnouncementCard";

/**
 * SW-03 · the school's announcement over Inicio: a native modal dialog (focus stays inside,
 * Esc closes it). One per visit: closing it records that this guardian saw it, and the next
 * one waits for the next visit. It stays readable in Comunicación. When leadership approves
 * one while the page is open, the live refresh brings it here.
 */
export function AnnouncementPopUp({
  announcement,
  seen,
}: {
  announcement: Announcement | null;
  seen: (id: string) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const show = announcement && (closed === null || closed === announcement.id);
  const id = show ? announcement.id : null;

  useEffect(() => {
    const el = dialog.current;
    if (id && id !== closed && el && !el.open) el.showModal();
  }, [id, closed]);

  if (!show || closed === announcement.id) return null;
  const done = () => {
    setClosed(announcement.id);
    // Not recorded (no signal): it simply shows again on the next visit.
    seen(announcement.id).catch(() => undefined);
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby="comunicado-titulo"
      data-announcement={announcement.id}
      onClose={done}
      className="m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-[480px] overflow-y-auto rounded-panel border-0 bg-transparent p-0 surface-sheet backdrop:bg-night/40 backdrop:backdrop-blur-lg"
    >
      <AnnouncementCard a={announcement} titleId="comunicado-titulo" as="h2" opens>
        <div className="flex flex-col gap-2 pt-2">
          {announcement.actionHref && announcement.actionLabel ? (
            <Link
              href={announcement.actionHref}
              prefetch={false}
              onClick={() => dialog.current?.close()}
              className={
                announcement.kind === "invitacion"
                  ? "inline-flex min-h-[56px] items-center justify-center rounded-pill bg-ground px-6 text-16 font-semibold text-night no-underline transition-state hover:bg-paper focus-visible:outline-on-night"
                  : buttonClassName("primary")
              }
            >
              {announcement.actionLabel}
            </Link>
          ) : null}
          <Button
            variant={announcement.actionHref ? "text" : "primary"}
            className={
              announcement.kind === "invitacion"
                ? announcement.actionHref
                  ? "text-on-night focus-visible:outline-on-night"
                  : "bg-ground text-night hover:bg-paper"
                : undefined
            }
            onClick={() => dialog.current?.close()}
          >
            Entendido
          </Button>
        </div>
      </AnnouncementCard>
    </dialog>
  );
}
