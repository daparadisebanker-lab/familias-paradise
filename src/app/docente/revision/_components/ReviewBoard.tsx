"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { SectionFrame } from "@/components/docente/SectionFrame";
import type { StageIconName } from "@/components/stage/icons/StageIcon";
import { Button, cn } from "@/components/ui";
import { CHECK_LABEL, CHECK_SHORT, LIST_CHECKS } from "@/lib/review/checks";
import { bulkEligible } from "@/lib/review/rows";
import type { ReviewData, ReviewRow } from "@/lib/review/types";

import { approveBulkAction, approveOneAction, type ActionResult } from "../actions";

import { CheckCell, StateLabel } from "./parts";
import { WindowDetail, canApprove } from "./WindowDetail";

/** Stable across refreshes: a hard week started from an empty row gets a window id. */
const keyOf = (r: ReviewRow) => `${r.studentId}:${r.weekId}`;
/** From 768 px the list and the selected window sit side by side (tablet and desktop). */
const wide = () => window.matchMedia("(min-width: 768px)").matches;
const FOOTNOTE =
  "Nada llega a una familia sin su aprobación. Lo que no apruebe hoy no se envía: se queda para el lunes.";
const COLUMNS = "104px minmax(0,1fr) 40px 40px 40px 112px";

function momentLine(r: ReviewRow): { text: string; quiet: boolean } {
  if (r.state === "sin_momento") return { text: "Sin momento esta semana.", quiet: true };
  if (r.state === "ausente") return { text: "Ausente toda la semana.", quiet: true };
  if (r.state === "en_borrador") return { text: "El borrador se está preparando.", quiet: true };
  if (r.state === "descartada") return { text: "Descartada.", quiet: true };
  if (r.stageVariant === "dificil" && !r.moment)
    return { text: "Semana difícil. Sin borrador automático.", quiet: false };
  return { text: r.moment ?? "", quiet: false };
}

/**
 * The Friday review (V08 desktop, D02 phone). Desktop: rows on the left, the selected
 * window as the family will see it on the right, one primary action (approve the ones that
 * pass). Phone: the list, then one window per screen with approve and next in the thumb zone.
 */
