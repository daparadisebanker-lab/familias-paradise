import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/components/ui/cn";
import {
  ASCEND_KIND_LABEL,
  ASCEND_ROUTE_LABEL,
  ASCEND_ROUTES,
  ASCEND_STAGE_GRADES,
  ASCEND_STAGE_LABEL,
  formatRecordDate,
  gradeWord,
} from "@/lib/ascend/model";
import type {
  AscendCell,
  AscendColumn,
  AscendMark,
  AscendPath as PathData,
  AscendRecord,
} from "@/lib/ascend/path";
import { numberWord } from "@/lib/format";

import { Knot } from "../marks";

/**
 * Paradise Ascend as one thread (VISUAL_VISION §2, in the family of the hilo, Steps and Mi
 * Mapa): the steps of the path through the five years of Global Secondary, a knot where
 * something was recorded, and from «Compara» on three equal lanes for the routes the
 * programme considers (Tacna, another city of Peru, abroad). A decision is a diamond on the
 * lane of its route, an open question a ring. The thread is solid where the student has
 * walked, dotted where the path is still to come, with the Hoy mark between.
 *
 * Vertical under 600 px of its own container (the figure is the list of steps and what was
 * recorded), horizontal from 600 px with the same words below it. Draws once (CSS only);
 * with reduced motion it is drawn from the first frame. Server component; no client code.
 */
export interface AscendPathProps {
  path: PathData;
  /** The student's first name, for the words («Decisión de Naomi»). */
  name: string;
  /** Who reads: the student themself (usted), their family, or their tutor. */
  audience: "estudiante" | "familia" | "docente";
  /** Accessible name of the steps list («El camino de Naomi en Paradise Ascend»). */
  label: string;
  /** Draw the thread once on load (default true). */
  animate?: boolean;
  /** Prefix of the anchors of each step (default "ascend-paso"). */
  anchor?: string;
  className?: string;
}

// Horizontal geometry (px): the trunk, then three lanes; a 112 px gutter names them.
const H = { trunk: 24, lane0: 64, laneGap: 32, height: 148, gutter: 112, colMin: 44 };
const laneY = (l: number) => H.lane0 + l * H.laneGap;
// Vertical gutter (px): the trunk, then the three lanes.
const V = { width: 80, trunk: 10, lane0: 36, laneGap: 16, markY: 22 };
const laneX = (l: number) => V.lane0 + l * V.laneGap;

const DRAW_MS = 720;
const pct = (x: number, cols: number) => `${((x / cols) * 100).toFixed(3)}%`;
const two = (n: number) => String(n).padStart(2, "0");

/** A decision: a diamond in the stage colour with a night edge. Decorative. */
export function DecisionMark({ size = 12 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="block shrink-0 rotate-45 rounded-[1px] border-[1.5px] border-night bg-stage"
      style={{ width: size - 2, height: size - 2 }}
    />
  );
}

/** An open question: a night ring. Decorative. */
export function QuestionMark({ size = 12 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="block shrink-0 rounded-full border-[1.5px] border-night bg-(--viz-bg)"
      style={{ width: size, height: size }}
    />
  );
}

function Mark({ mark }: { mark: AscendMark }) {
  if (mark === "decision") return <DecisionMark />;
  if (mark === "pregunta") return <QuestionMark />;
  return <Knot />;
}

function kindWord(r: AscendRecord, audience: AscendPathProps["audience"], name: string) {
  if (r.kind === "decision")
    return audience === "estudiante" ? "Su decisión" : `Decisión de ${name}`;
  if (r.kind === "pregunta")
    return audience === "estudiante" ? "Su pregunta abierta" : "Pregunta abierta";
  return ASCEND_KIND_LABEL[r.kind];
}

const STATE_WORD: Record<AscendColumn["state"], string> = {
  hecho: "Recorrido",
  siguiente: "Lo que sigue",
  por_venir: "Por venir",
};

/** «Tres registros» */
const recordCount = (n: number) =>
  n === 0 ? "Sin registros" : n === 1 ? "Un registro" : `${numberWord(n, true)} registros`;

