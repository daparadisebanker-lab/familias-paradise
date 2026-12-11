import type { ReactNode } from "react";

import { LiveArea } from "@/components/live/LiveArea";
import { Page, SkipLink, TopBar } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";

import { StudentNav } from "./StudentNav";

/**
 * Students sign in only in Global Secondary (E9-04), so the stage colour is fixed here.
 * The pages read everything as the student (withActor); the layout only guards the area.
 * The page runs 24 · 32 · 48 px margins up to 1200 px (VISUAL_VISION §5); the screens lay
 * out their own columns inside it.
 */
export default async function StudentLayout({ children }: { children: ReactNode }) {
  const actor = await requireStudent();
  return (
    <Page stage="global-secondary">
      <SkipLink />
      <TopBar right="Estudiante" className="px-0" />
      <StudentNav mapaLabel="Mi Mapa" />
      <div id="contenido" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <LiveArea actor={actor} statusClassName="">
          {children}
        </LiveArea>
      </div>
    </Page>
  );
}
