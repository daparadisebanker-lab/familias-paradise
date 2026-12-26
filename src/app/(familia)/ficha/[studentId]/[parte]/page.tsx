import { notFound } from "next/navigation";
import { z } from "zod";

import { PartForm } from "@/components/perfil/forms";
import { BackArrow, Eyebrow, Page, TextLink } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { isFamilyPart, PART_READERS, PART_TITLE } from "@/lib/profile/model";
import { current, loadFamilyFile, ofPart, proposed } from "@/lib/profile/store";

export const metadata = { title: "Corregir la ficha" };

/** One part at a time, filled with what the school has now. */
export default async function FamilyPartPage({
  params,
}: {
  params: Promise<{ studentId: string; parte: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const { studentId, parte } = await params;
  const id = z.uuid().safeParse(studentId);
  const file = id.success && isFamilyPart(parte) ? await loadFamilyFile(actor, id.data) : null;
  if (!file || !isFamilyPart(parte)) notFound();
  const household = parte === "identidad" ? 0 : file.household;
  const records = ofPart(file.records, parte, household);
  return (
    <Page width="page">
      <header className="flex h-[56px] items-center">
        <TextLink
          href={`/ficha/${file.student.id}`}
          className="flex min-h-[44px] items-center gap-2 text-[15px] no-underline hover:underline"
        >
          <BackArrow />
          La ficha de {file.student.firstName}
        </TextLink>
      </header>
      <main className="flex flex-1 flex-col gap-8 pt-6 pb-16 lg:pt-12">
        <div className="flex flex-col gap-4">
          <Eyebrow>{file.student.firstName}</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] lg:text-60">
            {PART_TITLE[parte]}
          </h1>
          <p className="m-0 max-w-[56ch] text-muted">
            {parte === "emergencia"
              ? "Las personas a quienes el colegio llama si algo pasa, en este orden. "
              : ""}
            {PART_READERS[parte]}
          </p>
        </div>
        <PartForm
          by="familia"
          part={parte}
          studentId={file.student.id}
          household={household}
          data={(proposed(records) ?? current(records))?.data ?? null}
          siblings={file.siblings}
        />
      </main>
    </Page>
  );
}
