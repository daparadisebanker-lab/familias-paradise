import Link from "next/link";

import { bimesterName } from "@/lib/academics/bimesters";
import type { StaffActor } from "@/lib/auth/guards";
import { courseSlug } from "@/lib/syllabus/model";
import { loadUnitsNow } from "@/lib/syllabus/store";

import { SubjectIcon } from "./SubjectArt";

/** What the section works on this week, from its published syllabi: a moment comes from here. */
export async function UnitsNow({
  actor,
  sectionId,
  now,
}: {
  actor: StaffActor;
  sectionId: string;
  now: Date;
}) {
  const { bimester, units } = await loadUnitsNow(actor, sectionId, now);
  if (units.length === 0) return null;
  return (
    <section
      aria-labelledby="unidades"
      className="flex flex-col gap-3"
      data-units-now
      data-live-kinds="silabo"
    >
      <h2 id="unidades" className="m-0 text-16 font-semibold">
        Lo que trabajan esta semana
      </h2>
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 tablet:grid-cols-2 xl:grid-cols-4">
        {units.map((u) => (
          <li key={`${u.subjectId}:${u.title}`} className="flex min-w-0">
            <Link
              href={`/silabos/${courseSlug(u.subjectId)}?b=${bimester}`}
              prefetch={false}
              className="flex w-full min-w-0 flex-col gap-3 rounded-block surface-paper p-4 text-night no-underline"
            >
              <span className="flex items-center gap-2 text-14">
                <SubjectIcon area={u.key} size={20} />
                {u.course}
              </span>
              <span className="font-voice text-20 leading-[1.15] font-semibold">{u.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="m-0 text-14 text-muted">Del sílabo publicado, {bimesterName(bimester)}.</p>
    </section>
  );
}
