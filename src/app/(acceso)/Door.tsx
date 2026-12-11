import type { ReactNode } from "react";

import { Page, PageFooter, TopBar } from "@/components/ui";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import type { SchoolPhoto as Photo } from "@/content/photos";

/**
 * The doors into the product (/entrar, /e/[token], /clase, /offline) at every width. A phone
 * gets one column, as before. From 600 px the closed window, the product's signature, heads
 * the page; from 1024 px it stands on the left at full height and the one thing to do sits
 * beside it, so a desk or a projector does not show a stretched phone column.
 *
 * With `photo`, the window is open onto the school: a photo of the campus (a place, no
 * students) behind the cream mullion cross, captioned «Foto del colegio». Without it the
 * shutters stay closed: the link page, whose window opens on the press, and /offline, which
 * the service worker serves alone (nothing else is cached, so a photo would not load).
 */
export function Door({
  left,
  right,
  stage,
  window = "wide",
  record,
  note,
  photo,
  children,
}: {
  /** TopBar left (the imagotype on the family doors). */
  left?: ReactNode;
  /** TopBar right, in mono ("Familias", "Estudiantes"). */
  right?: ReactNode;
  stage?: "early-years" | "global-primary" | "global-secondary";
  /** `always`: the closed window shows on a phone too (the link page); `wide`: from 600 px. */
  window?: "always" | "wide";
  record?: ReactNode;
  note?: ReactNode;
  /** A campus photo for the window (from 600 px, like the closed window). */
  photo?: Photo;
  children: ReactNode;
}) {
  return (
    <Page stage={stage}>
      <TopBar left={left} right={right} className="px-0" />
      <main className="grid flex-1 grid-cols-1 content-start gap-8 pt-8 lg:grid-cols-2 lg:content-center lg:gap-16 lg:py-16">
        <div className={window === "always" ? "block" : "hidden tablet:block"}>
          {photo ? <OpenWindow photo={photo} /> : <ClosedWindow />}
        </div>
        <div className="flex min-w-0 flex-col gap-8 tablet:max-w-[520px] lg:py-8">{children}</div>
      </main>
      {record || note ? (
        <div className="[&>footer]:px-0 lg:[&>footer]:pt-0">
          <PageFooter record={record} note={note} />
        </div>
      ) : null}
    </Page>
  );
}

/** Two night shutters, closed, with the cream mullion cross. Static: it opens on the window page. */
export function ClosedWindow() {
  return (
    <div
      aria-hidden="true"
      className="relative h-[192px] w-full bg-night tablet:h-[240px] lg:h-[min(480px,60dvh)]"
    >
      <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-ground" />
      <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-ground" />
    </div>
  );
}

/** The window open onto the school: a campus photo behind the mullion cross, at the same size. */
function OpenWindow({ photo }: { photo: Photo }) {
  return (
    <SchoolPhoto
      photo={photo}
      ratio="fill"
      sizes="(min-width: 1024px) min(50vw, 600px), 100vw"
      frameClassName="h-[192px] rounded-none tablet:h-[240px] lg:h-[min(480px,60dvh)]"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-ground"
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-ground"
      />
    </SchoolPhoto>
  );
}