/** The records of one step, oldest first: what, when, which route, and the sentence. */
function Records({
  records,
  audience,
  name,
}: {
  records: AscendRecord[];
  audience: AscendPathProps["audience"];
  name: string;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {records.map((r) => (
        <li key={r.id} className="flex gap-3">
          <span className="flex w-3 shrink-0 justify-center pt-1">
            <Mark
              mark={
                r.kind === "decision" ? "decision" : r.kind === "pregunta" ? "pregunta" : "knot"
              }
            />
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
              {kindWord(r, audience, name)} · {formatRecordDate(r.on)}
              {r.route ? ` · ${ASCEND_ROUTE_LABEL[r.route]}` : null}
            </span>
            <span
              className={cn(
                "text-[15px] leading-[1.45]",
                r.kind === "decision" && "font-voice text-20 leading-[1.25] font-semibold",
                r.kind === "pregunta" && "font-voice text-20 leading-[1.25] italic",
              )}
            >
              {r.note}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The words of one step: number, year, state, title; the records or what the step is. */
function StepWords({
  c,
  audience,
  name,
  id,
  title = "h4",
}: {
  c: AscendColumn;
  audience: AscendPathProps["audience"];
  name: string;
  id?: string;
  title?: "h3" | "h4";
}) {
  const T = title;
  return (
    <div
      id={id}
      className="flex min-w-0 scroll-mt-6 flex-col gap-2 target:bg-(--viz-hover)"
      data-state={c.state}
    >
      <span
        className={cn(
          "font-mono text-11 leading-[16px] tracking-[0.06em] uppercase",
          c.state === "siguiente" ? "font-medium text-night" : "text-muted",
        )}
      >
        {two(c.step.position)} · {gradeWord(c.step.grade)} · {STATE_WORD[c.state]}
      </span>
      <T
        className={cn(
          "m-0 font-voice text-20 leading-[1.2] font-semibold",
          c.state === "por_venir" && c.records.length === 0 && "text-muted",
        )}
      >
        {c.step.title}
      </T>
      {c.records.length > 0 ? (
        <Records records={c.records} audience={audience} name={name} />
      ) : (
        <p className="m-0 text-14 leading-[1.45] text-muted">
          {c.state === "hecho" ? "Sin registros en este paso. " : null}
          {c.step.description}
        </p>
      )}
    </div>
  );
}

function cellName(c: AscendColumn) {
  const routes = ASCEND_ROUTES.filter((r) => c.lanes[r].records.length > 0).map(
    (r) => ASCEND_ROUTE_LABEL[r],
  );
  return [
    `Paso ${c.step.position}`,
    c.step.title,
    gradeWord(c.step.grade),
    recordCount(c.records.length),
    ...(routes.length ? [`Rutas: ${routes.join(", ")}`] : []),
    STATE_WORD[c.state],
  ].join(" · ");
}

/** Marks of one cell, side by side around the column's centre. */
function CellMarks({
  cell,
  x,
  y,
  delay,
}: {
  cell: AscendCell;
  x: string;
  y: number;
  delay: number;
}) {
  const n = cell.marks.length;
  return cell.marks.map((m, k) => (
    <span
      key={m}
      aria-hidden="true"
      className="fp-appear absolute"
      style={
        {
          left: `calc(${x} + ${(k - (n - 1) / 2) * 15}px)`,
          top: y,
          translate: "-50% -50%",
          "--d": `${delay}ms`,
        } as CSSProperties
      }
    >
      <Mark mark={m} />
    </span>
  ));
}

function Horizontal({ path, anchor }: { path: PathData; anchor: string }) {
  const cols = Math.max(1, path.columns.length);
  const hoy = path.walked + 1; // the boundary after the last walked column
  const xHoy = pct(hoy, cols);
  const delayAt = (x: number) => Math.round((DRAW_MS * x) / cols);
  const fork = path.fork;
  const lanes = fork >= 0;
  const solidTo = Math.max(0, hoy);

  return (
    <div className="overflow-x-auto overscroll-x-contain">
      <div
        className="grid"
        style={{
          gridTemplateColumns: `${H.gutter}px minmax(0, 1fr)`,
          minWidth: H.gutter + cols * H.colMin,
        }}
      >
        {/* The lanes' names. */}
        <div aria-hidden="true" className="relative" style={{ height: H.height }}>
          <span
            className="absolute right-3 -translate-y-1/2 text-right font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase"
            style={{ top: H.trunk }}
          >
            Camino
          </span>
          {lanes
            ? ASCEND_ROUTES.map((r, l) => (
                <span
                  key={r}
                  className="absolute right-3 max-w-[96px] -translate-y-1/2 text-right font-mono text-11 leading-[14px] tracking-[0.06em] text-muted uppercase"
                  style={{ top: laneY(l) }}
                >
                  {ASCEND_ROUTE_LABEL[r]}
                </span>
              ))
            : null}
        </div>

        <div className="relative" style={{ height: H.height }}>
          <svg
            aria-hidden="true"
            focusable="false"
            className="absolute inset-0 block h-full w-full overflow-visible"
          >
            {/* The routes: three equal lanes from the fork, solid until Hoy, dotted after. */}
            {lanes
              ? ASCEND_ROUTES.map((r, l) => {
                  const start = fork + 0.3;
                  const walkedEnd = Math.max(start, hoy);
                  return (
                    <g key={r}>
                      <line
                        x1={pct(fork, cols)}
                        x2={pct(start, cols)}
                        y1={H.trunk}
                        y2={laneY(l) + 0.5}
                        className={cn("fp-appear", hoy > fork ? "stroke-muted" : "stroke-line")}
                        strokeWidth={1}
                        style={{ "--d": `${delayAt(fork)}ms` } as CSSProperties}
                      />
                      {hoy > start ? (
                        <line
                          x1={pct(start, cols)}
                          x2={pct(walkedEnd, cols)}
                          y1={laneY(l) + 0.5}
                          y2={laneY(l) + 0.5}
                          className="fp-appear stroke-muted"
                          strokeWidth={1}
                          style={{ "--d": `${delayAt(fork)}ms` } as CSSProperties}
                        />
                      ) : null}
                      {walkedEnd < cols ? (
                        <line
                          x1={pct(walkedEnd, cols)}
                          x2="100%"
                          y1={laneY(l) + 0.5}
                          y2={laneY(l) + 0.5}
                          className="fp-appear stroke-muted"
                          strokeWidth={1}
                          strokeDasharray="2 3"
                          style={{ "--d": `${delayAt(hoy)}ms` } as CSSProperties}
                        />
                      ) : null}
                    </g>
                  );
                })
              : null}
            {/* The trunk: walked (night, drawn once), then still to come (dotted). */}
            {solidTo > 0 ? (
              <line
                x1="0"
                x2={pct(solidTo, cols)}
                y1={H.trunk}
                y2={H.trunk}
                className="fp-draw stroke-night"
                strokeWidth={2}
                pathLength={1}
                style={{ "--d": "0ms", "--t": `${delayAt(solidTo)}ms` } as CSSProperties}
              />
            ) : null}
            {solidTo < cols ? (
              <line
                x1={pct(solidTo, cols)}
                x2="100%"
                y1={H.trunk + 0.5}
                y2={H.trunk + 0.5}
                className="fp-appear stroke-muted"
                strokeWidth={1}
                strokeDasharray="2 3"
                style={{ "--d": `${delayAt(solidTo)}ms` } as CSSProperties}
              />
            ) : null}
          </svg>

          {/* Hoy: between the last step walked and the next. */}
          <div
            aria-hidden="true"
            className="fp-appear absolute top-0 bottom-0 w-px bg-night"
            style={{ left: xHoy, "--d": `${delayAt(solidTo)}ms` } as CSSProperties}
          >
            <span
              className={cn(
                "absolute -top-1 font-mono text-11 leading-[16px] font-medium tracking-[0.06em] whitespace-nowrap text-night uppercase",
                hoy >= cols - 1 ? "right-2" : "left-2",
              )}
            >
              Hoy
            </span>
          </div>

          {/* Each step with records is a link to its words below (44 px wide or more). */}
          {path.columns.map((c) => {
            const x = pct(c.index + 0.5, cols);
            const delay = delayAt(c.index + 0.5);
            return (
              <div key={c.step.key}>
                {c.records.length > 0 ? (
                  <a
                    href={`#${anchor}-${c.step.key}`}
                    aria-label={cellName(c)}
                    className="absolute top-0 bottom-0 rounded-mark transition-state hover:bg-(--viz-hover) focus-visible:bg-(--viz-hover)"
                    style={{ left: pct(c.index, cols), width: pct(1, cols) }}
                  />
                ) : null}
                <CellMarks cell={c.trunk} x={x} y={H.trunk} delay={delay} />
                {ASCEND_ROUTES.map((r, l) => (
                  <CellMarks key={r} cell={c.lanes[r]} x={x} y={laneY(l)} delay={delay} />
                ))}
              </div>
            );
          })}
        </div>

        {/* Step numbers, then the stages and their years. */}
        <div aria-hidden="true" />
        <div aria-hidden="true" className="flex flex-col gap-2 pt-2">
          <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {path.columns.map((c) => (
              <span
                key={c.step.key}
                className={cn(
                  "text-center font-mono text-11 leading-[16px] tracking-[0.06em]",
                  c.state === "siguiente" ? "font-medium text-night" : "text-muted",
                )}
              >
                {two(c.step.position)}
              </span>
            ))}
          </div>
          <div
            className="grid gap-x-[2px]"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {path.stages.map((s) => (
              <span
                key={s.stage}
                className={cn(
                  "flex flex-col border-t px-1 pt-1 font-mono text-11 leading-[15px] tracking-[0.06em] uppercase",
                  s.state === "actual" ? "border-night text-night" : "border-line text-muted",
                )}
                style={{ gridColumn: `${s.from + 1} / ${s.to + 2}` }}
              >
                <span className={s.state === "actual" ? "font-medium" : undefined}>
                  {ASCEND_STAGE_GRADES[s.stage]}
                </span>
                <span>{ASCEND_STAGE_LABEL[s.stage]}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The words under the horizontal figure: each stage, its steps, what was recorded. */
function Words({
  path,
  audience,
  name,
  anchor,
  label,
}: {
  path: PathData;
  audience: AscendPathProps["audience"];
  name: string;
  anchor: string;
  label: string;
}) {
  return (
    <ol
      aria-label={label}
      className="m-0 grid list-none grid-cols-2 gap-x-8 gap-y-12 p-0 @min-[1000px]:grid-cols-4"
    >
      {path.stages.map((s) => (
        <li key={s.stage} className="flex min-w-0 flex-col gap-6 border-t border-night pt-3">
          <h3 className="m-0 font-mono text-11 leading-[16px] font-medium tracking-[0.1em] text-muted uppercase">
            {ASCEND_STAGE_GRADES[s.stage]} · {ASCEND_STAGE_LABEL[s.stage]}
          </h3>
          <ol className="m-0 flex list-none flex-col gap-6 p-0">
            {path.columns
              .filter((c) => c.step.stage === s.stage)
              .map((c) => (
                <li key={c.step.key}>
                  <StepWords c={c} audience={audience} name={name} id={`${anchor}-${c.step.key}`} />
                </li>
              ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/** One gutter cell of the vertical path. */
function Gutter({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="relative block self-stretch" style={{ width: V.width }}>
      <svg focusable="false" className="absolute inset-0 block h-full w-full overflow-visible">
        {children}
      </svg>
    </span>
  );
}

function VLine({
  x,
  y1 = "0",
  y2 = "100%",
  walked,
  thread = false,
  d,
}: {
  x: number;
  y1?: string | number;
  y2?: string | number;
  walked: boolean;
  thread?: boolean;
  d: number;
}) {
  if (thread && walked)
    return (
      <line
        x1={x}
        x2={x}
        y1={y1}
        y2={y2}
        className="fp-draw stroke-night"
        strokeWidth={2}
        pathLength={1}
        style={{ "--d": `${d}ms`, "--t": "80ms" } as CSSProperties}
      />
    );
  return (
    <line
      x1={x + 0.5}
      x2={x + 0.5}
      y1={y1}
      y2={y2}
      className="fp-appear stroke-muted"
      strokeWidth={1}
      strokeDasharray={walked ? undefined : "2 3"}
      style={{ "--d": `${d}ms` } as CSSProperties}
    />
  );
}

function Vertical({
  path,
  audience,
  name,
  label,
}: {
  path: PathData;
  audience: AscendPathProps["audience"];
  name: string;
  label: string;
}) {
  const n = Math.max(1, path.columns.length);
  const delay = (i: number) => Math.round((DRAW_MS * i) / n);
  const row = "grid grid-cols-[80px_minmax(0,1fr)] gap-x-2";
  const items: ReactNode[] = [];
  const lanesOn = (i: number) => path.fork >= 0 && i >= path.fork;

  path.columns.forEach((c, i) => {
    const walked = i <= path.walked;
    const stage = path.stages.find((s) => s.from === i);
    if (stage)
      items.push(
        <li key={`s-${stage.stage}`} className={cn(row, "min-h-[40px]")}>
          <Gutter>
            <VLine x={V.trunk} walked={i <= path.walked} thread d={delay(i)} />
            {lanesOn(i) && i !== path.fork
              ? ASCEND_ROUTES.map((r, l) => (
                  <VLine key={r} x={laneX(l)} walked={walked} d={delay(i)} />
                ))
              : null}
          </Gutter>
          <span
            className={cn(
              "flex items-end border-b pb-2 font-mono text-11 leading-[16px] tracking-[0.1em] uppercase",
              stage.state === "actual"
                ? "border-night font-medium text-night"
                : "border-line text-muted",
            )}
          >
            {ASCEND_STAGE_GRADES[stage.stage]} · {ASCEND_STAGE_LABEL[stage.stage]}
          </span>
        </li>,
      );
    if (i === path.fork)
      items.push(
        <li key="fork" className={cn(row, "min-h-[56px]")}>
          <Gutter>
            <VLine x={V.trunk} walked={walked} thread d={delay(i)} />
            {ASCEND_ROUTES.map((r, l) => (
              <line
                key={r}
                x1={V.trunk}
                y1="8"
                x2={laneX(l) + 0.5}
                y2="100%"
                className="fp-appear stroke-muted"
                strokeWidth={1}
                style={{ "--d": `${delay(i)}ms` } as CSSProperties}
              />
            ))}
          </Gutter>
          <span className="flex flex-col justify-center gap-1 py-2 text-14 leading-[1.4] text-muted">
            Desde aquí, tres rutas iguales, de izquierda a derecha:{" "}
            {ASCEND_ROUTES.map((r) => ASCEND_ROUTE_LABEL[r]).join(" · ")}.
          </span>
        </li>,
      );
    const marks: { mark: AscendMark; x: number; k: number }[] = [
      ...c.trunk.marks.map((m, k) => ({ mark: m, x: V.trunk, k })),
      ...ASCEND_ROUTES.flatMap((r, l) =>
        c.lanes[r].marks.map((m, k) => ({ mark: m, x: laneX(l), k })),
      ),
    ];
    items.push(
      <li key={c.step.key} className={cn(row, "relative")}>
        <Gutter>
          <VLine x={V.trunk} walked={walked} thread d={delay(i)} />
          {lanesOn(i)
            ? ASCEND_ROUTES.map((r, l) => (
                <VLine key={r} x={laneX(l)} walked={walked} d={delay(i)} />
              ))
            : null}
        </Gutter>
        <div className="pt-3 pb-6">
          <StepWords c={c} audience={audience} name={name} title="h3" />
        </div>
        {marks.map((m) => (
          <span
            key={`${m.x}-${m.mark}`}
            aria-hidden="true"
            className="fp-appear absolute"
            style={
              {
                left: m.x + 0.5,
                top: V.markY + m.k * 16,
                translate: "-50% -50%",
                "--d": `${delay(i)}ms`,
              } as CSSProperties
            }
          >
            <Mark mark={m.mark} />
          </span>
        ))}
      </li>,
    );
    if (i === path.walked && i < path.columns.length - 1)
      items.push(
        <li key="hoy" className={cn(row, "min-h-[32px]")}>
          <Gutter>
            <VLine x={V.trunk} walked={false} d={delay(i)} />
            {lanesOn(i + 1)
              ? ASCEND_ROUTES.map((r, l) => (
                  <VLine key={r} x={laneX(l)} walked={false} d={delay(i)} />
                ))
              : null}
            <line x1="0" x2={V.width} y1="50%" y2="50%" className="stroke-night" strokeWidth={1} />
          </Gutter>
          <span className="flex items-center font-mono text-11 leading-[16px] font-medium tracking-[0.06em] text-night uppercase">
            Hoy
          </span>
        </li>,
      );
  });
  if (path.walked < 0)
    items.unshift(
      <li key="hoy" className={cn(row, "min-h-[32px]")}>
        <Gutter>
          <line x1="0" x2={V.width} y1="50%" y2="50%" className="stroke-night" strokeWidth={1} />
        </Gutter>
        <span className="flex items-center font-mono text-11 leading-[16px] font-medium tracking-[0.06em] text-night uppercase">
          Hoy
        </span>
      </li>,
    );
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-col p-0">
      {items}
    </ol>
  );
}

export function AscendPath({
  path,
  name,
  audience,
  label,
  animate = true,
  anchor = "ascend-paso",
  className,
}: AscendPathProps) {
  return (
    <div className={cn("@container min-w-0", className)} data-draw={animate || undefined}>
      <div className="hidden flex-col gap-12 @min-[600px]:flex">
        <Horizontal path={path} anchor={anchor} />
        <Words path={path} audience={audience} name={name} anchor={anchor} label={label} />
      </div>
      <div className="@min-[600px]:hidden">
        <Vertical path={path} audience={audience} name={name} label={label} />
      </div>
    </div>
  );
}

/** The marks of the path, explained (only what the figure draws). */
export function AscendLegend({ path, className }: { path: PathData; className?: string }) {
  const has = (m: AscendMark) =>
    path.columns.some(
      (c) => c.trunk.marks.includes(m) || ASCEND_ROUTES.some((r) => c.lanes[r].marks.includes(m)),
    );
  const item =
    "flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase";
  const line = (cls: string, w: number, dash?: string) => (
    <svg aria-hidden="true" focusable="false" width="24" height="12" className="block shrink-0">
      <line x1="0" y1="6" x2="24" y2="6" className={cls} strokeWidth={w} strokeDasharray={dash} />
    </svg>
  );
  return (
    <ul
      aria-label="Leyenda"
      className={cn("m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0", className)}
    >
      <li className={item}>
        {line("stroke-night", 2)}
        Lo recorrido
      </li>
      <li className={item}>
        {line("stroke-muted", 1, "2 3")}
        Por venir
      </li>
      <li className={item}>
        <span className="flex w-6 justify-center">
          <Knot />
        </span>
        Algo registrado
      </li>
      {has("decision") ? (
        <li className={item}>
          <span className="flex w-6 justify-center">
            <DecisionMark />
          </span>
          Una decisión
        </li>
      ) : null}
      {has("pregunta") ? (
        <li className={item}>
          <span className="flex w-6 justify-center">
            <QuestionMark />
          </span>
          Una pregunta abierta
        </li>
      ) : null}
      {path.fork >= 0 ? (
        <li className={item}>
          {line("stroke-muted", 1)}
          Una ruta · las tres valen igual
        </li>
      ) : null}
      <li className={item}>
        <span className="flex w-6 justify-center">
          <span aria-hidden="true" className="block h-3 w-px bg-night" />
        </span>
        Hoy
      </li>
    </ul>
  );
}