export function ReviewBoard({
  data,
  header,
  intro,
  frame,
}: {
  data: ReviewData;
  /** The page's head, on the host. On a phone's detail screen it steps aside. */
  header: ReactNode;
  /** The week's figure, first inside the section's frame (hidden on a phone's detail). */
  intro?: ReactNode;
  /** The section's world around the work (SectionFrame), as plain data. */
  frame?: {
    detail?: string;
    counts?: { icon: StageIconName; text: string }[];
  };
}) {
  const rows = data.rows;
  const [selected, setSelected] = useState<string | null>(null);
  const [phoneDetail, setPhoneDetail] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<ActionResult | null>(null);
  // The bulk result takes the bulk button's place, so nothing above the list moves (CLS).
  const [bulkMessage, setBulkMessage] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const root = useRef<HTMLDivElement>(null);

  const eligible = useMemo(() => bulkEligible(rows), [rows]);
  // Open on what needs the tutor most: a flag, then a window to write, then one to approve.
  const firstToLook =
    rows.find((r) => r.state === "por_revisar" || r.state === "aprobar_de_nuevo") ??
    rows.find((r) => r.state === "la_escribe_usted") ??
    rows.find((r) => r.state === "lista") ??
    rows[0];
  const current = rows.find((r) => keyOf(r) === selected) ?? firstToLook ?? null;
  const index = current ? rows.indexOf(current) : -1;

  // Phone: the detail screen is part of the browser history, so Back returns to the list.
  useEffect(() => {
    const read = () => {
      const v = new URLSearchParams(window.location.search).get("v");
      if (v) {
        setSelected(v);
        setPhoneDetail(true);
      } else setPhoneDetail(false);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const select = useCallback((r: ReviewRow) => {
    setSelected(keyOf(r));
    setEditing(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("v")) {
      url.searchParams.set("v", keyOf(r));
      window.history.replaceState(null, "", url);
    }
  }, []);

  const openOnPhone = (r: ReviewRow) => {
    setSelected(keyOf(r));
    setEditing(false);
    const url = new URL(window.location.href);
    const had = url.searchParams.has("v");
    url.searchParams.set("v", keyOf(r));
    if (had) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    setPhoneDetail(true);
    if (!wide()) window.scrollTo({ top: 0 });
  };

  const back = () => {
    if (new URLSearchParams(window.location.search).has("v")) window.history.back();
    setPhoneDetail(false);
  };

  const next = index >= 0 && index < rows.length - 1 ? rows[index + 1]! : null;
  const goNext = next
    ? () => {
        if (phoneDetail) openOnPhone(next);
        else select(next);
      }
    : null;

  // Keyboard (desktop): arrows or j/k move, A approves the selected window, E edits it.
  // Listened on the board only, never the whole page (WCAG 2.1.4 character key shortcuts).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.closest("input, textarea, select, details, [role=region], [contenteditable=true]") ||
          t.isContentEditable)
      )
        return;
      if (!current) return;
      const move = (d: number) => {
        const r = rows[Math.min(rows.length - 1, Math.max(0, index + d))];
        if (!r) return;
        e.preventDefault();
        select(r);
        document.getElementById(`row-${keyOf(r)}`)?.focus();
      };
      if (e.key === "ArrowDown" || e.key === "j") move(1);
      else if (e.key === "ArrowUp" || e.key === "k") move(-1);
      else if ((e.key === "a" || e.key === "A") && !pending) {
        e.preventDefault();
        if (!canApprove(current)) {
          setMessage({
            ok: false,
            message:
              current.flags.length > 0
                ? `El Momento de ${current.firstName} tiene una observación: resuélvala antes de aprobar.`
                : `El Momento de ${current.firstName} no está listo para aprobar.`,
          });
          return;
        }
        start(async () => {
          const r = await approveOneAction(current.windowId, current.hash);
          setMessage(r);
          if (r.ok && next) select(next);
        });
      } else if (
        (e.key === "e" || e.key === "E") &&
        current.windowId &&
        current.stageVariant !== "dificil"
      ) {
        e.preventDefault();
        setEditing(true);
      }
    };
    const el = root.current;
    el?.addEventListener("keydown", onKey);
    return () => el?.removeEventListener("keydown", onKey);
  }, [current, index, next, pending, rows, select]);

  const bulk = () =>
    start(async () => {
      setMessage(null);
      setBulkMessage(
        await approveBulkAction(eligible.map((r) => ({ windowId: r.windowId, seenHash: r.hash }))),
      );
    });

  const bulkLabel =
    eligible.length === 1 ? "Aprobar el que pasa" : `Aprobar los ${eligible.length} que pasan`;
  const approvedNote =
    data.counts.approved > 0 ? (
      <p className="m-0 flex items-center gap-2 text-14 text-ey-deep">
        <span aria-hidden="true" className="block size-3 shrink-0 border border-ey-deep bg-ey" />
        {data.counts.approved === 1
          ? "Un Momento aprobado."
          : `${data.counts.approved} Momentos aprobados.`}
      </p>
    ) : null;

  const section = data.section!;
  const work = (
    <>
      {intro ? <div className={cn(phoneDetail && "hidden md:block")}>{intro}</div> : null}
      <div aria-live="polite" role="status" className="empty:hidden">
        {message ? (
          <p
            className={cn(
              "m-0 flex items-start gap-2 p-4 text-[15px]",
              message.ok ? "bg-paper text-night" : "bg-alert-bg text-alert-ink",
            )}
          >
            {message.message}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_360px] md:items-start lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12 2xl:grid-cols-[minmax(0,1fr)_440px]">
        {/* The list. On a phone it gives way to the detail screen. */}
        <div className={cn("flex min-w-0 flex-col gap-4", phoneDetail && "hidden md:flex")}>
          <div role="list" aria-label="Momentos de la semana" className="border-b border-line">
            <div
              aria-hidden="true"
              className="hidden gap-3 px-4 pb-3 font-mono text-11 tracking-[0.06em] text-muted uppercase lg:grid"
              style={{ gridTemplateColumns: COLUMNS }}
            >
              <span>Estudiante</span>
              <span>El momento, en borrador</span>
              {LIST_CHECKS.map((c) => (
                <span key={c}>{CHECK_SHORT[c]}</span>
              ))}
              <span>Estado</span>
            </div>
            {rows.map((r) => {
              const isSel = current ? keyOf(r) === keyOf(current) : false;
              const line = momentLine(r);
              const showChecks = !["sin_momento", "ausente", "en_borrador", "descartada"].includes(
                r.state,
              );
              return (
                <div
                  role="listitem"
                  key={keyOf(r)}
                  data-live-kinds="ventana_estado ventana_aprobada ventana_entregada"
                  data-live-student={r.studentId}
                >
                  {/* Desktop row */}
                  <button
                    type="button"
                    id={`row-${keyOf(r)}`}
                    aria-current={isSel ? "true" : undefined}
                    onClick={() => select(r)}
                    className={cn(
                      "hidden w-full items-center gap-3 border-t border-line px-4 py-4 text-left transition-colors hover:bg-paper lg:grid",
                      isSel && "bg-paper",
                    )}
                    style={{ gridTemplateColumns: COLUMNS }}
                  >
                    <span className="font-semibold">
                      {r.shortName}
                      {r.carried ? (
                        <span className="block font-mono text-11 font-normal tracking-[0.06em] text-muted uppercase">
                          Semana {r.weekNumber}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        "font-voice text-20 leading-[1.25]",
                        line.quiet && "text-muted",
                      )}
                    >
                      {line.text}
                    </span>
                    {LIST_CHECKS.map((c) => (
                      <span key={c}>
                        {showChecks && r.stageVariant !== "dificil" ? (
                          <CheckCell state={r.checks[c]} label={CHECK_LABEL[c]} />
                        ) : null}
                      </span>
                    ))}
                    <StateLabel state={r.state} />
                  </button>
                  {/* Phone row; from 768 px it selects the window in the pane beside the list. */}
                  <button
                    type="button"
                    aria-current={isSel ? "true" : undefined}
                    onClick={() => (wide() ? select(r) : openOnPhone(r))}
                    className={cn(
                      "flex w-full flex-col gap-1 border-t border-line py-4 text-left transition-colors md:px-4 md:hover:bg-paper lg:hidden",
                      isSel && "md:bg-paper",
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">
                        {r.shortName}
                        {r.carried ? (
                          <span className="font-normal text-muted"> · sem. {r.weekNumber}</span>
                        ) : null}
                      </span>
                      <StateLabel state={r.state} />
                    </span>
                    <span
                      className={cn(
                        "line-clamp-2 font-voice text-20 leading-[1.25]",
                        line.quiet && "text-muted",
                      )}
                    >
                      {line.text}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
          <p className="m-0 hidden items-center gap-3 font-mono text-11 tracking-[0.06em] text-muted uppercase lg:flex">
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="block size-2 bg-night" /> cumple
            </span>
            ·
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="block size-2 border border-night" /> falta
            </span>
            ·
            <span>
              Con el foco en la lista:{" "}
              <span className="inline-flex gap-1 align-[-1px]">
                <Arrow dir="up" />
                <Arrow dir="down" />
              </span>
              <span className="sr-only">flechas arriba y abajo:</span> cambia de estudiante · A
              aprueba · E edita
            </span>
          </p>

          {/* Bulk approval: the screen's one primary action. Phone: sticky in the thumb zone. */}
          <div className="sticky bottom-0 z-10 -mx-6 flex flex-col gap-3 bg-ground px-6 pt-3 pb-6 md:static md:mx-0 md:px-0 md:pt-6 md:pb-0 lg:flex-row lg:items-center lg:gap-6">
            <div role="status" aria-live="polite" className="empty:hidden lg:shrink-0">
              {bulkMessage ? (
                <p
                  className={cn(
                    "m-0 flex min-h-[56px] items-center px-4 text-[15px]",
                    bulkMessage.ok ? "bg-paper text-night" : "bg-alert-bg text-alert-ink",
                  )}
                >
                  {bulkMessage.message}
                </p>
              ) : null}
            </div>
            {bulkMessage ? null : eligible.length > 0 ? (
              <Button className="lg:w-auto lg:shrink-0" disabled={pending} onClick={bulk}>
                {bulkLabel}
              </Button>
            ) : (
              (approvedNote ?? (
                <p className="m-0 text-[15px]">Ningún Momento pasa los tres controles todavía.</p>
              ))
            )}
            <p className="m-0 hidden font-mono text-11 leading-[1.6] tracking-[0.06em] text-muted uppercase lg:block">
              {FOOTNOTE}
            </p>
          </div>
          <p className="m-0 font-mono text-11 leading-[1.6] tracking-[0.06em] text-muted uppercase lg:hidden">
            {FOOTNOTE}
          </p>
          {eligible.length > 0 && !bulkMessage ? approvedNote : null}
        </div>

        {/* The selected window. */}
        {/* Desktop: a sticky column with its own scroll, so the preview is never cut. */}
        <div
          className={cn(
            "md:sticky md:top-0 md:max-h-dvh md:overflow-y-auto md:overscroll-contain",
            !phoneDetail && "hidden md:block",
          )}
        >
          {current ? (
            <div className="md:bg-paper md:p-4 lg:p-6">
              <WindowDetail
                key={`${keyOf(current)}:${current.hash}`}
                row={current}
                data={data}
                onResult={setMessage}
                onBack={back}
                onNext={goNext}
                editing={editing}
                setEditing={setEditing}
              />
            </div>
          ) : null}
        </div>
      </div>
    </>
  );

  return (
    <div ref={root} className="flex flex-col gap-8">
      {/* On a phone the detail screen stands alone: the page header steps aside. */}
      <div className={cn(phoneDetail && "hidden md:block")}>{header}</div>
      {frame ? (
        <SectionFrame
          stage={section.stage}
          section={section.name}
          role={section.capacity}
          detail={frame.detail}
          counts={frame.counts}
          bodyClassName="gap-8"
        >
          {work}
        </SectionFrame>
      ) : (
        <div className="flex flex-col gap-12">{work}</div>
      )}
    </div>
  );
}

/** 12 px stroke arrow (DM Mono has no ↑ ↓ glyphs). */
function Arrow({ dir }: { dir: "up" | "down" }) {
  return (
    <svg
      aria-hidden="true"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      className={dir === "down" ? "rotate-180" : undefined}
    >
      <path d="M6 10.5v-9M2.5 5 6 1.5 9.5 5" />
    </svg>
  );
}
