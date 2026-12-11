import type { ReactNode } from "react";

import { StaffFrame } from "@/components/stage";
import type { StageIconName } from "@/components/stage/icons/StageIcon";
import { cn } from "@/components/ui";
import type { Stage } from "@/lib/domain/enums";
import { formatSection } from "@/lib/format";

import { FrameFoot } from "./parts";

/** How the person stands in the section, for the frame's mono line. */
export function sectionRoleWord(role: "tutor" | "delegate" | "teacher" | null | undefined): string {
  return role === "tutor"
    ? "Su tutoría"
    : role === "delegate"
      ? "Por delegación esta semana"
      : role === "teacher"
        ? "Usted enseña aquí"
        : "Su sección";
}

/**
 * The section a teacher works in, framed by its stage (DESIGN_GUIDE «Portal docente»,
 * «El marco»): `StaffFrame` (one `StageScope variant="personal"`: the 8 px band, the header
 * field with the section, the stage logo small, the week's counts with the stage's icons, the
 * stepped corner), then the work on the host's ground, closed by a 2 px band. One frame per
 * section, never one per page; the shell, bar and navigation stay outside it.
 */
export function SectionFrame({
  stage,
  section,
  role,
  detail,
  counts,
  children,
  className,
  bodyClassName,
}: {
  stage: Stage;
  /** The section's stored name («4.º B»). */
  section: string;
  role?: "tutor" | "delegate" | "teacher" | null;
  /** More of the mono line («Semana 13 · Jue 27 may»). */
  detail?: string;
  counts?: { icon: StageIconName; text: string }[];
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <StaffFrame
      stage={stage}
      section={formatSection(section)}
      role={[sectionRoleWord(role), detail].filter(Boolean).join(" · ")}
      counts={counts}
      className={cn("min-w-0", className)}
    >
      <div data-frame-body className={cn("flex min-w-0 flex-col gap-12 pt-8 pb-12", bodyClassName)}>
        {children}
      </div>
      <FrameFoot />
    </StaffFrame>
  );
}
