import { Eyebrow, Page, Record } from "@/components/ui";
import { liveStudent, readLiveStateForDev, viewLinkFor } from "@/lib/demo/live";

import { requireDemo } from "../../guard";

export const metadata = { title: "Vista Familia en el teléfono" };
export const dynamic = "force-dynamic";

/**
 * What the QR code on /dev/en-vivo opens on a phone: one button to the Familia view of the
 * demo's student, through a link signed now (the QR itself carries no session or token).
 */
export default async function PhoneEntry() {
  requireDemo();
  const student = liveStudent((await readLiveStateForDev())?.studentId);
  const href = student ? await viewLinkFor("familia", student, "/") : null;
  return (
    <Page width="column">
      <main className="flex flex-1 flex-col justify-center gap-8 py-12">
        <div className="flex flex-col gap-3">
          <Eyebrow as="h1">Modo demo · datos ficticios</Eyebrow>
          <p className="m-0 font-voice text-38 leading-[1.05] font-semibold tracking-[-0.02em]">
            {student
              ? `La vista Familia de ${student.firstName}, en este teléfono.`
              : "Todavía no hay un estudiante elegido."}
          </p>
        </div>
        {href && student ? (
          <div className="flex flex-col gap-2">
            {/* A plain link: the target is a route that signs this phone in, not a page. */}
            <a
              href={href}
              className="flex min-h-[56px] w-full items-center justify-center rounded-pill bg-night px-8 text-center text-16 leading-none font-semibold text-on-night no-underline transition-state hover:bg-night-soft active:bg-night-soft"
            >
              Abrir vista Familia
            </a>
            <Record>{student.guardian.name}</Record>
          </div>
        ) : (
          <p className="m-0 text-muted">Elija uno en la computadora y vuelva a escanear.</p>
        )}
      </main>
    </Page>
  );
}
