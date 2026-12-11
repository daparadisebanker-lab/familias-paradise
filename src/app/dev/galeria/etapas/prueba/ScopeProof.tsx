"use client";

import { useState } from "react";

import { HostIsland, StageScope } from "@/components/stage/StageScope";
import { StagePanel } from "@/components/stage/WorldParts";
import type { Stage } from "@/lib/domain/enums";

/** What a world could leak into: the document, the body and the host's own elements. */
const TOKENS = [
  "--ground",
  "--paper",
  "--night",
  "--muted",
  "--stage",
  "--stage-tint",
  "--stage-deep",
  "--font-ui",
  "--font-voice",
  "--radius",
];
const PROPS = [
  "color",
  "background-color",
  "font-family",
  "font-size",
  "line-height",
  "outline-color",
  "border-top-color",
  "opacity",
  "transform",
  "z-index",
  "overflow",
];

/** A snapshot of the host as the browser computes it (the e2e computes its own). */
function snapshot(): string {
  const de = document.documentElement;
  const out: Record<string, unknown> = {
    html: [...de.attributes].map((a) => `${a.name}=${a.value}`).sort(),
    body: [...document.body.attributes].map((a) => `${a.name}=${a.value}`).sort(),
    rootTokens: TOKENS.map((t) => getComputedStyle(de).getPropertyValue(t).trim()),
    bodyStyle: PROPS.map((p) => getComputedStyle(document.body).getPropertyValue(p)),
    scroll: [window.scrollX, window.scrollY, de.style.overflow, document.body.style.overflow],
  };
  document.querySelectorAll<HTMLElement>("[data-host-probe]").forEach((el) => {
    const cs = getComputedStyle(el);
    out[el.dataset.hostProbe!] = PROPS.map((p) => cs.getPropertyValue(p));
  });
  return JSON.stringify(out);
}

/**
 * The containment proof (scoped-experience law 2). Mount a stage world beside the host, look
 * at the host, unmount it, look again: the snapshots must be identical. The page shows the
 * result for a person; tests/e2e/stage-worlds.e2e.mjs computes it independently.
 */
export function ScopeProof() {
  const [stage, setStage] = useState<Stage | null>(null);
  const [log, setLog] = useState<{ before: string; during?: string; after?: string } | null>(null);

  const mount = (s: Stage) => {
    const before = snapshot();
    setStage(s);
    // Read once React has committed the world.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setLog({ before, during: snapshot() })),
    );
  };
  const unmount = () => {
    setStage(null);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setLog((l) => (l ? { ...l, after: snapshot() } : l))),
    );
  };

  const same =
    log?.after !== undefined ? log.before === log.during && log.before === log.after : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap gap-3" data-host-probe="controls">
        {(
          [
            ["early_years", "Montar Early Years"],
            ["global_primary", "Montar Global Primary"],
            ["global_secondary", "Montar Global Secondary"],
          ] as const
        ).map(([s, label]) => (
          <button
            key={s}
            type="button"
            onClick={() => mount(s)}
            disabled={stage !== null}
            className="flex min-h-[48px] items-center rounded-pill border border-night px-6 text-[15px] font-medium disabled:opacity-60"
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={unmount}
          disabled={stage === null}
          className="flex min-h-[48px] items-center rounded-pill bg-night px-6 text-[15px] font-semibold text-on-night disabled:opacity-60"
        >
          Desmontar el mundo
        </button>
      </div>

      <p
        role="status"
        data-proof-result={same === null ? "pending" : same ? "same" : "different"}
        className="m-0 font-mono text-12 tracking-[0.06em] uppercase"
      >
        {same === null
          ? stage
            ? "Mundo montado: el anfitrión no cambió mientras está abierto. Desmóntelo."
            : "Monte un mundo para empezar."
          : same
            ? "Antes, durante y después: idénticos. Sin residuo."
            : "El anfitrión cambió: hay residuo."}
      </p>

      {stage ? (
        <StageScope
          stage={stage}
          enter
          className="flex flex-col gap-4 rounded-panel p-6"
          data-proof-world
        >
          <p className="fp-world-name">Un mundo montado</p>
          <div className="grid grid-cols-1 gap-(--world-gap) tablet:grid-cols-2">
            <StagePanel
              stage={stage}
              icon="bienestar"
              title="Bienestar"
              line="Vino los cinco días."
              state="Al día"
              step
            />
            <StagePanel
              stage={stage}
              icon="aprendizajes"
              title="Aprendizajes"
              line="Nueva evidencia esta semana."
              state="Nueva evidencia"
              tone="alt"
            />
          </div>
          <HostIsland className="p-4" data-proof-island>
            <p className="m-0 text-14">
              Isla neutra dentro del mundo: tinta y superficie de la app.
            </p>
          </HostIsland>
        </StageScope>
      ) : null}
    </div>
  );
}
