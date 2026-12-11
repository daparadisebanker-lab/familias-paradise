import type { ReactNode } from "react";

import { WorldSheet } from "@/components/espacios";
import { LiveArea } from "@/components/live/LiveArea";
import { StageLogo, StageScope, StageStep } from "@/components/stage";
import { SkipLink, TopBar } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";

import { StudentNav } from "./StudentNav";

/**
 * Students sign in only in Global Secondary (E9-04), so the student lives in that stage's
 * world: the host's top bar (wordmark and «Estudiante»), then the night field of Global
 * Secondary with the five places as its tiles, and each page on the world's reading sheet.
 * Everything stays inside the one StageScope element; nothing is set on <html> or <body>.
 * The pages read everything as the student (withActor); the layout only guards the area.
 */
export default async function StudentLayout({ children }: { children: ReactNode }) {
  const actor = await requireStudent();
  return (
    <div className="flex min-h-dvh flex-col bg-ground text-night" data-student-area>
      <SkipLink />
      <div
        className="mx-auto w-full max-w-(--container-page) px-6 tablet:px-8 lg:px-12"
        data-host-bar
        data-print="hide"
      >
        <TopBar right="Estudiante" className="px-0" />
      </div>
      <StageScope
        stage="global_secondary"
        variant="familia"
        data-world-root
        data-world-place="estudiante"
        className="flex flex-1 flex-col"
      >
        <div className="fp-threshold" data-print="hide">
          <div className="mx-auto flex w-full max-w-(--container-page) flex-col gap-4 px-6 pt-4 pb-6 tablet:px-8 lg:px-12 lg:pt-6">
            <div className="flex items-center justify-between gap-4">
              <p className="m-0 font-mono text-12 leading-[1.4] font-medium tracking-[0.08em] uppercase">
                Global Secondary · Su espacio
              </p>
              <span className="fp-plate flex shrink-0 items-center justify-center rounded-block p-[6px]">
                <StageLogo stage="global_secondary" height={40} />
              </span>
            </div>
            <StudentNav mapaLabel="Mi Mapa" />
          </div>
          <div className="relative h-(--world-step-h)">
            <StageStep />
          </div>
        </div>
        <WorldSheet className="flex-1">
          <div id="contenido" tabIndex={-1} className="flex flex-1 flex-col outline-none">
            <LiveArea actor={actor} statusClassName="">
              {children}
            </LiveArea>
          </div>
        </WorldSheet>
        <div className="h-8 lg:h-16" aria-hidden="true" />
      </StageScope>
    </div>
  );
}
