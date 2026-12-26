import { notFound, redirect } from "next/navigation";

import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EditorForm } from "@/components/silabos/forms";
import { FlagBlock, TextLink, cn } from "@/components/ui";
import { bimesterName, isBimester } from "@/lib/academics/bimesters";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";
import { courseId, courseSlug, gradeWords } from "@/lib/syllabus/model";
import { loadCourse } from "@/lib/syllabus/store";

export const metadata = { title: "Escribir el sílabo" };

/** SW-08 · writing one bimester. Only its teacher, and only while it is a draft. */
export default async function EditPage({
  params,
  searchParams,
}: {
  params: Promise<{ curso: string }>;
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const actor = await requireStaff(AREA_ROLES.silabos);
  const id = courseId((await params).curso);
  const detail = id ? await loadCourse(actor, id, (await requestClock()).now()) : null;
  if (!detail?.course.writes) notFound();
  const { course } = detail;
  const asked = Number((await searchParams).b);
  const b = isBimester(asked) ? asked : detail.now.bimester;
  const slug = courseSlug(course.id);
  const draft = detail.making[b];
  if (draft?.state !== "borrador") redirect(`/silabos/${slug}?b=${b}`);
  return (
    <main className={cn("flex max-w-[1040px] flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="silabo"
        eyebrow={`${course.name} · ${gradeWords(course.stage, course.grade)}`}
        title={bimesterName(b)}
        lead="Una idea por línea. Nadie más lo lee hasta que lo envíe, salvo coordinación y dirección. No escriba datos de estudiantes."
      >
        <TextLink
          href={`/silabos/${slug}?b=${b}`}
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Volver al sílabo
        </TextLink>
      </StaffPageHead>
      {draft.returnNote ? (
        <FlagBlock title={`${draft.returnedBy ?? "Coordinación"} lo devolvió con una nota`}>
          {draft.returnNote}
        </FlagBlock>
      ) : null}
      <EditorForm
        key={draft.id}
        course={slug}
        bimester={b}
        units={draft.units}
        leftover={draft.leftover}
      />
    </main>
  );
}
