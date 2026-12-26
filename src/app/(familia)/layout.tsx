import type { ReactNode } from "react";

import { DemoBar } from "@/components/live/DemoBar";
import { LiveArea, liveViewOfRequest } from "@/components/live/LiveArea";
import { requireConsentedGuardian } from "@/lib/consent/guard";

import { FamilyNav } from "./_components/FamilyNav";

/**
 * Family area: a signed-in guardian who has completed the consent step (E1-07). Every page
 * and action here also calls requireConsentedGuardian() itself (layouts are cached).
 *
 * Every page here stays current without a reload (LiveArea, v2 §6): «Recién actualizado ·
 * 10:42 a. m.» at the top of the column, and a brief mark on what changed. In the live demo
 * (demo mode only) the Familia view also gets the demo bar above the page.
 */
export default async function FamilyLayout({ children }: { children: ReactNode }) {
  const actor = await requireConsentedGuardian();
  const view = await liveViewOfRequest();
  return (
    <>
      {view === "familia" ? <DemoBar view={view} actor={actor} /> : null}
      <LiveArea
        actor={actor}
        statusClassName="mx-auto box-content max-w-(--container-column) bg-ground px-6 tablet:px-8"
      >
        {children}
      </LiveArea>
      <FamilyNav />
    </>
  );
}
