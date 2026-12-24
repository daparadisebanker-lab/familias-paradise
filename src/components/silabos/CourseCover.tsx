import Link from "next/link";
import type { ReactNode } from "react";

import { StageScope } from "@/components/stage";
import { cn } from "@/components/ui";
import { ArrowCircle } from "@/components/vivo";
import { bimesterName, BIMESTER_ROMAN } from "@/lib/academics/bimesters";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { courseSlug, gradeWords, STATE_LABEL, type BimesterState } from "@/lib/syllabus/model";
import { stateOf, type CourseCard } from "@/lib/syllabus/store";

import { SubjectIcon, SubjectPattern } from "./SubjectArt";

/** A bimester's state by shape: dashed nothing, outline draft, half in review, full published. */
export function StateSquare({ state, className }: { state: BimesterState; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-state={state}
      className={cn(
        "relative block size-3 shrink-0 overflow-hidden rounded-mark border border-current",
        state === "vacio" && "border-dashed",
        state === "publicado" && "bg-current",
        className,
      )}
    >
      {state === "en_revision" ? (
        <span className="absolute inset-x-0 bottom-0 block h-1/2 bg-current" />
      ) : null}
    </span>
  );
}

/** A course in the list: its pattern, its icon, its sentence and its four bimesters. */
export function CourseTile({ course: c }: { course: CourseCard }) {
  return (
    <li className="relative flex min-w-0 flex-col overflow-hidden rounded-panel surface-paper focus-within:outline-2 focus-within:outline-offset-2">
      <div className="relative h-[96px] bg-ground text-night">
        <div className="absolute inset-0 overflow-hidden">
          <SubjectPattern area={c.key} className="opacity-25" />
        </div>
        <span className="absolute bottom-0 left-4 flex size-[56px] translate-y-1/2 items-center justify-center rounded-block surface-night text-on-night">
          <SubjectIcon area={c.key} size={28} />
        </span>
        <ArrowCircle className="absolute top-3 right-3" />
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 pt-12 pb-4">
        <h3 className="m-0 font-voice text-24 leading-[1.1] font-semibold [overflow-wrap:anywhere]">
          <Link
            href={`/silabos/${courseSlug(c.id)}`}
            prefetch={false}
            data-course={c.id}
            className="text-night no-underline outline-none after:absolute after:inset-0"
          >
            {c.name}
            <span className="sr-only">, {gradeWords(c.stage, c.grade)}</span>
          </Link>
        </h3>
        {c.voice ? (
          <p className="m-0 flex-1 text-14 leading-[1.45]">{c.voice}</p>
        ) : (
          <p className="m-0 flex-1 text-14 leading-[1.45] text-muted">
            {c.writes ? "Escriba la frase que presenta su curso." : "Todavía sin presentación."}
          </p>
        )}
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0" data-course-states>
          {c.bimesters.map((b) => (
            <li key={b.bimester} className="flex items-center gap-2 text-12 font-medium">
              <StateSquare state={stateOf(b)} />
              <span aria-hidden="true">{BIMESTER_ROMAN[b.bimester]}</span>
              <span className="sr-only">
                {bimesterName(b.bimester)}: {STATE_LABEL[stateOf(b)]}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

/** The cover of a course's own page: the stage gives the field, the course its pattern. */
export function CourseCover({ course: c, children }: { course: CourseCard; children?: ReactNode }) {
  return (
    <StageScope stage={c.stage} variant="personal">
      <header className="fp-threshold relative overflow-hidden" data-course-cover={c.id}>
        <SubjectPattern
          area={c.key}
          className="[mask-image:linear-gradient(to_left,black_20%,transparent_80%)] opacity-10 tablet:opacity-20"
        />
        <div className="relative flex max-w-[760px] flex-col gap-4 px-4 py-8 tablet:px-8 lg:py-12">
          <div className="flex items-center gap-3">
            <SubjectIcon area={c.key} size={40} />
            <p className="m-0 type-record text-12">
              {STAGE_LABEL[c.stage]} · {gradeWords(c.stage, c.grade)}
            </p>
          </div>
          <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] lg:text-76">
            {c.name}
          </h1>
          {c.voice ? (
            <p className="m-0 max-w-[36ch] font-voice text-24 leading-[1.2] italic">{c.voice}</p>
          ) : null}
          {children}
        </div>
      </header>
    </StageScope>
  );
}
