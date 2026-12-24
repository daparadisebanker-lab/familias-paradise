import "server-only";

import type { Bimester } from "@/lib/academics/bimesters";
import { loadStaffAnnouncements } from "@/lib/announcements/store";
import type { StaffActor } from "@/lib/auth/guards";
import { loadStaffConversations } from "@/lib/conversations/store";
import { loadCourses, stateOf, type CourseCard } from "@/lib/syllabus/store";
import { loadEditor, loadTimetableSections } from "@/lib/timetable/store";

/** What waits for a coordinator, from each module's own loader (so each keeps its own rules). */
export async function loadCoordinationHome(actor: StaffActor, now: Date) {
  const [syllabi, sections, talks, announcements] = await Promise.all([
    loadCourses(actor, now),
    loadTimetableSections(actor, now),
    loadStaffConversations(actor),
    loadStaffAnnouncements(actor),
  ]);
  const mine = syllabi.courses.filter((c) => c.reviews);
  const own = sections.filter((s) => s.edits);
  const timetables = await Promise.all(
    own.map(async (s) => ({
      ...s,
      clashes: s.draft ? (await loadEditor(actor, s)).clashes.length : 0,
    })),
  );
  const bimester: Bimester = syllabi.now.bimester;
  const missing = new Map<string, { stage: CourseCard["stage"]; grade: number; names: string[] }>();
  for (const c of mine) {
    const b = c.bimesters[bimester - 1]!;
    if (b.published || stateOf(b) === "en_revision") continue;
    const key = `${c.stage}-${c.grade}`;
    const g = missing.get(key) ?? { stage: c.stage, grade: c.grade, names: [] };
    g.names.push(c.name);
    missing.set(key, g);
  }
  return {
    bimester,
    syllabi: mine.flatMap((c) =>
      c.bimesters.filter((b) => b.making === "en_revision").map((b) => ({ c, b: b.bimester })),
    ),
    drafts: timetables.filter((t) => t.draft),
    /** Sections of their stages no family can read a timetable for yet. */
    without: timetables.filter((t) => !t.published && !t.draft),
    reviews: talks.filter((c) => c.open && c.review),
    waiting: talks.filter((c) => c.open && !c.review && c.waitingOn === "colegio"),
    returned: announcements.filter((a) => a.status === "borrador" && a.returnNote),
    missing: [...missing.entries()].map(([key, g]) => ({ key, ...g })),
  };
}
