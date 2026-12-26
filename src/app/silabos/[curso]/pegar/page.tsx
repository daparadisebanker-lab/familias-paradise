import { notFound } from "next/navigation";

import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { PasteForm } from "@/components/silabos/forms";
import { TextLink, cn } from "@/components/ui";
import { BIMESTERS, isBimester } from "@/lib/academics/bimesters";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { requestClock } from "@/lib/request-clock";
import { courseId, courseSlug, gradeWords } from "@/lib/syllabus/model";
import { loadCourse } from "@/lib/syllabus/store";

export const metadata = { title: "Pegar un sílabo" };

/** SW-08 · a syllabus that already exists as text, sorted by fixed rules while it is pasted. */
export default async function PastePage({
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
  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="silabo"
        eyebrow={`${course.name} · ${gradeWords(course.stage, course.grade)}`}
        title="Pegue su sílabo y el sistema lo ordena."
        lead="No cambia ni agrega palabras. Lo que no encuentre queda vacío y marcado, para que usted lo complete."
      >
        <TextLink
          href={`/silabos/${slug}?b=${b}`}
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Volver al sílabo
        </TextLink>
      </StaffPageHead>
      <PasteForm
        course={slug}
        bimester={b}
        drafts={BIMESTERS.filter((n) => detail.making[n]?.state === "borrador")}
      />
    </main>
  );
}
