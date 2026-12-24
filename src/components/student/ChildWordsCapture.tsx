"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { Button, cn, Eyebrow, Record } from "@/components/ui";
import { saveChildWordsAction, type ChildWordsState } from "@/lib/student/child-words-action";

const LIMIT = 160; // LIMITS.childWords (schemas.ts is server-side; keep in step)

/**
 * E9-02: the Global Primary child's sentence, in their words, and whether they agreed to
 * share it. The teacher types it while the child watches. Without agreement nothing is
 * kept. For the capture (E3) and Friday review (E5) screens to mount; it owns its own
 * server action and does not touch the rest of the window.
 */
export function ChildWordsCapture({
  windowId,
  firstName,
  initial,
}: {
  windowId: string;
  firstName: string;
  initial: { words: string | null; agreed: boolean };
}) {
  const [state, dispatch, pending] = useActionState<ChildWordsState, FormData>(
    saveChildWordsAction,
    { status: "idle" },
  );
  const router = useRouter();
  // The save changes the window (its hash, maybe its status): show the screen as it is now.
  useEffect(() => {
    if (state.status === "saved") router.refresh();
  }, [state, router]);
  const [words, setWords] = useState(initial.words ?? "");
  const [agreed, setAgreed] = useState(initial.agreed);
  const length = [...words].length;
  const over = length > LIMIT;
  const id = `child-words-${windowId}`;

  return (
    <form action={dispatch} className="flex flex-col gap-4" aria-labelledby={`${id}-title`}>
      <input type="hidden" name="windowId" value={windowId} />
      <Eyebrow as="h3">
        <span id={`${id}-title`}>En sus palabras</span>
      </Eyebrow>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 p-0 font-medium">
          ¿{firstName} quiere que su familia lea lo que dijo?
        </legend>
        {[
          { value: "si", label: "Sí, lo quiere compartir" },
          { value: "no", label: "No, prefiere no compartirlo" },
        ].map((o) => (
          <label key={o.value} className="flex min-h-[44px] cursor-pointer items-center gap-3">
            <input
              type="radio"
              name="agreed"
              value={o.value}
              checked={agreed === (o.value === "si")}
              onChange={() => setAgreed(o.value === "si")}
              className="size-6 shrink-0 accent-night"
            />
            {o.label}
          </label>
        ))}
      </fieldset>
      {agreed ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-words`} className="text-14 font-medium">
            Lo que dijo, tal como lo dijo
          </label>
          <textarea
            id={`${id}-words`}
            name="words"
            value={words}
            onChange={(e) => setWords(e.target.value)}
            rows={3}
            aria-describedby={`${id}-count`}
            aria-invalid={over || undefined}
            className={cn(
              "w-full resize-y rounded-block border bg-paper p-4 font-voice text-20 leading-[1.3] font-semibold text-night focus-visible:outline-2 focus-visible:outline-offset-2",
              over ? "border-danger" : "border-night",
            )}
          />
          <p
            id={`${id}-count`}
            className={cn("m-0 type-record text-12", over ? "text-danger" : "text-muted")}
          >
            {length} de {LIMIT}
          </p>
        </div>
      ) : (
        <p className="m-0 text-14 text-muted">
          Si no quiere compartirlo, no se guarda nada de lo que dijo.
        </p>
      )}
      {state.status === "error" ? (
        <p role="alert" className="m-0 text-14 text-danger">
          {state.error}
        </p>
      ) : null}
      {state.status === "saved" ? (
        <div role="status">
          <Record>{state.agreed ? "Guardado con su acuerdo" : "Guardado: no se comparte"}</Record>
        </div>
      ) : null}
      <p className="m-0 text-14 text-muted">
        Si el Momento ya estaba aprobado, este cambio lo devuelve a revisión.
      </p>
      <Button type="submit" variant="secondary" disabled={pending || over} className="self-start">
        {pending ? "Guardando…" : "Guardar sus palabras"}
      </Button>
    </form>
  );
}
